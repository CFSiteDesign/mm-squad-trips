import { assertEquals } from "jsr:@std/assert@1";
import { discountCodeProblem } from "./creator-codes.ts";

// Every live trip and the country label its codes are matched against.
const TRIPS = {
  "indonesia-7": "Indonesia",
  "vietnam-7": "Vietnam",
  cambodia: "Cambodia",
  vietnam: "Vietnam",
  laos: "Laos",
  thailand: "Thailand",
  indonesia: "Indonesia",
  "cambodia-post-festival": undefined,
} as const;
const ALL = Object.keys(TRIPS) as (keyof typeof TRIPS)[];

// Same shape creator-eligibility and ambassador-code register.
const creator = { code: "DUTCHIES10", active: true, is_creator: true, applicable_to: ["All"], discount_type: "fixed", discount_amount: 100 };
const promo = { code: "EARLYBIRD100", active: true, is_creator: false, applicable_to: ["All"], discount_type: "fixed", discount_amount: 100 };
const check = (d: Record<string, unknown>, slug: keyof typeof TRIPS) =>
  discountCodeProblem(d, "Code", { label: TRIPS[slug], departureDate: "2027-02-17" });

Deno.test("active creator and partner codes work on every trip", () => {
  for (const slug of ALL) assertEquals(check(creator, slug), null, slug);
  // Codes saved with $0 off (tracking only) count too.
  for (const slug of ALL) assertEquals(check({ ...creator, discount_amount: 0 }, slug), null, slug);
});

Deno.test("a creator code switched off in the Creator Hub stays unusable everywhere", () => {
  const off = { ...creator, active: false };
  for (const slug of ALL) assertEquals(check(off, slug), "Code is inactive", slug);
});

Deno.test("ordinary promo codes work on every trip, as before", () => {
  for (const slug of ALL) assertEquals(check(promo, slug), null, slug);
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

Deno.test("creator codes keep the other limits", () => {
  assertEquals(check({ ...creator, expiry_date: "2020-01-01" }, "vietnam"), "Code has expired");
  assertEquals(check({ ...creator, applicable_months: [6] }, "vietnam"), "Code is only valid for Jun departures");
});
