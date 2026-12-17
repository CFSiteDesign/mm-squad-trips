// Who gets the smaller-crew heads-up, decided in one place.
//
// The trip pages promise: "If fewer than 5 travellers are booked 10 days before
// departure, we'll give you a heads-up and you can cancel." That number is the
// promise, not departures.min_bookings_to_confirm: the minimum to run a trip is
// now 1 (Kyle, Oct 2026), and tying the notice to it silently stopped the email.
export const CREW_NOTICE_UNDER = 5;
export const CREW_NOTICE_MAX_DAYS = 10;
export const CREW_NOTICE_MIN_DAYS = 8;

/** A departure with bookings but fewer than 5 Confirmed travellers. */
export function crewIsSmall(travellers: number): boolean {
  return travellers > 0 && travellers < CREW_NOTICE_UNDER;
}

/** True when a departure with this many Confirmed travellers, this many days out, owes its crew bookers the heads-up. */
export function crewNoticeDue(travellers: number, daysOut: number): boolean {
  return crewIsSmall(travellers) && daysOut >= CREW_NOTICE_MIN_DAYS && daysOut <= CREW_NOTICE_MAX_DAYS;
}

/**
 * A one-off send for a single booking that missed the 8 to 10 day window
 * (POST {"booking_ref": "..."}): same rule, any day up to departure.
 */
export function crewNoticeDueOneOff(travellers: number, daysOut: number): boolean {
  return crewIsSmall(travellers) && daysOut >= 0;
}

export type CrewNoticeBooking = {
  spot_number: number | null;
  lead_email: string | null;
  lead_solo: boolean | null;
  group_size: number | null;
  underfill_notice_sent_at: string | null;
};

/**
 * Crew = flagged crew, or (older and admin rows with no flag) more than one
 * spot. A blank flag on a one-spot booking is a solo traveller. Only the lead
 * row with an email, not told before, gets the notice.
 */
export function getsCrewNotice(b: CrewNoticeBooking): boolean {
  const isCrew = b.lead_solo === false || (b.lead_solo == null && Number(b.group_size ?? 1) > 1);
  return Number(b.spot_number ?? 1) === 1 && isCrew && !b.underfill_notice_sent_at && !!b.lead_email;
}
