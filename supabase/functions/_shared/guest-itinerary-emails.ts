// When a guest gets their day-by-day before the trip (Kyle, 28 Dec 2026: email them loads, and if they don't open it, email
// them again). Pure, covered by guest-itinerary-emails.test.ts; send-departure-reminders does the reading and sending.
//
//   on booking       booking_confirmed                          has the day-by-day
//   14 to 8 days     trip_day_by_day                            the day-by-day on its own
//   6 to 4 days      trip_countdown_7d / balance_reminder_7d    final details, has the day-by-day
//   the day before   trip_tomorrow                              the day-by-day again, Day 1 is tomorrow
//   2 days after an unopened one of the middle two: the same email once more, rebuilt with today's facts

export const DAY_BY_DAY = "trip_day_by_day";
export const TOMORROW = "trip_tomorrow";
export const FINAL_DETAILS = ["trip_countdown_7d", "balance_reminder_7d"];
export const SENT_AGAIN_FOR = [DAY_BY_DAY, ...FINAL_DETAILS];

export const EARLY_FROM_DAYS = 14;
export const EARLY_TO_DAYS = 8;
/** Someone who has just booked got the day-by-day in their confirmation, so the early email leaves them alone for now. */
export const JUST_BOOKED_DAYS = 3;

const HOUR = 3_600_000;
// The run is daily at the same time, so 47 hours is "two days ago" even when one run starts a little earlier than the other.
export const AGAIN_AFTER_MS = 47 * HOUR;
// One missed run is caught up. Past that it's too late to call it a reminder.
export const AGAIN_UNTIL_MS = 95 * HOUR;

export type SentEmail = {
  id: string;
  template_name: string;
  created_at: string;
  open_token?: string | null;
  opened_at?: string | null;
  metadata?: { booking_ref?: string; resend_of?: string } | null;
};

/**
 * Which emails go again: sent about two days ago with open tracking, not opened, and still the last one that booking got.
 * Each email goes again once at most, and a second copy never causes a third.
 */
export function dueAgain(log: SentEmail[], now = Date.now()): SentEmail[] {
  const again = new Set(log.map((e) => e.metadata?.resend_of).filter(Boolean));
  const newest = new Map<string, SentEmail>();
  for (const e of log) {
    const ref = e.metadata?.booking_ref;
    if (!ref || ![...SENT_AGAIN_FOR, TOMORROW].includes(e.template_name)) continue;
    const seen = newest.get(ref);
    if (!seen || Date.parse(e.created_at) > Date.parse(seen.created_at)) newest.set(ref, e);
  }
  return [...newest.values()].filter((e) => {
    const age = now - Date.parse(e.created_at);
    return SENT_AGAIN_FOR.includes(e.template_name) && !!e.open_token && !e.opened_at && !e.metadata?.resend_of && !again.has(e.id) &&
      age >= AGAIN_AFTER_MS && age < AGAIN_UNTIL_MS;
  });
}

/** The second copy says so in the subject, so it doesn't look like a mistake. */
export const againSubject = (subject: string) => `In case you missed it: ${subject}`;
