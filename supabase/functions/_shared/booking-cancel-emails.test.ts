import { assert, assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { cancelEmails, longDate, usd } from "./booking-cancel-emails.ts";

const info = { bookingRef: "SOL-LAO-009", leadName: "Sam Tester", leadEmail: "sam@example.com", spots: 2, tripName: "Laos Ultimate", departureDate: "2027-01-10" };

Deno.test("cancel: the guest and Reden, Adel + Mark are all emailed", () => {
  const out = cancelEmails(info, { status: "sent", cents: 9900 }, true);
  assertEquals(out.map((m) => m.templateName), ["booking_cancelled", "booking_cancelled_ops"]);
  assertEquals(out[0].to, ["sam@example.com"]);
  assertEquals(out[1].to, ["reden@madmonkeyhostels.com", "adel@madmonkeyhostels.com", "mark.tabugo@madmonkeyhostels.com"]);
  assertStringIncludes(out[0].html, "Hey Sam,");
  assertStringIncludes(out[0].html, "We've refunded <strong>$99</strong>");
  assertStringIncludes(out[0].subject, "SOL-LAO-009");
  assertStringIncludes(out[1].subject, "Cancel in Cloudbeds + Rezdy: SOL-LAO-009, Laos Ultimate, Sun 10 Jan 2027".replace("Sun 10", longDate("2027-01-10").includes(",") ? "Sun, 10" : "Sun 10"));
  assertStringIncludes(out[1].html, "$99 refunded");
  assertStringIncludes(out[1].html, "Yes, cancellation email sent");
  assert(!out[1].html.includes("/admin"), "no admin link in the ops email");
});

Deno.test("cancel: no refund and the guest unticked, only ops hear", () => {
  const out = cancelEmails(info, null, false);
  assertEquals(out.map((m) => m.templateName), ["booking_cancelled_ops"]);
  assertStringIncludes(out[0].html, "No refund");
  assertStringIncludes(out[0].html, ">No<");
});

Deno.test("cancel: a refund Stripe refused reads as being processed, and a bad email skips the guest", () => {
  const failed = cancelEmails(info, { status: "failed", cents: 46000 }, true);
  assertStringIncludes(failed[0].html, "Your refund of <strong>$460</strong> is being processed");
  assertStringIncludes(failed[1].html, "$460 refund failed, retry in admin");
  const noEmail = cancelEmails({ ...info, leadEmail: "not an email" }, null, true);
  assertEquals(noEmail.map((m) => m.templateName), ["booking_cancelled_ops"]);
});

Deno.test("cancel: copy has no em dashes and escapes names", () => {
  const out = cancelEmails({ ...info, leadName: "<b>Bo</b>" }, { status: "sent", cents: 12345 }, true);
  const EM_DASH = String.fromCharCode(0x2014);
  for (const m of out) assert(!m.html.includes(EM_DASH) && !m.subject.includes(EM_DASH), "em dash in " + m.templateName);
  assert(!out[1].html.includes("<b>Bo</b>"));
  assertEquals(usd(12345), "$123.45");
  assertEquals(longDate(null), "");
});
