// Sends a cancelled booking's refund through Stripe (Charlie, 4 Dec 2026). Used by admin-api.
// The refund is written to booking_refunds before any money moves, and every attempt first asks Stripe what that
// refund has already sent, so a double click, a retry or a crash half way can never pay twice.
import type Stripe from "https://esm.sh/stripe@18.5.0";
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { type PaymentOnCard, type RefundChoice } from "./refund-policy.ts";

export type BookingForRefund = {
  booking_ref: string | null;
  stripe_session_id: string | null;
  stripe_payment_intent_id: string | null;
  stripe_balance_payment_intent_id: string | null;
};

export type StripePayments = { payments: PaymentOnCard[]; savedCardOnly: boolean; blocked: string | null };

const idOf = (v: unknown): string | null => typeof v === "string" ? v : (v as { id?: string } | null)?.id ?? null;

/** What Stripe took for this booking, and what it has already sent back. `blocked` says why a refund can't be sent from here. */
export async function bookingPayments(stripe: Stripe, b: BookingForRefund): Promise<StripePayments> {
  const none = (blocked: string): StripePayments => ({ payments: [], savedCardOnly: false, blocked });
  const sid = b.stripe_session_id ?? "";
  if (sid.startsWith("tb:")) return none("This came from the trip builder, so its payments are refunded in Stripe.");
  if (!sid.startsWith("cs_")) return none("This wasn't paid through the ALL IN checkout, so refund it wherever it was paid.");

  const session = await stripe.checkout.sessions.retrieve(sid);
  const savedCardOnly = session.mode === "setup";
  const intents: { kind: PaymentOnCard["kind"]; id: string }[] = [];
  const first = b.stripe_payment_intent_id ?? idOf(session.payment_intent);
  if (first) intents.push({ kind: "first", id: first });
  const balance = b.stripe_balance_payment_intent_id;
  if (balance && balance !== first) intents.push({ kind: "balance", id: balance });

  const payments: PaymentOnCard[] = [];
  for (const { kind, id } of intents) {
    const pi = await stripe.paymentIntents.retrieve(id, { expand: ["latest_charge"] });
    const charge = pi.latest_charge && typeof pi.latest_charge === "object" ? pi.latest_charge as Stripe.Charge : null;
    if (!charge || charge.status !== "succeeded") continue;
    if (charge.currency !== "usd") return none(`This was paid in ${charge.currency.toUpperCase()}, so refund it in Stripe.`);
    if (charge.disputed) return none("The guest's bank has opened a dispute on this payment, so Stripe decides it there.");
    payments.push({ kind, intent: id, paid: charge.amount, refunded: charge.amount_refunded });
  }
  return { payments, savedCardOnly, blocked: null };
}

export type RefundPart = { intent: string; kind: PaymentOnCard["kind"]; amount: number };
export type RefundRecord = {
  id: string;
  booking_ref: string | null;
  stripe_session_id: string;
  choice: RefundChoice;
  amount_cents: number;
  plan: RefundPart[];
  status: "none" | "waiting" | "sending" | "sent" | "failed";
  key_seq: number;
  refunded_cents: number;
  last_error: string | null;
  updated_at: string;
};
export const REFUND_COLS = "id,booking_ref,stripe_session_id,choice,amount_cents,plan,status,key_seq,refunded_cents,last_error,updated_at";

/** A refund left "sending" this long was cut off half way, and can be tried again. */
const STUCK_MS = 2 * 60_000;

export type SendResult = { status: "sent" | "failed" | "busy"; cents: number; error: string | null };

/** Sends (or finishes) one refund. Never throws: the booking is already cancelled, so a failure is recorded and shown. */
export async function sendRefund(stripe: Stripe, sb: SupabaseClient, rec: RefundRecord): Promise<SendResult> {
  const nowIso = new Date().toISOString();
  const claimable = rec.status === "sending"
    ? sb.from("booking_refunds").update({ status: "sending", updated_at: nowIso }).eq("id", rec.id).eq("status", "sending")
      .lt("updated_at", new Date(Date.now() - STUCK_MS).toISOString())
    : sb.from("booking_refunds").update({ status: "sending", updated_at: nowIso }).eq("id", rec.id).in("status", ["waiting", "failed"]);
  const { data: claimed, error: claimErr } = await claimable.select("id");
  if (claimErr) return { status: "failed", cents: 0, error: claimErr.message };
  if (!claimed?.length) return { status: "busy", cents: 0, error: "This refund is already being sent." };

  const ids: Partial<Record<PaymentOnCard["kind"], string>> = {};
  let cents = 0;
  let keySeq = rec.key_seq;
  try {
    for (const part of rec.plan) {
      // Stripe's own list is the truth about what this refund has sent so far.
      const list = await stripe.refunds.list({ payment_intent: part.intent, limit: 100 });
      const mine = (list.data as Stripe.Refund[]).filter((r) => r.metadata?.booking_refund_id === rec.id && r.status !== "failed" && r.status !== "canceled");
      let sent = mine.reduce((t: number, r) => t + r.amount, 0);
      if (mine[0]) ids[part.kind] = mine[0].id;
      if (sent < part.amount) {
        const left = part.amount - sent;
        const r = await stripe.refunds.create(
          {
            payment_intent: part.intent,
            amount: left,
            reason: "requested_by_customer",
            metadata: { kind: "booking_cancel", booking_ref: rec.booking_ref ?? "", booking_refund_id: rec.id, choice: rec.choice },
          },
          { idempotencyKey: `booking-refund:${rec.id}:${part.intent}:${sent}:${keySeq}` },
        );
        if (r.status === "failed" || r.status === "canceled" || r.status === "requires_action") {
          keySeq++;
          throw new Error(`Stripe answered "${r.status}"${r.failure_reason ? ` (${r.failure_reason})` : ""}`);
        }
        ids[part.kind] = r.id;
        sent += left;
      }
      cents += sent;
    }
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    // Stripe gave a definite no, so the next try needs a new key. After a dropped connection the same key stays: if the
    // first try did go through, Stripe hands that one back.
    if (typeof (e as { statusCode?: unknown })?.statusCode === "number" && Number((e as { statusCode: number }).statusCode) < 500) keySeq++;
    console.error(`booking refund ${rec.id} (${rec.booking_ref}) failed:`, error);
    await sb.from("booking_refunds").update({ status: "failed", refunded_cents: cents, key_seq: keySeq, last_error: error.slice(0, 400), updated_at: new Date().toISOString() }).eq("id", rec.id);
    return { status: "failed", cents, error };
  }

  const { error: saveErr } = await sb.from("booking_refunds").update({ status: "sent", refunded_cents: cents, key_seq: keySeq, last_error: null, updated_at: new Date().toISOString() }).eq("id", rec.id);
  if (saveErr) console.error(`booking refund ${rec.id} was sent but not recorded:`, saveErr.message);
  // Loyalty and Adventure Advisors read these two to call a booking "refunded".
  const stamp = { ...(ids.first ? { stripe_refund_id: ids.first } : {}), ...(ids.balance ? { stripe_balance_refund_id: ids.balance } : {}) };
  if (Object.keys(stamp).length) {
    const { error } = await sb.from("bookings").update(stamp).eq("stripe_session_id", rec.stripe_session_id);
    if (error) console.error(`booking refund ${rec.id}: refund ids not saved on the booking:`, error.message);
  }
  return { status: "sent", cents, error: null };
}
