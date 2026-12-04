import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { dayDate, itineraryBlock, loadItineraryBlock, pickItinerary, type TripItinerary } from "./itinerary.ts";
import { bookingOpsNotificationEmail } from "./email.ts";

const now: TripItinerary = {
  edition: "", booked_before: null, source: "NEW SHEET", start_weekday: 4,
  days: [
    { title: "Welcome", plan: "Dinner with the crew.", items: [{ kind: "dinner", text: "Family dinner", note: "Ask for Thursday." }, { kind: "stay", text: "8-bed dorm" }] },
    { title: "Boat day", items: [{ kind: "activity", text: "Boat party (ticket + $10 bar credit)" }] },
  ],
};
const old: TripItinerary = { ...now, edition: "old-route", booked_before: "2026-11-11T03:32:51Z", source: "OLD SHEET" };

Deno.test("day 1 is the departure date, and dates roll over the month and year", () => {
  assertEquals(dayDate("2026-12-31", 1), "Thu 31 Dec 2026");
  assertEquals(dayDate("2026-12-31", 2), "Fri 1 Jan 2027");
  assertEquals(dayDate("2027-02-24", 14), "Tue 9 Mar 2027");
  assertEquals(dayDate("", 1), "");
});

Deno.test("a booking made before a route changed keeps the old route", () => {
  assertEquals(pickItinerary([now, old], new Date("2026-11-03T00:00:00Z"))?.source, "OLD SHEET");
  assertEquals(pickItinerary([now, old], new Date("2026-11-11T03:32:51Z"))?.source, "NEW SHEET");
  assertEquals(pickItinerary([old, now], new Date("2026-12-04T00:00:00Z"))?.source, "NEW SHEET");
  assertEquals(pickItinerary([], new Date()), null);
});

Deno.test("the block has every day, dated, with what to book", () => {
  const html = itineraryBlock(now, "2026-12-31");
  for (const s of ["Thu 31 Dec 2026", "Fri 1 Jan 2027", "Family dinner", "Ask for Thursday.", "8-bed dorm", "$10 bar credit", "NEW SHEET"]) assertStringIncludes(html, s);
  assert(!html.includes("Check the days"));
});

Deno.test("a departure on another weekday is flagged", () => {
  assertStringIncludes(itineraryBlock(now, "2026-12-30"), "starts on a Wed, but the itinerary is built for a Thu start");
});

Deno.test("a trip with no day-by-day says so", () => {
  assertStringIncludes(itineraryBlock(null, "2026-12-31"), "No day-by-day has been added");
});

Deno.test("sheet text can't break the email", () => {
  const html = itineraryBlock({ ...now, days: [{ title: "<b>x</b>", items: [{ kind: "odd", text: "<script>1</script>" }] }] }, "2026-12-31");
  assert(!html.includes("<script>") && !html.includes("<b>x</b>"));
});

const fake = (result: unknown) => ({ from: () => ({ select: () => ({ eq: () => result }) }) }) as never;

Deno.test("a failed, throwing or silent read never stops the email", async () => {
  assertEquals(await loadItineraryBlock(fake(Promise.resolve({ data: null, error: { message: "relation does not exist" } })), "cambodia", "2026-12-31", new Date()), "");
  assertEquals(await loadItineraryBlock(fake(Promise.reject(new Error("network"))), "cambodia", "2026-12-31", new Date()), "");
  assertEquals(await loadItineraryBlock(fake(new Promise(() => {})), "cambodia", "2026-12-31", new Date()), "");
  assertEquals(await loadItineraryBlock(fake(null), "", "2026-12-31", new Date()), "");
});

Deno.test("a good read lands in the booking email, and the email without it is unchanged", async () => {
  const block = await loadItineraryBlock(fake(Promise.resolve({ data: [old, now], error: null })), "cambodia", "2026-12-31", new Date("2026-12-04T00:00:00Z"));
  const v = { leadName: "Sam {{bookingRef}}", leadEmail: "sam@example.com", tripName: "Cambodia Ultimate", departureDate: "2026-12-31", spots: 1, amount: "0.00 USD", bookingRef: "SOL-CAM-999" };
  const withIt = bookingOpsNotificationEmail({ ...v, itineraryHtml: block });
  const without = bookingOpsNotificationEmail(v);
  assertEquals(withIt.subject, without.subject);
  assertStringIncludes(withIt.html, "Fri 1 Jan 2027");
  assertEquals(withIt.html.replace(block, ""), without.html);
  assert(!without.html.includes("Day-by-day"));
});
