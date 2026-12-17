import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { crewNoticeDue, crewNoticeDueOneOff, getsCrewNotice } from "./crew-notice.ts";

Deno.test("fewer than 5 travellers, 8 to 10 days out, owes the heads-up", () => {
  for (const travellers of [1, 2, 3, 4]) {
    for (const daysOut of [8, 9, 10]) assertEquals(crewNoticeDue(travellers, daysOut), true);
  }
});

Deno.test("5 or more travellers, or no travellers, owes nothing", () => {
  assertEquals(crewNoticeDue(5, 10), false);
  assertEquals(crewNoticeDue(12, 9), false);
  assertEquals(crewNoticeDue(0, 10), false);
});

Deno.test("outside the 8 to 10 day window nothing is sent", () => {
  assertEquals(crewNoticeDue(1, 11), false);
  assertEquals(crewNoticeDue(1, 7), false);
});

Deno.test("only crew lead bookers with an email, not already told, get it", () => {
  const lead = { spot_number: 1, lead_email: "a@b.co", lead_solo: false, group_size: 1, underfill_notice_sent_at: null };
  assertEquals(getsCrewNotice(lead), true);
  assertEquals(getsCrewNotice({ ...lead, lead_solo: null, group_size: 2 }), true);
  assertEquals(getsCrewNotice({ ...lead, lead_solo: true }), false);
  assertEquals(getsCrewNotice({ ...lead, lead_solo: null, group_size: 1 }), false);
  assertEquals(getsCrewNotice({ ...lead, spot_number: 2 }), false);
  assertEquals(getsCrewNotice({ ...lead, lead_email: null }), false);
  assertEquals(getsCrewNotice({ ...lead, underfill_notice_sent_at: "2026-12-10T02:00:00Z" }), false);
});

Deno.test("a one-off send works any day up to departure, but only for a crew under 5", () => {
  assertEquals(crewNoticeDueOneOff(2, 6), true);
  assertEquals(crewNoticeDueOneOff(2, 0), true);
  assertEquals(crewNoticeDueOneOff(2, -1), false);
  assertEquals(crewNoticeDueOneOff(5, 6), false);
});
