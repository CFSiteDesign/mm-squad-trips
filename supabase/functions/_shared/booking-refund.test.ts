import { assert, assertEquals } from "jsr:@std/assert@1";
import type Stripe from "https://esm.sh/stripe@18.5.0";
import { bookingPayments, type RefundRecord, sendRefund } from "./booking-refund.ts";
import { daysUntilDeparture, type PaymentOnCard, refundQuote, refundShare, splitRefund } from "./refund-policy.ts";

const first = (paid: number, refunded = 0): PaymentOnCard => ({ kind: "first", intent: "pi_first", paid, refunded });
const balance = (paid: number, refunded = 0): PaymentOnCard => ({ kind: "balance", intent: "pi_bal", paid, refunded });
const quote = (o: Partial<Parameters<typeof refundQuote>[0]>) =>
  refundQuote({ payments: [], spots: 1, paymentType: "Deposit", savedCardOnly: false, daysToGo: 90, departureCancelled: false, smallCrewNotice: false, ...o });

Deno.test("60 days or more gives it all back, 30 to 59 gives half, under 30 gives nothing", () => {
  assertEquals([61, 60, 59, 30, 29, 0, -1, null].map(refundShare), [1, 1, 0.5, 0.5, 0, 0, 0, 0]);
});

Deno.test("days are counted on dates, whatever the time of day", () => {
  assertEquals(daysUntilDeparture("2027-02-02", new Date("2026-12-04T00:01:00Z")), 60);
  assertEquals(daysUntilDeparture("2027-02-02", new Date("2026-12-04T23:59:00Z")), 60);
  assertEquals(daysUntilDeparture(null, new Date()), null);
  assertEquals(daysUntilDeparture("soon", new Date()), null);
});

Deno.test("a deposit alone is never refunded by the policy, only by a full refund", () => {
  const q = quote({ payments: [first(9900)] });
  assertEquals([q.policy, q.full, q.recommended], [0, 9900, "none"]);
});

Deno.test("deposit and balance paid: the balance comes back by the dates, the deposit stays", () => {
  const p = [first(9900), balance(60100)];
  assertEquals(quote({ payments: p, paymentType: "Full", daysToGo: 60 }).policy, 60100);
  assertEquals(quote({ payments: p, paymentType: "Full", daysToGo: 45 }).policy, 30050);
  assertEquals(quote({ payments: p, paymentType: "Full", daysToGo: 5 }).policy, 0);
});

Deno.test("paid all at once still keeps $99 a person", () => {
  const q = quote({ payments: [first(140000)], paymentType: "Full", spots: 2, daysToGo: 70 });
  assertEquals([q.depositKept, q.policy, q.full], [19800, 120200, 140000]);
});

Deno.test("Black Friday: no deposit was taken, so none is kept", () => {
  const q = quote({ payments: [balance(65000)], paymentType: "Full", savedCardOnly: true, daysToGo: 80 });
  assertEquals([q.depositKept, q.policy], [0, 65000]);
});

Deno.test("money already sent back is never offered again", () => {
  const q = quote({ payments: [first(9900, 9900), balance(42500, 20000)], paymentType: "Full", daysToGo: 90 });
  assertEquals([q.paid, q.alreadyRefunded, q.full, q.depositKept], [52400, 29900, 22500, 9900]);
  assertEquals(q.policy, 12600);
});

Deno.test("we cancelled, or the small crew email went out: full refund is suggested", () => {
  assertEquals(quote({ payments: [first(9900)], departureCancelled: true, daysToGo: 5 }).recommended, "full");
  assertEquals(quote({ payments: [first(9900)], smallCrewNotice: true, daysToGo: 9 }).recommended, "full");
  // The email promised the deposit only, so it stops being the suggestion once the balance is paid.
  assertEquals(quote({ payments: [first(9900), balance(50000)], smallCrewNotice: true, daysToGo: 5 }).recommended, "none");
  assertEquals(quote({ payments: [], departureCancelled: true }).recommended, "none");
});

Deno.test("the refund comes off the balance charge first and never asks for more than a payment holds", () => {
  const p = [first(9900), balance(60100, 100)];
  assertEquals(splitRefund(p, 30050), [{ intent: "pi_bal", kind: "balance", amount: 30050 }]);
  assertEquals(splitRefund(p, 69900), [{ intent: "pi_bal", kind: "balance", amount: 60000 }, { intent: "pi_first", kind: "first", amount: 9900 }]);
  assertEquals(splitRefund(p, 0), []);
});

// ---- sending ----

type Row = Record<string, unknown>;
function fakeDb(rec: Row, opts: { failSave?: boolean } = {}) {
  const bookings: Row[] = [{ stripe_session_id: "cs_live_1" }, { stripe_session_id: "cs_live_1" }];
  const db = {
    from(table: string) {
      const rows = table === "booking_refunds" ? [rec] : bookings;
      let values: Row = {};
      const tests: ((r: Row) => boolean)[] = [];
      const q = {
        update(v: Row) { values = v; return q; },
        eq(k: string, v: unknown) { tests.push((r) => r[k] === v); return q; },
        in(k: string, v: unknown[]) { tests.push((r) => v.includes(r[k])); return q; },
        lt(k: string, v: string) { tests.push((r) => String(r[k]) < v); return q; },
        select() { return q; },
        then(done: (r: { data: Row[] | null; error: { message: string } | null }) => unknown) {
          if (opts.failSave && values.status === "sent") return done({ data: null, error: { message: "db down" } });
          const hit = rows.filter((r) => tests.every((t) => t(r)));
          hit.forEach((r) => Object.assign(r, values));
          return done({ data: hit, error: null });
        },
      };
      return q;
    },
  };
  // deno-lint-ignore no-explicit-any
  return { sb: db as any, bookings };
}

function fakeStripe(o: { failOn?: string; failWith?: Error; failTimes?: number; result?: string } = {}) {
  const refunds: Row[] = [];
  const keys = new Map<string, Row>();
  let fails = o.failTimes ?? Infinity;
  const stripe = {
    refunds: {
      list: ({ payment_intent }: { payment_intent: string }) => Promise.resolve({ data: refunds.filter((r) => r.payment_intent === payment_intent) }),
      create: (p: Row, { idempotencyKey }: { idempotencyKey: string }) => {
        if (keys.has(idempotencyKey)) return Promise.resolve(keys.get(idempotencyKey)!);
        if (o.failOn === p.payment_intent && fails-- > 0) return Promise.reject(o.failWith ?? Object.assign(new Error("no"), { statusCode: 400 }));
        const r = { id: `re_${refunds.length + 1}`, status: o.result ?? "succeeded", ...p };
        refunds.push(r);
        keys.set(idempotencyKey, r);
        return Promise.resolve(r);
      },
    },
  };
  // deno-lint-ignore no-explicit-any
  return { stripe: stripe as any as Stripe, refunds };
}

const record = (): RefundRecord => ({
  id: "rf1", booking_ref: "GRP-VIE-001", stripe_session_id: "cs_live_1", choice: "full", amount_cents: 70000,
  plan: [{ intent: "pi_bal", kind: "balance", amount: 60100 }, { intent: "pi_first", kind: "first", amount: 9900 }],
  status: "waiting", key_seq: 0, refunded_cents: 0, last_error: null, updated_at: new Date().toISOString(),
});
const sum = (refunds: Row[]) => refunds.reduce((t, r) => t + Number(r.amount), 0);

Deno.test("a refund is sent, recorded, and stamped on every row of the booking", async () => {
  const rec = record(); const { sb, bookings } = fakeDb(rec as unknown as Row); const { stripe, refunds } = fakeStripe();
  assertEquals(await sendRefund(stripe, sb, { ...rec }), { status: "sent", cents: 70000, error: null });
  assertEquals([rec.status, rec.refunded_cents, sum(refunds)], ["sent", 70000, 70000]);
  for (const b of bookings) assertEquals([b.stripe_balance_refund_id, b.stripe_refund_id], ["re_1", "re_2"]);
});

Deno.test("two clicks at once send one refund", async () => {
  const rec = record(); const { sb } = fakeDb(rec as unknown as Row); const { stripe, refunds } = fakeStripe();
  const out = await Promise.all([sendRefund(stripe, sb, { ...rec }), sendRefund(stripe, sb, { ...rec })]);
  assertEquals(out.map((r) => r.status).sort(), ["busy", "sent"]);
  assertEquals(sum(refunds), 70000);
});

Deno.test("Stripe says no to the second payment: it's shown, and the retry sends only what's missing", async () => {
  const rec = record(); const { sb } = fakeDb(rec as unknown as Row); const { stripe, refunds } = fakeStripe({ failOn: "pi_first", failTimes: 1 });
  const a = await sendRefund(stripe, sb, { ...rec });
  assertEquals([a.status, a.cents, rec.status, rec.last_error, rec.key_seq], ["failed", 60100, "failed", "no", 1]);
  const b = await sendRefund(stripe, sb, { ...rec });
  assertEquals([b.status, b.cents, sum(refunds)], ["sent", 70000, 70000]);
});

Deno.test("a dropped connection keeps the same key, so a refund that did go through isn't sent twice", async () => {
  const rec = record(); const { sb } = fakeDb(rec as unknown as Row); const { stripe } = fakeStripe({ failOn: "pi_bal", failWith: new Error("connection reset"), failTimes: 1 });
  await sendRefund(stripe, sb, { ...rec });
  assertEquals([rec.status, rec.key_seq], ["failed", 0]);
});

Deno.test("sent on Stripe but not recorded here: trying again pays nothing more", async () => {
  const rec = record(); const { stripe, refunds } = fakeStripe();
  await sendRefund(stripe, fakeDb(rec as unknown as Row, { failSave: true }).sb, { ...rec });
  assertEquals(rec.status, "sending");
  rec.updated_at = new Date(Date.now() - 10 * 60_000).toISOString();
  const again = await sendRefund(stripe, fakeDb(rec as unknown as Row).sb, { ...rec });
  assertEquals([again.status, again.cents, sum(refunds), rec.status], ["sent", 70000, 70000, "sent"]);
});

Deno.test("a refund being sent right now can't be started again", async () => {
  const rec = { ...record(), status: "sending" as const }; const { sb } = fakeDb(rec as unknown as Row); const { stripe, refunds } = fakeStripe();
  assertEquals((await sendRefund(stripe, sb, { ...rec })).status, "busy");
  assertEquals(refunds.length, 0);
});

Deno.test("Stripe answering failed counts as failed", async () => {
  const rec = record(); const { sb } = fakeDb(rec as unknown as Row); const { stripe } = fakeStripe({ result: "failed" });
  const r = await sendRefund(stripe, sb, { ...rec });
  assertEquals([r.status, rec.status], ["failed", "failed"]);
  assert(String(rec.last_error).includes("failed"));
});

// ---- reading what was paid ----

const charge = (o: Row = {}) => ({ status: "succeeded", currency: "usd", amount: 9900, amount_refunded: 0, disputed: false, ...o });
function payStripe(session: Row, intents: Record<string, Row>) {
  // deno-lint-ignore no-explicit-any
  return { checkout: { sessions: { retrieve: () => Promise.resolve(session) } }, paymentIntents: { retrieve: (id: string) => Promise.resolve({ latest_charge: intents[id] }) } } as any as Stripe;
}
const booking = (o: Row = {}) => ({ booking_ref: "SOL-VIE-001", stripe_session_id: "cs_live_1", stripe_payment_intent_id: null, stripe_balance_payment_intent_id: null, ...o });

Deno.test("paid in full: the payment is found on the checkout session", async () => {
  const r = await bookingPayments(payStripe({ mode: "payment", payment_intent: "pi_a" }, { pi_a: charge({ amount: 70000 }) }), booking());
  assertEquals(r, { payments: [{ kind: "first", intent: "pi_a", paid: 70000, refunded: 0 }], savedCardOnly: false, blocked: null });
});

Deno.test("Black Friday: a saved card with nothing taken yet has nothing to refund", async () => {
  const r = await bookingPayments(payStripe({ mode: "setup", payment_intent: null }, {}), booking());
  assertEquals(r, { payments: [], savedCardOnly: true, blocked: null });
});

Deno.test("a payment that didn't go through isn't money", async () => {
  const r = await bookingPayments(payStripe({ mode: "payment", payment_intent: "pi_a" }, { pi_a: charge({ status: "failed" }) }), booking());
  assertEquals(r.payments, []);
});

Deno.test("trip builder, Rezdy, comp, disputed and non-dollar payments are never refunded from here", async () => {
  const s = payStripe({ mode: "payment", payment_intent: "pi_a" }, { pi_a: charge({ disputed: true }) });
  for (const sid of ["tb:MM-ABC123:0", "rezdy_PPHY", "comp_1", null]) assert((await bookingPayments(s, booking({ stripe_session_id: sid }))).blocked, String(sid));
  assert((await bookingPayments(s, booking())).blocked?.includes("dispute"));
  assert((await bookingPayments(payStripe({ mode: "payment", payment_intent: "pi_a" }, { pi_a: charge({ currency: "gbp" }) }), booking())).blocked?.includes("GBP"));
});
