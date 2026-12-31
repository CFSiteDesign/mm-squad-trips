import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { balancePaidEmail, bookingConfirmedEmail } from "./email.ts";

const booking = {
  firstName: "Sam", tripCountry: "Vietnam", tripName: "Vietnam Ultimate", departureDate: "2027-01-13", spots: 1, balanceAmount: "$841.00 USD",
  balanceDueDate: "2027-01-06", payBalanceUrl: "https://example.com/pay", bookingRef: "SOL-VIE-000", bookingUrl: "https://example.com", hasBalance: true,
};

Deno.test("the booking confirmation writes its dates like every other guest email", () => {
  const { html } = bookingConfirmedEmail(booking);
  assert(html.includes("<strong>Jan 13, 2027</strong>"));
  assert(html.includes("Jan 6, 2027 (7 days before departure)"));
  assert(!/\d{4}-\d{2}-\d{2}/.test(html));
});

Deno.test("a date that is already written out, or isn't a real one, is left as it is", () => {
  for (const departureDate of ["Jan 13, 2027", "2027-13-45", "mid January"]) {
    const { html } = bookingConfirmedEmail({ ...booking, departureDate });
    assert(html.includes(`<strong>${departureDate}</strong>`));
    assert(!html.includes("Invalid Date"));
  }
});

Deno.test("the balance paid email has no long dashes", () => {
  const { subject, html } = balancePaidEmail({
    firstName: "Sam", tripName: "Vietnam Ultimate", departureDate: "Jan 13, 2027", spots: 1, amountCharged: "$841.00", totalPaid: "$940.00",
    bookingRef: "SOL-VIE-000", bookingUrl: "https://example.com",
  });
  assertEquals(subject, "Final payment confirmed, you're all paid up ✅");
  assert(html.includes("for your trip, so you're 100% paid up."));
  assert(!/[—–]/.test(subject + html));
});
