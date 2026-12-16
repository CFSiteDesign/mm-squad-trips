import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { dayDate, itineraryBlock, loadItineraryBlock, loadTeamItineraryBlocks, pickItinerary, teamItineraryBlocks, type TripItinerary } from "./itinerary.ts";
import { bookingOpsNotificationEmail, departureTeamReminderEmail } from "./email.ts";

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

Deno.test("the team reminder carries the departure's day-by-day once when every guest is on the same route", () => {
  const html = teamItineraryBlocks([now, old], "2026-12-31", [
    { ref: "SOL-CAM-001", bookedAt: new Date("2026-12-01T00:00:00Z") },
    { ref: "GRP-CAM-002", bookedAt: new Date("2026-12-04T00:00:00Z") },
  ]);
  assertEquals(html.split("Day-by-day itinerary").length - 1, 1);
  assertStringIncludes(html, "NEW SHEET");
  assertStringIncludes(html, "Thu 31 Dec 2026");
  assert(!html.includes("For bookings") && !html.includes("OLD SHEET"));
});

Deno.test("guests on the old route and the new one each get their own day-by-day, named by booking", () => {
  const html = teamItineraryBlocks([now, old], "2026-12-31", [
    { ref: "SOL-CAM-001", bookedAt: new Date("2026-11-03T00:00:00Z") },
    { ref: "GRP-CAM-002", bookedAt: new Date("2026-12-04T00:00:00Z") },
    { ref: "SOL-CAM-003", bookedAt: new Date("2026-11-05T00:00:00Z") },
  ]);
  assertEquals(html.split("Day-by-day itinerary").length - 1, 2);
  const [, first, second] = html.split("Day-by-day itinerary");
  assertStringIncludes(first, "SOL-CAM-001, SOL-CAM-003");
  assertStringIncludes(first, "OLD SHEET");
  assertStringIncludes(second, "GRP-CAM-002");
  assertStringIncludes(second, "NEW SHEET");
});

Deno.test("the reminder email shows the day-by-day under the manifest, and still sends when the read fails", async () => {
  const v = { daysOut: 7, tripName: "Cambodia Ultimate", tripDays: 14, departureDate: "Thu, 31 Dec 2026", travellers: 1,
    bookings: [{ ref: "SOL-CAM-001", leadName: "Sam", email: "sam@example.com", phone: "", spots: 1, type: "With a crew", payment: "Paid in full", members: "" }] };
  const guests = [{ ref: "SOL-CAM-001", bookedAt: new Date("2026-12-04T00:00:00Z") }];
  const block = await loadTeamItineraryBlocks(fake(Promise.resolve({ data: [old, now], error: null })), "cambodia", "2026-12-31", guests);
  const withIt = departureTeamReminderEmail({ ...v, itineraryHtml: block }).html;
  assert(withIt.indexOf("SOL-CAM-001") < withIt.indexOf("Day-by-day itinerary"));
  assertStringIncludes(withIt, "Family dinner");
  const failed = await loadTeamItineraryBlocks(fake(Promise.reject(new Error("network"))), "cambodia", "2026-12-31", guests);
  assertEquals(failed, "");
  assertEquals(departureTeamReminderEmail({ ...v, itineraryHtml: failed }).html, departureTeamReminderEmail(v).html);
});
