// What goes back to a guest when their ALL IN booking is cancelled (Charlie, 4 Dec 2026).
// The published rule (src/components/trip/FAQ.tsx): the deposit is kept; the rest is refunded in full up to 60 days
// before departure, half up to 30 days before, and not at all after that. If Mad Monkey cancels, everything goes back.
// Pure sums, in cents, shared with the admin page. The payments are always read from Stripe (booking-refund.ts).

export const FULL_REFUND_DAYS = 60;
export const HALF_REFUND_DAYS = 30;
export const DEPOSIT_PER_SPOT_CENTS = 9900;

export type RefundChoice = "none" | "policy" | "full";

export type PaymentOnCard = {
  /** "first": what they paid when they booked. "balance": the later charge. */
  kind: "first" | "balance";
  intent: string;
  paid: number;
  /** Already sent back on this payment, e.g. a squad reward. */
  refunded: number;
};

export type RefundInput = {
  payments: PaymentOnCard[];
  spots: number;
  /** "Deposit" or "Full", as the booking row says. */
  paymentType: string;
  /** Booked with a saved card and nothing taken (Black Friday), so no deposit was paid. */
  savedCardOnly: boolean;
  daysToGo: number | null;
  /** Mad Monkey cancelled the departure. */
  departureCancelled: boolean;
  /** The guest was emailed that their crew is small and their deposit can be refunded. */
  smallCrewNotice: boolean;
};

export type RefundQuote = {
  daysToGo: number | null;
  paid: number;
  alreadyRefunded: number;
  depositKept: number;
  policy: number;
  full: number;
  /** One line for the admin: why the policy amount is what it is. */
  rule: string;
  recommended: RefundChoice;
  recommendedWhy: string | null;
};

/** Whole days from today to the departure, both as UTC dates. Null when there's no readable date. */
export function daysUntilDeparture(departureDate: string | null | undefined, now: Date): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(departureDate ?? ""));
  if (!m) return null;
  const dep = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((dep - today) / 86_400_000);
}

export function refundShare(daysToGo: number | null): number {
  if (daysToGo === null) return 0;
  if (daysToGo >= FULL_REFUND_DAYS) return 1;
  return daysToGo >= HALF_REFUND_DAYS ? 0.5 : 0;
}

const held = (p: PaymentOnCard) => Math.max(0, p.paid - p.refunded);

export function refundQuote(i: RefundInput): RefundQuote {
  const paid = i.payments.reduce((t, p) => t + p.paid, 0);
  const full = i.payments.reduce((t, p) => t + held(p), 0);
  const first = i.payments.find((p) => p.kind === "first");
  const hasBalance = i.payments.some((p) => p.kind === "balance");
  // A deposit booking's first payment is the deposit. Someone who paid it all at once still gives up the deposit part.
  const deposit = i.savedCardOnly || !first ? 0
    : hasBalance || i.paymentType === "Deposit" ? first.paid
    : DEPOSIT_PER_SPOT_CENTS * Math.max(1, i.spots);
  const depositKept = Math.min(deposit, full);
  const share = refundShare(i.daysToGo);
  const policy = Math.round((full - depositKept) * share);

  const d = i.daysToGo;
  const when = d === null ? "There's no departure date on this booking" : d < 0 ? "The trip has already left"
    : `${d} day${d === 1 ? "" : "s"} before departure`;
  const rule = full === 0 ? "Nothing has been paid, so there's nothing to refund."
    : share === 0 ? `${when}: nothing is refunded inside ${HALF_REFUND_DAYS} days.`
    : full === depositKept ? `${when}: only the deposit has been paid, and it's non-refundable.`
    : `${when}: ${share === 1 ? "everything" : "half of what's"} paid above the deposit goes back.`;

  let recommended: RefundChoice = policy > 0 ? "policy" : "none";
  let recommendedWhy: string | null = null;
  if (full > 0 && i.departureCancelled) {
    recommended = "full";
    recommendedWhy = "Mad Monkey cancelled this departure, so the site promises a full refund.";
  } else if (full > 0 && i.smallCrewNotice && !hasBalance) {
    recommended = "full";
    recommendedWhy = "This guest was emailed that we'd refund their deposit, because their crew is small.";
  }
  return {
    daysToGo: d, paid, alreadyRefunded: paid - full, depositKept, policy, full,
    rule: d === null && full > 0 ? `${when}, so the policy refund is $0.` : rule,
    recommended, recommendedWhy,
  };
}

/** Splits the refund over the payments: the balance charge first, then what they paid when they booked. */
export function splitRefund(payments: PaymentOnCard[], want: number): { intent: string; kind: PaymentOnCard["kind"]; amount: number }[] {
  const order = [...payments].sort((a, b) => Number(a.kind === "first") - Number(b.kind === "first"));
  const out: { intent: string; kind: PaymentOnCard["kind"]; amount: number }[] = [];
  let left = Math.max(0, want);
  for (const p of order) {
    const amount = Math.min(left, held(p));
    if (amount <= 0) continue;
    out.push({ intent: p.intent, kind: p.kind, amount });
    left -= amount;
  }
  return out;
}
