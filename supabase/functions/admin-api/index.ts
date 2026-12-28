// Admin CRUD over the five tables. Token-gated.
// POST body: { table, op, ...args }
//   op = "list" | "create" | "update" | "delete"
//   Cancelling (table "bookings"): "cancel-quote" | "cancel-booking" | "refund-get" | "refund-retry"
//   Booking sheets (table "bookings"): "sheets-list" | "sheet-link-save" | "sheet-delete"
//   Day-by-day (table "bookings"): "itinerary"
//   Guest email (table "bookings"): "booking-email"
//   What was sent (table "email_send_log"): "email-get"
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { verifyAdminToken, adminAuthHeaderToken } from "../_shared/admin-auth.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { cancelBookingValues } from "../_shared/booking-cancel.ts";
import { bookingPayments, REFUND_COLS, type RefundRecord, sendRefund } from "../_shared/booking-refund.ts";
import { daysUntilDeparture, type RefundChoice, refundQuote, splitRefund } from "../_shared/refund-policy.ts";
import { closeTrip, tripRefFromSession } from "../_shared/trip-builder-book.ts";
import { triggerCommissionPush } from "../_shared/push-commission.ts";
import { driveLink, driveLinkKind, driveLinkProblem } from "../_shared/booking-sheets.ts";
import { pickItinerary, type TripItinerary } from "../_shared/itinerary-days.ts";
import { cancelEmails, type CancelRefund } from "../_shared/booking-cancel-emails.ts";
import { sendEmail } from "../_shared/email.ts";

const TABLES = new Set([
  "trips",
  "departures",
  "pricing_calendar",
  "discount_codes",
  "bookings",
  "email_send_log",
]);
const READ_ONLY_TABLES = new Set(["bookings", "email_send_log"]);
// The email log lists without the email itself; "email-get" fetches one when it's opened.
const EMAIL_LOG_COLS = "id,created_at,template_name,recipient_email,cc,subject,status,provider_message_id,error_message,metadata,open_token,opened_at";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;


Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const token = adminAuthHeaderToken(req);
    if (!(await verifyAdminToken(token))) return jr({ error: "Unauthorized" }, 401);

    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return jr({ error: "Supabase not configured" }, 503);
    const sb = createClient(url, serviceKey);

    const body = await req.json().catch(() => ({}));
    const { table, op } = body as { table?: string; op?: string };
    if (!table || !TABLES.has(table)) return jr({ error: "Invalid table" }, 400);

    if (op === "list") {
      const { orderBy = "created_at", ascending = false, limit = 500 } = body;
      const { data, error } = await sb
        .from(table)
        .select(table === "email_send_log" ? EMAIL_LOG_COLS : "*")
        .order(orderBy, { ascending: !!ascending })
        .limit(Math.min(2000, Number(limit) || 500));
      if (error) return jr({ error: error.message }, 400);
      return jr({ rows: data });
    }

    if (op === "create") {
      if (READ_ONLY_TABLES.has(table)) return jr({ error: `${table} is read-only` }, 400);
      const { values } = body;

      if (!values || typeof values !== "object") return jr({ error: "values required" }, 400);
      const { data, error } = await sb.from(table).insert(values).select().single();
      if (error) return jr({ error: error.message }, 400);
      return jr({ row: data });
    }

    if (op === "update") {
      if (READ_ONLY_TABLES.has(table)) return jr({ error: `${table} is read-only` }, 400);
      const { id, values } = body;
      if (!id) return jr({ error: "id required" }, 400);
      if (!values || typeof values !== "object") return jr({ error: "values required" }, 400);
      const { data, error } = await sb.from(table).update(values).eq("id", id).select().single();
      if (error) return jr({ error: error.message }, 400);
      return jr({ row: data });
    }

    if (op === "delete") {
      if (READ_ONLY_TABLES.has(table)) return jr({ error: `${table} is read-only` }, 400);
      const { id } = body;
      if (!id) return jr({ error: "id required" }, 400);
      // A departure with bookings stays: deleting it would orphan the guests (19 Dec 2026).
      if (table === "departures") {
        const { count, error: cErr } = await sb.from("bookings").select("id", { count: "exact", head: true }).eq("departure_id", id);
        if (cErr) return jr({ error: cErr.message }, 400);
        if (count) return jr({ error: `This departure has ${count} booking${count === 1 ? "" : "s"}, so it can't be deleted. Turn off Bookable to close it instead.` }, 409);
      }
      const { error } = await sb.from(table).delete().eq("id", id);
      if (error) return jr({ error: error.message }, 400);
      return jr({ ok: true });
    }

    // What cancelling this booking would give back (Charlie, 4 Dec 2026). Reads Stripe, changes nothing.
    if (op === "cancel-quote") {
      if (table !== "bookings") return jr({ error: "Only bookings can be cancelled" }, 400);
      const found = await readForCancel(sb, body.id);
      if ("error" in found) return jr({ error: found.error }, found.code);
      return jr(await quoteFor(found.row));
    }

    // Bookings stay read-only otherwise. Every row of the booking goes together, whichever row was opened.
    // refund: "none" (the default), "policy" (what the published rule gives back) or "full".
    if (op === "cancel-booking") {
      if (table !== "bookings") return jr({ error: "Only bookings can be cancelled" }, 400);
      const { id } = body;
      const choice = String(body.refund ?? "none") as RefundChoice;
      if (!["none", "policy", "full"].includes(choice)) return jr({ error: "Unknown refund choice" }, 400);
      // The guest is emailed unless admin unticks it; Reden, Adel and Mark always are (19 Dec 2026).
      const emailGuest = body.email_guest !== false;
      const found = await readForCancel(sb, id);
      if ("error" in found) return jr({ error: found.error }, found.code);
      const row = found.row;
      const tripRef = tripRefFromSession(row.stripe_session_id);

      if (choice !== "none") {
        if (String(row.status) === "Cancelled") return jr({ error: "This booking is already cancelled" }, 409);
        const q = await quoteFor(row);
        if (q.blocked || !q.quote) return jr({ error: q.blocked ?? "This booking can't be refunded from here" }, 409);
        const amount = q.quote[choice];
        if (amount <= 0) return jr({ error: "There's nothing to refund" }, 409);
        // What they pressed has to be what gets sent.
        if (Number(body.expected_cents) !== amount) return jr({ error: "The refund amount has changed. Close this and open it again." }, 409);

        // The refund is written down first, then the booking is cancelled, then the money goes.
        const { data: rec, error: recErr } = await sb.from("booking_refunds").insert({
          booking_ref: row.booking_ref, stripe_session_id: row.stripe_session_id, departure_date: q.departureDate, days_to_go: q.quote.daysToGo,
          choice, amount_cents: amount, plan: splitRefund(q.payments, amount), status: "waiting",
        }).select(REFUND_COLS).single();
        if (recErr) return jr({ error: recErr.code === "23505" ? "This booking is already being cancelled" : `Nothing was cancelled or refunded: ${recErr.message}` }, 409);

        // Only if the balance is as it was a moment ago: if the daily charge has just gone through, the amount above is wrong.
        const cancel = sb.from("bookings").update(cancelBookingValues(row.balance_status)).eq("stripe_session_id", row.stripe_session_id).neq("status", "Cancelled");
        const { data: done, error } = await (row.balance_status === null ? cancel.is("balance_status", null) : cancel.eq("balance_status", row.balance_status)).select("id");
        if (error || !done?.length) {
          await sb.from("booking_refunds").delete().eq("id", rec.id);
          return jr({ error: `Nothing was cancelled or refunded: ${error?.message ?? "the booking has just changed, so open it again"}` }, 409);
        }
        const sent = await sendRefund(stripeClient()!, sb, rec as unknown as RefundRecord);
        await triggerCommissionPush(sb);
        const emails = await sendCancelEmails(sb, id, { status: sent.status, cents: sent.cents }, emailGuest);
        return jr({ ok: true, spots: done.length, refund: sent, emails });
      }

      // A trip builder booking is one part of a whole trip. Closing it closes the trip, or its later payments would carry on.
      if (tripRef) {
        const { data: trip } = await sb.from("trip_builder_requests").select("ref,status,pay_schedule").eq("ref", tripRef).maybeSingle();
        if (trip) {
          await closeTrip(sb, trip);
          await triggerCommissionPush(sb);
          const emails = await sendCancelEmails(sb, id, null, emailGuest);
          return jr({ ok: true, trip: tripRef, emails });
        }
      }
      const match = sb.from("bookings").update(cancelBookingValues(row.balance_status));
      const { data: done, error } = await (row.stripe_session_id ? match.eq("stripe_session_id", row.stripe_session_id) : match.eq("id", id)).select("id");
      if (error) return jr({ error: error.message }, 400);
      // Best effort: the record that someone chose not to refund. Cancelling never waits on it.
      if (row.stripe_session_id) {
        const { error: noteErr } = await sb.from("booking_refunds").insert({ booking_ref: row.booking_ref, stripe_session_id: row.stripe_session_id, choice: "none", status: "none" });
        if (noteErr) console.warn("no-refund note not saved:", noteErr.message);
      }
      await triggerCommissionPush(sb);
      const emails = done?.length ? await sendCancelEmails(sb, id, null, emailGuest) : { guest: false, ops: false };
      return jr({ ok: true, spots: done?.length ?? 0, emails });
    }

    // The refund on a cancelled booking, and another try if Stripe said no.
    if (op === "refund-get" || op === "refund-retry") {
      if (table !== "bookings") return jr({ error: "Refunds belong to bookings" }, 400);
      const found = await readForCancel(sb, body.id);
      if ("error" in found) return jr({ error: found.error }, found.code);
      const { data: rec, error } = await sb.from("booking_refunds").select(REFUND_COLS).eq("stripe_session_id", found.row.stripe_session_id ?? "").maybeSingle();
      if (error) return jr({ error: error.message }, 400);
      if (op === "refund-get") return jr({ refund: rec ?? null });
      if (!rec || rec.choice === "none") return jr({ error: "There's no refund to send" }, 404);
      if (rec.status === "sent") return jr({ error: "This refund has already been sent" }, 409);
      if (String(found.row.status) !== "Cancelled") return jr({ error: "Cancel the booking first" }, 409);
      const stripe = stripeClient();
      if (!stripe) return jr({ error: "Stripe isn't set up" }, 503);
      return jr({ ok: true, refund: await sendRefund(stripe, sb, rec as unknown as RefundRecord) });
    }

    // Change the guest's email (19 Dec 2026). Every row of the booking moves together, so a group's
    // members keep pointing at their lead, and the guest app picks the trip up under the new address.
    if (op === "booking-email") {
      if (table !== "bookings") return jr({ error: "Only bookings have a guest email" }, 400);
      const email = String(body.email ?? "").trim().toLowerCase();
      if (!EMAIL_RE.test(email)) return jr({ error: "That doesn't look like an email address" }, 400);
      if (!body.id) return jr({ error: "id required" }, 400);
      const { data: b, error: bErr } = await sb.from("bookings").select("id,booking_ref").eq("id", body.id).maybeSingle();
      if (bErr) return jr({ error: bErr.message }, 400);
      if (!b) return jr({ error: "Booking not found" }, 404);
      const upd = sb.from("bookings").update({ lead_email: email });
      const { data: done, error } = await (b.booking_ref ? upd.eq("booking_ref", b.booking_ref) : upd.eq("id", b.id)).select("id");
      if (error) return jr({ error: error.message }, 400);
      return jr({ ok: true, email, rows: done?.length ?? 0 });
    }

    // What an email actually said (19 Dec 2026). Saved with the log since 19 Dec; older ones
    // come from Resend while it still keeps them.
    if (op === "email-get") {
      if (table !== "email_send_log") return jr({ error: "Only emails can be opened" }, 400);
      if (!body.id) return jr({ error: "id required" }, 400);
      const { data: row, error } = await sb.from("email_send_log").select("html,provider_message_id").eq("id", body.id).maybeSingle();
      if (error) return jr({ error: error.message }, 400);
      if (!row) return jr({ error: "Email not found" }, 404);
      if (row.html) return jr({ html: row.html, source: "saved" });
      const key = Deno.env.get("RESEND_API_KEY");
      if (row.provider_message_id && key) {
        try {
          const res = await fetch(`https://api.resend.com/emails/${encodeURIComponent(row.provider_message_id)}`, { headers: { Authorization: `Bearer ${key}` } });
          if (res.ok) {
            const j = await res.json().catch(() => null) as { html?: string | null } | null;
            if (j?.html) return jr({ html: j.html, source: "resend" });
          }
        } catch { /* fall through */ }
      }
      return jr({ html: null, source: null });
    }

    // The guest's day-by-day on the booking (Reden, 6 Dec 2026): the same version and days as the team's new-booking
    // email, so reservations can share it in the property group chats. Read only; the admin page puts the dates on.
    if (op === "itinerary") {
      if (table !== "bookings") return jr({ error: "Itineraries belong to bookings" }, 400);
      if (!body.id) return jr({ error: "id required" }, 400);
      const { data: b, error } = await sb.from("bookings")
        .select("id,created_at,trips(slug,name),departures(departure_date)")
        .eq("id", body.id).maybeSingle();
      if (error) return jr({ error: error.message }, 400);
      if (!b) return jr({ error: "Booking not found" }, 404);
      const row = b as unknown as { created_at: string | null; trips: { slug: string | null; name: string | null } | null; departures: { departure_date: string | null } | null };
      const slug = row.trips?.slug ?? null;
      let itinerary: TripItinerary | null = null;
      if (slug) {
        const { data: its, error: itErr } = await sb.from("trip_itineraries").select("edition,booked_before,source,start_weekday,days").eq("trip_slug", slug);
        if (itErr) return jr({ error: itErr.message }, 400);
        const bookedAt = row.created_at ? new Date(row.created_at) : new Date();
        itinerary = pickItinerary((its ?? []) as TripItinerary[], isNaN(bookedAt.getTime()) ? new Date() : bookedAt, row.departures?.departure_date);
      }
      return jr({ trip_name: row.trips?.name ?? null, departure_date: row.departures?.departure_date ?? null, itinerary });
    }

    // Booking sheets (Charlie, 24 Nov 2026; Drive links since 26 Nov): revenue attach the
    // Google Drive link to the booking endorsement. The sheet stays in Drive; we keep the link.
    if (op?.startsWith("sheet")) {
      if (table !== "bookings") return jr({ error: "Booking sheets belong to bookings" }, 400);
      const SHEET_COLS = "id,booking_ref,file_name,drive_url,uploaded_at";

      if (op === "sheets-list") {
        const { data, error } = await sb.from("booking_sheets").select(SHEET_COLS).not("drive_url", "is", null).order("uploaded_at", { ascending: false }).limit(5000);
        if (error) return jr({ error: error.message }, 400);
        return jr({ sheets: data ?? [] });
      }

      if (op === "sheet-link-save") {
        const ref = String(body.booking_ref ?? "").trim();
        if (!ref) return jr({ error: "booking_ref required" }, 400);
        const problem = driveLinkProblem(body.url);
        if (problem) return jr({ error: problem }, 400);
        const url = driveLink(body.url)!;
        const { count, error: refErr } = await sb.from("bookings").select("id", { count: "exact", head: true }).eq("booking_ref", ref);
        if (refErr) return jr({ error: refErr.message }, 400);
        if (!count) return jr({ error: "Booking not found" }, 404);
        const { count: dupes, error: dupErr } = await sb.from("booking_sheets").select("id", { count: "exact", head: true }).eq("booking_ref", ref).eq("drive_url", url);
        if (dupErr) return jr({ error: dupErr.message }, 400);
        if (dupes) return jr({ error: "That link is already attached to this booking" }, 400);
        const { data, error } = await sb.from("booking_sheets").insert({
          booking_ref: ref,
          drive_url: url,
          file_name: driveLinkKind(url),
        }).select(SHEET_COLS).single();
        if (error) return jr({ error: error.message }, 400);
        return jr({ sheet: data });
      }

      if (op === "sheet-delete") {
        const { id } = body;
        if (!id) return jr({ error: "id required" }, 400);
        // Only the link goes; the sheet itself stays in Google Drive.
        const { data, error } = await sb.from("booking_sheets").delete().eq("id", id).select("id");
        if (error) return jr({ error: error.message }, 400);
        if (!data?.length) return jr({ error: "Booking sheet not found" }, 404);
        return jr({ ok: true });
      }
    }

    return jr({ error: "Unknown op" }, 400);
  } catch (e) {
    return jr({ error: e instanceof Error ? e.message : "error" }, 500);
  }
});

/** Tell the guest, and Reden, Adel + Mark. Best effort: the booking is already cancelled, so a failed email never undoes it. */
async function sendCancelEmails(sb: SupabaseClient, id: string, refund: CancelRefund, emailGuest: boolean): Promise<{ guest: boolean; ops: boolean }> {
  try {
    const { data } = await sb.from("bookings")
      .select("booking_ref,lead_name,lead_email,group_size,trips(name),departures(departure_date)")
      .eq("id", id).maybeSingle();
    if (!data) return { guest: false, ops: false };
    const b = data as unknown as { booking_ref: string | null; lead_name: string | null; lead_email: string | null; group_size: number | null; trips: { name: string | null } | null; departures: { departure_date: string | null } | null };
    const mails = cancelEmails({
      bookingRef: b.booking_ref ?? id.slice(0, 8).toUpperCase(),
      leadName: b.lead_name ?? "",
      leadEmail: b.lead_email,
      spots: Number(b.group_size) || 1,
      tripName: b.trips?.name ?? "your ALL IN trip",
      departureDate: b.departures?.departure_date ?? null,
    }, refund, emailGuest);
    for (const m of mails) await sendEmail(m);
    return { guest: mails.some((m) => m.templateName === "booking_cancelled"), ops: true };
  } catch (e) {
    console.error("cancel emails failed", e instanceof Error ? e.message : e);
    return { guest: false, ops: false };
  }
}

function stripeClient(): Stripe | null {
  const key = Deno.env.get("STRIPE_SECRET_KEY");
  return key ? new Stripe(key, { apiVersion: "2025-08-27.basil" }) : null;
}

type CancelRow = {
  id: string; booking_ref: string | null; status: string; group_size: number | null; payment_type: string | null; balance_status: string | null;
  stripe_session_id: string | null; stripe_payment_intent_id: string | null; stripe_balance_payment_intent_id: string | null;
  underfill_notice_sent_at: string | null; departures: { departure_date: string | null; status: string | null } | null;
};

async function readForCancel(sb: SupabaseClient, id: unknown): Promise<{ row: CancelRow } | { error: string; code: number }> {
  if (!id) return { error: "id required", code: 400 };
  const { data, error } = await sb.from("bookings")
    .select("id,booking_ref,status,group_size,payment_type,balance_status,stripe_session_id,stripe_payment_intent_id,stripe_balance_payment_intent_id,underfill_notice_sent_at,departures(departure_date,status)")
    .eq("id", id).maybeSingle();
  if (error) return { error: error.message, code: 400 };
  if (!data) return { error: "Booking not found", code: 404 };
  return { row: data as unknown as CancelRow };
}

async function quoteFor(row: CancelRow) {
  const departureDate = row.departures?.departure_date ?? null;
  const base = { departureDate, payments: [] as Awaited<ReturnType<typeof bookingPayments>>["payments"], quote: null, blocked: null as string | null };
  const stripe = stripeClient();
  if (!stripe) return { ...base, blocked: "Stripe isn't set up, so no refund can be sent from here." };
  let read: Awaited<ReturnType<typeof bookingPayments>>;
  try {
    read = await bookingPayments(stripe, row);
  } catch (e) {
    return { ...base, blocked: `Stripe couldn't be read (${e instanceof Error ? e.message : "error"}). You can still cancel without a refund.` };
  }
  if (read.blocked) return { ...base, blocked: read.blocked };
  return {
    ...base,
    payments: read.payments,
    quote: refundQuote({
      payments: read.payments,
      spots: Number(row.group_size) || 1,
      paymentType: row.payment_type ?? "",
      savedCardOnly: read.savedCardOnly,
      daysToGo: daysUntilDeparture(departureDate, new Date()),
      departureCancelled: row.departures?.status === "cancelled",
      smallCrewNotice: !!row.underfill_notice_sent_at,
    }),
  };
}

function jr(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
