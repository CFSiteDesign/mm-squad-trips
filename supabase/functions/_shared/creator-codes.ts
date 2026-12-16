// Which discount codes work on which trip. One place, so the on-screen code
// checker (validate-discount) and the checkout (create-checkout-session) can
// never disagree.
//
// Creator and partner codes (discount_codes.is_creator = true: Creator Hub
// codes and UNI Advisors ambassador codes) only work on the 14-day ALL IN
// trips (Charlie, 16 Dec 2026). The trip's length comes from
// trips.days, never from its name or country. Ordinary promo codes and squad
// leader codes are not affected.

export const CREATOR_CODE_TRIP_DAYS: readonly number[] = [14];

export const CREATOR_CODE_TRIP_MESSAGE =
  "Creator and partner codes are only valid on 14-day ALL IN trips.";

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** True when a trip of this length takes creator and partner codes. An unknown length never does. */
export function creatorCodeAllowedOnTrip(tripDays: unknown): boolean {
  if (tripDays === null || tripDays === undefined || tripDays === "") return false;
  const n = Number(tripDays);
  return Number.isInteger(n) && CREATOR_CODE_TRIP_DAYS.includes(n);
}

export interface CodeContext {
  /** Country label the code's applicable_to list is matched against (e.g. "Vietnam"). */
  label?: string;
  /** ISO date of the departure, for month-restricted codes. */
  departureDate?: string | null;
  /** trips.days of the trip being booked. */
  tripDays?: unknown;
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
  if (d.is_creator === true && !creatorCodeAllowedOnTrip(ctx.tripDays)) return CREATOR_CODE_TRIP_MESSAGE;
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
