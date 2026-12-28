import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { dayDate, itineraryBlock, loadBookingItineraries, loadGuestItinerary, loadTeamItineraryBlocks, pickItinerary, teamItineraryBlocks, type TripItinerary } from "./itinerary.ts";
import { guestItineraryBlock, guestLine, itineraryText } from "./itinerary-days.ts";
import { APP_STORE_URL, balanceReminderEmail, bookingConfirmedEmail, bookingOpsNotificationEmail, dayByDayEmail, departureTeamReminderEmail, ITINERARY_NOTE, PLAY_STORE_URL, tripCountdownEmail, tripTomorrowEmail } from "./email.ts";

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

const loadTeamVersion = async (...a: Parameters<typeof loadBookingItineraries>) => (await loadBookingItineraries(...a)).team;
const fake = (result: unknown) => ({ from: () => ({ select: () => ({ eq: () => result }) }) }) as never;

Deno.test("a failed, throwing or silent read never stops the email", async () => {
  assertEquals(await loadTeamVersion(fake(Promise.resolve({ data: null, error: { message: "relation does not exist" } })), "cambodia", "2026-12-31", new Date()), "");
  assertEquals(await loadTeamVersion(fake(Promise.reject(new Error("network"))), "cambodia", "2026-12-31", new Date()), "");
  assertEquals(await loadTeamVersion(fake(new Promise(() => {})), "cambodia", "2026-12-31", new Date()), "");
  assertEquals(await loadTeamVersion(fake(null), "", "2026-12-31", new Date()), "");
});

Deno.test("a good read lands in the booking email, and the email without it is unchanged", async () => {
  const block = await loadTeamVersion(fake(Promise.resolve({ data: [old, now], error: null })), "cambodia", "2026-12-31", new Date("2026-12-04T00:00:00Z"));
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

// The guest's own version (Kyle, 24 Dec 2026).
const guestTrip: TripItinerary = {
  edition: "", booked_before: null, source: "NEW SHEET", start_weekday: 4,
  days: [
    { title: "Welcome", plan: "Dinner with the crew.", items: [
      { kind: "dinner", text: "Family dinner (6:30 PM)", note: "If the guest is solo, give a $20 bar tab instead." },
      { kind: "other", text: "Not on this trip: the pub crawl" },
      { kind: "odd", text: "Ask the GM" },
      { kind: "transfer", text: "Bus station pick-up", guest: false },
      { kind: "stay", text: "Mad Monkey Koh Rong, 12-bed dorm (special rate)" },
    ] },
    { title: "Travel", items: [
      { kind: "activity", text: "Trek (third party)", guest: "Trek (meet at reception 9:00 AM)" },
      { kind: "other", text: "Dinner is extra", guest: "Dinner is extra (200,000 VND)" },
      { kind: "stay", text: "Mountain retreat, Ha Giang (part of the Loop)" },
    ] },
  ],
};

Deno.test("the guest's version has every day, dated, with times, and none of the team's notes", () => {
  const html = guestItineraryBlock(guestTrip, "2026-12-31");
  for (const s of ["Day 1 · Thu 31 Dec 2026", "Day 2 · Fri 1 Jan 2027", "Family dinner (6:30 PM)", "Trek (meet at reception 9:00 AM)", "Dinner is extra (200,000 VND)", ">Mad Monkey Koh Rong<", ">Mountain retreat, Ha Giang<"]) assertStringIncludes(html, s);
  for (const s of ["bar tab", "Not on this trip", "Ask the GM", "Bus station", "special rate", "12-bed", "third party", "NEW SHEET", "undefined"]) assert(!html.includes(s), s);
});

Deno.test("a stay is just the place for a guest", () => {
  const stay = (text: string) => guestLine({ kind: "stay", text });
  assertEquals(stay("Mad Monkey Hanoi, standard 8-bed dorm (included in the Loop price)"), "Mad Monkey Hanoi");
  assertEquals(stay("Mad Monkey Hoi An, standard dorm (6-bed or bigger)"), "Mad Monkey Hoi An");
  assertEquals(stay("Mad Monkey Luang Prabang, dorm bed (night 1 of 4)"), "Mad Monkey Luang Prabang");
  assertEquals(stay("Homestay, Muang Ngoi"), "Homestay, Muang Ngoi");
});

Deno.test("a guest never gets a day-by-day that could be wrong or half empty", () => {
  assertEquals(guestItineraryBlock(guestTrip, "2026-12-30"), ""); // built for a Thursday
  assertEquals(guestItineraryBlock(guestTrip, ""), "");
  assertEquals(guestItineraryBlock(null, "2026-12-31"), "");
  assertEquals(guestItineraryBlock({ ...guestTrip, days: [] }, "2026-12-31"), "");
});

Deno.test("guest text can't break the email", () => {
  const html = guestItineraryBlock({ ...guestTrip, days: [{ title: "<b>x</b>", plan: "<i>", items: [{ kind: "drinks", text: "x", guest: "<script>1</script>" }] }] }, "2026-12-31");
  assert(!html.includes("<script>") && !html.includes("<b>x</b>") && !html.includes("<i>"));
});

Deno.test("one read gives both versions, and a failed one leaves both emails without it", async () => {
  const both = await loadBookingItineraries(fake(Promise.resolve({ data: [guestTrip], error: null })), "cambodia", "2026-12-31", new Date());
  assertStringIncludes(both.team, "bar tab");
  assert(both.guest.includes("Your day by day") && !both.guest.includes("bar tab"));
  assertEquals(await loadBookingItineraries(fake(Promise.reject(new Error("network"))), "cambodia", "2026-12-31", new Date()), { team: "", guest: "" });
  assertEquals(await loadGuestItinerary(fake(Promise.reject(new Error("network"))), "cambodia", "2026-12-31", new Date()), "");
  assertEquals(await loadGuestItinerary(fake(Promise.resolve({ data: [guestTrip], error: null })), "cambodia", "2026-12-31", new Date()), both.guest);
});

Deno.test("the three guest emails carry it once, with Kyle's note, and read as before without it", () => {
  const itineraryHtml = guestItineraryBlock(guestTrip, "2026-12-31");
  const near = { firstName: "Sam", tripCountry: "Cambodia", tripName: "14-day Cambodia", departureDate: "Dec 31, 2026", daysToGo: 5, bookingRef: "R1", finalDetailsHtml: "<p>Details</p>", whatsappUrl: "" };
  const emails = [
    (x: { itineraryHtml?: string }) => bookingConfirmedEmail({ firstName: "Sam", tripCountry: "Cambodia", tripName: "T", departureDate: "2026-12-31", spots: 1, balanceAmount: "$1", balanceDueDate: "2026-12-24", payBalanceUrl: "https://example.com", bookingRef: "R1", bookingUrl: "https://example.com", hasBalance: true, ...x }).html,
    (x: { itineraryHtml?: string }) => tripCountdownEmail({ ...near, ...x }).html,
    (x: { itineraryHtml?: string }) => balanceReminderEmail({ ...near, balanceAmount: "$1", payBalanceUrl: "https://example.com", ...x }).html,
  ];
  for (const make of emails) {
    const html = make({ itineraryHtml });
    assertEquals(html.split("Your day by day</h2>").length, 2);
    assertEquals(html.split(ITINERARY_NOTE).length, 2);
    assertStringIncludes(html, "at the bottom of this email");
    assert(html.indexOf("Booking ref") < html.indexOf("Your day by day</h2>"));
    // Kyle, 28 Dec 2026: every email with the itinerary says it's in the app too, above the days.
    for (const url of [APP_STORE_URL, PLAY_STORE_URL]) assertEquals(html.split(url).length, 2);
    assert(html.indexOf(APP_STORE_URL) < html.indexOf("Your day by day</h2>"));
    for (const without of [make({}), make({ itineraryHtml: "" })]) assert(!without.includes("day by day") && !without.includes("undefined") && !without.includes(APP_STORE_URL));
  }
});

Deno.test("the day-by-day on its own has the trip, the days and Kyle's note, and escapes the name", () => {
  const { subject, html } = dayByDayEmail({ firstName: "<b>Sam", tripCountry: "Cambodia", tripName: "14-day Cambodia", departureDate: "Dec 31, 2026", bookingRef: "R1", itineraryHtml: guestItineraryBlock(guestTrip, "2026-12-31") });
  assertStringIncludes(subject, "Your Cambodia day by day");
  for (const s of ["14-day Cambodia", "Dec 31, 2026", "Day 2 · Fri 1 Jan 2027", ITINERARY_NOTE, "&lt;b&gt;Sam", "R1"]) assertStringIncludes(html, s);
  assert(!html.includes("<b>Sam") && !html.includes("{{") && !html.includes("undefined"));
});

const meetTrip: TripItinerary = {
  ...now,
  days: [
    { ...now.days[0], meet: [{ time: "6:15 PM", place: "Hostel bar <1>", what: "Family dinner" }, { time: "9:00 PM", place: "Lobby" }], },
    { ...now.days[1], meet_todo: "Two times in the sheet" },
  ],
};

Deno.test("meet times are called out at the top of the day, for the guest and the team", () => {
  for (const html of [guestItineraryBlock(meetTrip, "2026-12-31"), itineraryBlock(meetTrip, "2026-12-31")]) {
    assertEquals(html.split(">Meet</div>").length, 2);
    for (const s of ["6:15 PM", "Hostel bar &lt;1&gt;", "Family dinner", "9:00 PM", "Lobby"]) assertStringIncludes(html, s);
    assert(html.indexOf("6:15 PM") > html.indexOf("Welcome") && html.indexOf("6:15 PM") < html.indexOf("Dinner with the crew."));
    assert(!html.includes("undefined"));
  }
});

Deno.test("a meet time nobody has confirmed is for the team only", () => {
  assertStringIncludes(itineraryBlock(meetTrip, "2026-12-31"), "Two times in the sheet");
  assertStringIncludes(itineraryText(meetTrip, "2026-12-31"), "*Meet time to confirm:* Two times in the sheet");
  assertStringIncludes(itineraryText(meetTrip, "2026-12-31"), "*Meet 6:15 PM* · Hostel bar <1> · Family dinner");
  const guest = guestItineraryBlock(meetTrip, "2026-12-31");
  assert(!guest.includes("Two times") && !guest.toLowerCase().includes("to confirm"));
});

Deno.test("the evening-before email has the plan, and the pay link only when something is owed", () => {
  const v = { firstName: "Sam", tripCountry: "Cambodia", tripName: "14-day Cambodia", departureDate: "Dec 31, 2026", bookingRef: "R1", itineraryHtml: guestItineraryBlock(meetTrip, "2026-12-31") };
  const paid = tripTomorrowEmail(v);
  assertStringIncludes(paid.subject, "Tomorrow: Cambodia");
  for (const s of ["6:15 PM", APP_STORE_URL, ITINERARY_NOTE, "R1"]) assertStringIncludes(paid.html, s);
  assert(!paid.html.includes("%%") && !paid.html.includes("{{") && !paid.html.includes("Pay balance"));
  const owes = tripTomorrowEmail({ ...v, owed: { amount: "$601.00 USD", payUrl: "https://example.com/pay?a=1&b=2" } }).html;
  for (const s of ["$601.00 USD", "https://example.com/pay?a=1&amp;b=2", "Pay balance"]) assertStringIncludes(owes, s);
});
