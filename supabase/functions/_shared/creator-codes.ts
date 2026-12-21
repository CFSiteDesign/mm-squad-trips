// Which discount codes work on which trip. One place, so the on-screen code
// checker (validate-discount) and the checkout (create-checkout-session) can
// never disagree.
//
// Creator and partner codes (discount_codes.is_creator = true: Creator Hub
// codes and UNI Advisors ambassador codes) work on every ALL IN trip. Only the
// commission changes with the trip's length, in push-creator-commission.

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export interface CodeContext {
  /** Country label the code's applicable_to list is matched against (e.g. "Vietnam"). */
  label?: string;
  /** ISO date of the departure, for month-restricted codes. */
  departureDate?: string | null;
  now?: Date;
}

/** Why this discount_codes row can't be used on this trip, or null when it can. */
export function discountCodeProblem(d: Record<string, unknown>, name: string, ctx: CodeContext): string | null {
  const now = ctx.now ?? new Date();
  // Off in the Creator Hub (or switched off by hand) always wins.
  if (!d.active) return `${name} is inactive`;
  if (d.expiry_date && new Date(String(d.expiry_date)) < now) return `${name} has expired`;
  if (typeof d.usage_limit === "number" && (Number(d.used_count) || 0) >= d.usage_limit) {
    return `${name} has reached its usage limit`;
  }
  const appliesTo = (d.applicable_to as string[] | null) ?? [];
  if (!appliesTo.includes("All") && !appliesTo.includes(ctx.label as string)) return `${name} is not valid for this trip`;
  const months = (d.applicable_months as number[] | null) ?? [];
  if (months.length > 0) {
    const depMonth = ctx.departureDate ? new Date(String(ctx.departureDate) + "T00:00:00Z").getUTCMonth() + 1 : null;
    if (!depMonth || !months.includes(depMonth)) {
      const names = months.map((m) => MONTH_NAMES[m - 1] ?? m).join("/");
      return `${name} is only valid for ${names} departures`;
    }
  }
  return null;
}
