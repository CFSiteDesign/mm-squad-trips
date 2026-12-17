import { assert, assertEquals, assertStringIncludes } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { itineraryText, offWeekday, pickItinerary, type TripItinerary } from "./itinerary-days.ts";

const it: TripItinerary = {
  edition: "", booked_before: null, source: "NEW SHEET", start_weekday: 4,
  days: [
    { title: "Welcome", plan: "Dinner with\nthe crew.", items: [{ kind: "dinner", text: "Family dinner", note: "Solo: $20 bar tab." }, { kind: "stay", text: "8-bed dorm" }] },
    { title: "Boat day", items: [{ kind: "activity", text: "Boat day (2:00 PM to 6:00 PM)" }, { kind: "mystery", text: "Bring a towel" }] },
  ],
};

Deno.test("the group chat copy has the booking, then every day dated with what's booked", () => {
  const text = itineraryText(it, "2026-12-31", ["*Cambodia Ultimate · SOL-CAM-999*", "Guest: Sam", ""]);
  assertEquals(text, [
    "*Cambodia Ultimate · SOL-CAM-999*\nGuest: Sam",
    "*Day 1 · Thu 31 Dec 2026 · Welcome*\nDinner with the crew.\n- Dinner: Family dinner (Solo: $20 bar tab.)\n- Stay: 8-bed dorm",
    "*Day 2 · Fri 1 Jan 2027 · Boat day*\n- Activity: Boat day (2:00 PM to 6:00 PM)\n- Note: Bring a towel",
  ].join("\n\n"));
});

Deno.test("a departure on another weekday is flagged in the copy too", () => {
  assertEquals(offWeekday(it, "2026-12-31"), null);
  assertEquals(offWeekday(it, "2026-12-30"), "This trip starts on a Wed, but the itinerary is built for a Thu start.");
  assertStringIncludes(itineraryText(it, "2026-12-30"), "Check the days: This trip starts on a Wed");
});

Deno.test("no date means undated days, and no itinerary says so", () => {
  const text = itineraryText(it, "");
  assert(text.startsWith("*Day 1 · Welcome*"));
  assertEquals(offWeekday(it, ""), null);
  assertEquals(itineraryText(null, "2026-12-31", ["*SOL-PHI-001*"]), "*SOL-PHI-001*\nNo day-by-day has been added for this trip yet.");
});

// Brief 17 Dec 2026: the Koh Rong package's 30 Dec departure has its own days (New Year's Eve), for everyone on it.
Deno.test("a departure's own edition is picked for that date only, whenever they booked", () => {
  const mk = (edition: string, booked_before: string | null, source: string): TripItinerary => ({ edition, booked_before, source, start_weekday: 3, days: [] });
  const onSale = mk("", null, "ON SALE");
  const nye = mk("2026-12-30", null, "NYE");
  const old = mk("old-route", "2026-11-11T00:00:00Z", "OLD");
  // The NYE row listed first must not become the default for other dates.
  const all = [nye, onSale, old];
  assertEquals(pickItinerary(all, new Date("2026-12-01T00:00:00Z"), "2026-12-30")?.source, "NYE");
  assertEquals(pickItinerary(all, new Date("2026-10-01T00:00:00Z"), "2026-12-30")?.source, "NYE");
  assertEquals(pickItinerary(all, new Date("2026-12-01T00:00:00Z"), "2027-01-06")?.source, "ON SALE");
  assertEquals(pickItinerary(all, new Date("2026-10-01T00:00:00Z"), "2027-01-06")?.source, "OLD");
  assertEquals(pickItinerary(all, new Date("2026-12-01T00:00:00Z"))?.source, "ON SALE");
  assertEquals(pickItinerary([nye], new Date("2026-12-01T00:00:00Z"), "2027-01-06"), null);
});
