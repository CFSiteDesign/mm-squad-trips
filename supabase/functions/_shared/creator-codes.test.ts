import { assertEquals } from "jsr:@std/assert@1";
import { CREATOR_CODE_TRIP_MESSAGE, creatorCodeAllowedOnTrip, discountCodeProblem } from "./creator-codes.ts";

// trips.days as recorded on 16 Dec 2026.
const TRIPS = {
  "indonesia-7": { days: 7, label: "Indonesia" },
  "vietnam-7": { days: 7, label: "Vietnam" },
  cambodia: { days: 14, label: "Cambodia" },
  vietnam: { days: 14, label: "Vietnam" },
  laos: { days: 10, label: "Laos" },
  thailand: { days: 11, label: "Thailand" },
  indonesia: { days: 12, label: "Indonesia" },
  "cambodia-post-festival": { days: 5, label: undefined },
} as const;
const ELIGIBLE = ["cambodia", "vietnam"] as const;
const EXCLUDED = ["indonesia-7", "vietnam-7", "laos", "thailand", "indonesia", "cambodia-post-festival"] as const;

// Same shape creator-eligibility and ambassador-code register.
const creator = { code: "DUTCHIES10", active: true, is_creator: true, applicable_to: ["All"], discount_type: "fixed", discount_amount: 100 };
const promo = { code: "EARLYBIRD100", active: true, is_creator: false, applicable_to: ["All"], discount_type: "fixed", discount_amount: 100 };
const check = (d: Record<string, unknown>, slug: keyof typeof TRIPS) =>
  discountCodeProblem(d, "Code", { label: TRIPS[slug].label, tripDays: TRIPS[slug].days, departureDate: "2027-02-17" });

Deno.test("active creator and partner codes work on the 14-day trips", () => {
  for (const slug of ELIGIBLE) assertEquals(check(creator, slug), null, slug);
});

Deno.test("creator and partner codes are refused on Laos, the 7-day trips and every other trip length", () => {
  for (const slug of EXCLUDED) assertEquals(check(creator, slug), CREATOR_CODE_TRIP_MESSAGE, slug);
  assertEquals(
    CREATOR_CODE_TRIP_MESSAGE,
    "Creator and partner codes are only valid on 14-day ALL IN trips.",
  );
});

Deno.test("only 14 days counts; an unknown trip length is refused", () => {
  for (const days of [14, "14"]) assertEquals(creatorCodeAllowedOnTrip(days), true, String(days));
  for (const days of [5, 7, "7", 10, 11, 12, 21, 0, 7.5, null, undefined, "", "abc"]) {
    assertEquals(creatorCodeAllowedOnTrip(days), false, String(days));
  }
});

Deno.test("a creator code switched off in the Creator Hub stays unusable everywhere", () => {
  const off = { ...creator, active: false };
  for (const slug of [...ELIGIBLE, ...EXCLUDED]) assertEquals(check(off, slug), "Code is inactive", slug);
});

Deno.test("ordinary promo codes work on every trip, as before", () => {
  for (const slug of [...ELIGIBLE, ...EXCLUDED]) assertEquals(check(promo, slug), null, slug);
});

Deno.test("ordinary promo codes keep their own limits", () => {
  assertEquals(check({ ...promo, active: false }, "laos"), "Code is inactive");
  assertEquals(check({ ...promo, expiry_date: "2020-01-01" }, "laos"), "Code has expired");
  assertEquals(check({ ...promo, usage_limit: 3, used_count: 3 }, "laos"), "Code has reached its usage limit");
  assertEquals(check({ ...promo, usage_limit: 3, used_count: 2 }, "laos"), null);
  assertEquals(check({ ...promo, applicable_to: ["Vietnam"] }, "laos"), "Code is not valid for this trip");
  assertEquals(check({ ...promo, applicable_to: ["Vietnam"] }, "vietnam-7"), null);
  assertEquals(check(promo, "vietnam-7"), null);
  assertEquals(check({ ...promo, applicable_months: [3, 4] }, "laos"), "Code is only valid for Mar/Apr departures");
  assertEquals(check({ ...promo, applicable_months: [2] }, "laos"), null);
});

Deno.test("creator codes keep the other limits on eligible trips", () => {
  assertEquals(check({ ...creator, expiry_date: "2020-01-01" }, "vietnam"), "Code has expired");
  assertEquals(check({ ...creator, applicable_months: [6] }, "vietnam"), "Code is only valid for Jun departures");
});
