import { assert, assertEquals, assertStringIncludes } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { departureHeadsUp } from "./departure-notes.ts";
import { tripFinalDetails } from "./trip-details.ts";
import { bookingConfirmedEmail } from "./email.ts";

// Brief 17 Dec 2026: Koh Rong package, 30 Dec departure. New Year's Eve is the boat party with the after party at
// Mad Monkey, and the beach day moves to day 3. Guests are told in the confirmation and the countdown.
Deno.test("only the Koh Rong package's 30 Dec departure has the heads-up", () => {
  assertEquals(departureHeadsUp("cambodia-post-festival", "2026-12-30")?.title, "HEADS UP!");
  assertEquals(departureHeadsUp("cambodia-post-festival", "2026-12-30T00:00:00Z")?.title, "HEADS UP!");
  assertEquals(departureHeadsUp("cambodia-post-festival", "2027-01-06"), null);
  assertEquals(departureHeadsUp("cambodia", "2026-12-30"), null);
  assertEquals(departureHeadsUp(null, "2026-12-30"), null);
});

Deno.test("the countdown's final details for 30 Dec put the boat party on New Year's Eve, other weeks unchanged", () => {
  const nye = tripFinalDetails("cambodia-post-festival", "2026-12-30").finalDetailsHtml;
  assertStringIncludes(nye, "Thursday 31 Dec, New Year's Eve:</strong> pre-party at Treehouse, the Koh Rong Boat Party with $10 of bar credit, then the after party at Mad Monkey instead of Soundgarden.");
  assertStringIncludes(nye, "Friday 1 Jan:</strong> beach day.");
  assertStringIncludes(nye, "Check out:</strong> Monday 4 Jan.");
  const usual = tripFinalDetails("cambodia-post-festival", "2027-01-06").finalDetailsHtml;
  assertStringIncludes(usual, "then the after party at Soundgarden.");
  assertEquals(usual, tripFinalDetails("cambodia-post-festival").finalDetailsHtml);
});

Deno.test("the guest confirmation carries the heads-up only when there is one", () => {
  const base = {
    firstName: "Sam", tripCountry: "Cambodia", tripName: "Koh Rong Ultimate Party Package", departureDate: "2026-12-30", spots: 1,
    balanceAmount: "$121.00 USD", balanceDueDate: "2026-12-23", payBalanceUrl: "https://example.com/pay", bookingRef: "SOL-KRP-001",
    bookingUrl: "https://example.com/b", hasBalance: true,
  };
  const withNote = bookingConfirmedEmail({ ...base, headsUp: departureHeadsUp("cambodia-post-festival", "2026-12-30") }).html;
  assertStringIncludes(withNote, "<strong>HEADS UP!</strong> The itinerary will be slightly different on this departure date.");
  assertStringIncludes(withNote, "your beach day will be Day 3. It&#39;s gonna be epic!");
  assert(!bookingConfirmedEmail({ ...base, departureDate: "2027-01-06", headsUp: null }).html.includes("HEADS UP!"));
});
