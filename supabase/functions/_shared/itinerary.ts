// The guest's day-by-day in the new-booking email to the team (Charlie, 4 Dec 2026): every day of the trip with its real date,
// so reservations can start booking straight from the email. The days come from the team's itinerary sheets and live in
// `trip_itineraries`, not here, because this repo is public and a change to a day shouldn't need the webhook redeployed.
// itineraryBlock is the team's version (new booking, and the reminder before departure), with their notes. Guests get
// guestItineraryBlock (itinerary-days.ts) in their confirmation and pre-departure emails, with the notes left out.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

import { dayDate, esc, guestItineraryBlock, kindLabel, meetRow, offWeekday, pickItinerary, utc, type TripItinerary } from "./itinerary-days.ts";

// The dates and the pick of the guest's version live in itinerary-days.ts, shared with the admin booking screen.
export { dayDate, pickItinerary };
export type { ItineraryDay, ItineraryItem, TripItinerary } from "./itinerary-days.ts";

const LOAD_MS = 5000;

/** The block for the email, as table rows. Everything is escaped here. `forRefs` names the bookings it is for, when a departure has more than one route. */
export function itineraryBlock(it: TripItinerary | null, departureDate: string, forRefs?: string[]): string {
  const title = `<h2 style="margin:0 0 8px 0;font-size:18px;font-weight:900;text-transform:uppercase;letter-spacing:-.01em">Day-by-day itinerary</h2>${
    forRefs?.length ? `<p style="margin:0 0 8px 0"><strong>For bookings:</strong> ${esc(forRefs.join(", "))}</p>` : ""}`;
  const wrap = (inner: string) => `<tr><td style="padding:0 24px 16px 24px;font-size:14px;line-height:1.45">${title}${inner}</td></tr>`;
  if (!it?.days?.length) return wrap(`<p style="margin:0;color:#555">No day-by-day has been added for this trip yet.</p>`);

  const start = utc(departureDate);
  const off = offWeekday(it, departureDate);
  const offDay = off
    ? `<p style="margin:0 0 10px 0;padding:8px 10px;border:2px solid #0a0a0a;background:#ff6600"><strong>Check the days:</strong> ${off.charAt(0).toLowerCase()}${off.slice(1)}</p>`
    : "";
  const rows = it.days.map((day, i) => {
    const lines = day.items.map((x) =>
      `<tr><td width="72" style="padding:2px 8px 2px 0;vertical-align:top;font-size:12px;font-weight:700;color:#555">${esc(kindLabel(x.kind))}</td><td style="padding:2px 0;vertical-align:top;font-size:14px">${esc(x.text)}${
        x.note ? `<br><span style="font-size:12px;color:#555">${esc(x.note)}</span>` : ""}</td></tr>`).join("");
    return `<tr><td style="padding:8px 12px;background:#ccff01;border:1px solid #0a0a0a"><strong>Day ${i + 1}</strong>${
      start ? ` · <strong>${dayDate(departureDate, i + 1)}</strong>` : ""} · ${esc(day.title)}</td></tr>
${meetRow(day)}${
      day.meet_todo ? `<tr><td style="padding:8px 12px;border:1px solid #0a0a0a;background:#ff6600;color:#0a0a0a"><strong>Meet time to confirm:</strong> ${esc(day.meet_todo)}</td></tr>` : ""
    }<tr><td style="padding:8px 12px 10px 12px;border:1px solid #0a0a0a">${
      day.plan ? `<div style="margin:0 0 6px 0">${esc(day.plan)}</div>` : ""
    }<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${lines}</table></td></tr>`;
  }).join("\n");
  return wrap(`${offDay}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:2px solid #0a0a0a;border-collapse:collapse">
${rows}
</table>
<p style="margin:8px 0 0 0;font-size:12px;color:#555">From the sheet: ${esc(it.source)}. Day 1 is the departure date.</p>`);
}

/**
 * Reads the trip's itinerary once and builds both versions for a new booking: the team's and the guest's. Never throws and
 * never holds up a booking: if the read fails or is slow, both emails still go, just without this part.
 */
export function loadBookingItineraries(sb: SupabaseClient, tripSlug: string | null | undefined, departureDate: string, bookedAt: Date): Promise<{ team: string; guest: string }> {
  return loadBlock(sb, tripSlug, { team: "", guest: "" }, (all) => {
    const it = pickItinerary(all, bookedAt, departureDate);
    return { team: itineraryBlock(it, departureDate), guest: guestBlock(it, tripSlug, departureDate) };
  });
}

/** The guest's version on its own, for the emails before departure. Same promise: "" rather than an error. */
export function loadGuestItinerary(sb: SupabaseClient, tripSlug: string | null | undefined, departureDate: string, bookedAt: Date): Promise<string> {
  return loadBlock(sb, tripSlug, "", (all) => guestBlock(pickItinerary(all, bookedAt, departureDate), tripSlug, departureDate));
}

function guestBlock(it: TripItinerary | null, tripSlug: string | null | undefined, departureDate: string): string {
  const html = guestItineraryBlock(it, departureDate);
  if (!html) console.warn(`no day-by-day in the guest email for ${tripSlug} ${departureDate}: ${it ? offWeekday(it, departureDate) ?? "no days or date" : "none added yet"}`);
  return html;
}

export type TeamItineraryBooking = { ref: string; bookedAt: Date };

/**
 * The day-by-day for a whole departure, in the property-team reminder (Adel, 16 Dec 2026). Guests who booked before a route
 * changed keep the old route, so a departure can have two: then each route gets its own block, naming its bookings.
 */
export function teamItineraryBlocks(all: TripItinerary[], departureDate: string, bookings: TeamItineraryBooking[]): string {
  const byRoute = new Map<TripItinerary | null, string[]>();
  for (const b of bookings) {
    const it = pickItinerary(all, b.bookedAt, departureDate);
    byRoute.set(it, [...(byRoute.get(it) ?? []), b.ref]);
  }
  if (byRoute.size === 0) return itineraryBlock(pickItinerary(all, new Date(), departureDate), departureDate);
  if (byRoute.size === 1) return itineraryBlock([...byRoute.keys()][0], departureDate);
  return [...byRoute].map(([it, refs]) => itineraryBlock(it, departureDate, refs)).join("\n");
}

/** Same promise as loadBookingItineraries: never throws, never holds up the reminder. */
export function loadTeamItineraryBlocks(sb: SupabaseClient, tripSlug: string | null | undefined, departureDate: string, bookings: TeamItineraryBooking[]): Promise<string> {
  return loadBlock(sb, tripSlug, "", (all) => teamItineraryBlocks(all, departureDate, bookings));
}

async function loadBlock<T>(sb: SupabaseClient, tripSlug: string | null | undefined, empty: T, build: (all: TripItinerary[]) => T): Promise<T> {
  if (!tripSlug) return empty;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const read = sb.from("trip_itineraries").select("edition,booked_before,source,start_weekday,days").eq("trip_slug", tripSlug);
    const late = new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error(`no answer in ${LOAD_MS} ms`)), LOAD_MS); });
    const { data, error } = await Promise.race([read, late]);
    if (error) throw new Error(error.message);
    return build((data ?? []) as TripItinerary[]);
  } catch (e) {
    console.warn(`itinerary for ${tripSlug} left out of the email:`, e instanceof Error ? e.message : e);
    return empty;
  } finally {
    clearTimeout(timer);
  }
}
