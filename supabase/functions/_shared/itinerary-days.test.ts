import { assert, assertEquals, assertStringIncludes } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { itineraryText, offWeekday, type TripItinerary } from "./itinerary-days.ts";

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
