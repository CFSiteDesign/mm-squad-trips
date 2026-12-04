// The guest's day-by-day in the new-booking email to the team (Charlie, 4 Dec 2026): every day of the trip with its real date,
// so reservations can start booking straight from the email. The days come from the team's itinerary sheets and live in
// `trip_itineraries`, not here, because this repo is public and a change to a day shouldn't need the webhook redeployed.
// Only the team email uses this; guests never get it.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

export type ItineraryItem = { kind: string; text: string; note?: string };
export type ItineraryDay = { title: string; plan?: string; items: ItineraryItem[] };
export type TripItinerary = { edition: string; booked_before: string | null; source: string; start_weekday: number; days: ItineraryDay[] };

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const KIND: Record<string, string> = {
  stay: "Stay", transfer: "Transfer", activity: "Activity", breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", drinks: "Drinks", other: "Note",
};
const LOAD_MS = 5000;

const esc = (s: unknown) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** "2026-12-09" → a UTC date; anything else → null. */
function utc(iso: string): Date | null {
  const d = /^\d{4}-\d{2}-\d{2}/.test(iso) ? new Date(`${iso.slice(0, 10)}T00:00:00Z`) : null;
  return d && !isNaN(d.getTime()) ? d : null;
}

/** Day 1 is the departure date. "" when the date isn't known. */
export function dayDate(departureDate: string, dayNumber: number): string {
  const d = utc(departureDate);
  if (!d) return "";
  d.setUTCDate(d.getUTCDate() + dayNumber - 1);
  return `${DOW[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** The version this guest bought: an older route if they booked before it changed, otherwise the one on sale. */
export function pickItinerary(all: TripItinerary[], bookedAt: Date): TripItinerary | null {
  const older = all
    .filter((i) => i.booked_before && bookedAt.getTime() < Date.parse(i.booked_before))
    .sort((a, b) => Date.parse(a.booked_before!) - Date.parse(b.booked_before!));
  return older[0] ?? all.find((i) => !i.booked_before) ?? null;
}

/** The block for the email, as table rows. Everything is escaped here. */
export function itineraryBlock(it: TripItinerary | null, departureDate: string): string {
  const title = `<h2 style="margin:0 0 8px 0;font-size:18px;font-weight:900;text-transform:uppercase;letter-spacing:-.01em">Day-by-day itinerary</h2>`;
  const wrap = (inner: string) => `<tr><td style="padding:0 24px 16px 24px;font-size:14px;line-height:1.45">${title}${inner}</td></tr>`;
  if (!it?.days?.length) return wrap(`<p style="margin:0;color:#555">No day-by-day has been added for this trip yet.</p>`);

  const start = utc(departureDate);
  const offDay = start && start.getUTCDay() !== it.start_weekday
    ? `<p style="margin:0 0 10px 0;padding:8px 10px;border:2px solid #0a0a0a;background:#ff6600"><strong>Check the days:</strong> this trip starts on a ${DOW[start.getUTCDay()]}, but the itinerary is built for a ${DOW[it.start_weekday]} start.</p>`
    : "";
  const rows = it.days.map((day, i) => {
    const lines = day.items.map((x) =>
      `<tr><td width="72" style="padding:2px 8px 2px 0;vertical-align:top;font-size:12px;font-weight:700;color:#555">${esc(KIND[x.kind] ?? "Note")}</td><td style="padding:2px 0;vertical-align:top;font-size:14px">${esc(x.text)}${
        x.note ? `<br><span style="font-size:12px;color:#555">${esc(x.note)}</span>` : ""}</td></tr>`).join("");
    return `<tr><td style="padding:8px 12px;background:#ccff01;border:1px solid #0a0a0a"><strong>Day ${i + 1}</strong>${
      start ? ` · <strong>${dayDate(departureDate, i + 1)}</strong>` : ""} · ${esc(day.title)}</td></tr>
<tr><td style="padding:8px 12px 10px 12px;border:1px solid #0a0a0a">${
      day.plan ? `<div style="margin:0 0 6px 0">${esc(day.plan)}</div>` : ""
    }<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${lines}</table></td></tr>`;
  }).join("\n");
  return wrap(`${offDay}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:2px solid #0a0a0a;border-collapse:collapse">
${rows}
</table>
<p style="margin:8px 0 0 0;font-size:12px;color:#555">From the sheet: ${esc(it.source)}. Day 1 is the departure date.</p>`);
}

/**
 * Reads the trip's itinerary and builds the block. Never throws and never holds up a booking: if the read fails or is slow,
 * the team still gets the normal email, just without this part.
 */
export async function loadItineraryBlock(sb: SupabaseClient, tripSlug: string | null | undefined, departureDate: string, bookedAt: Date): Promise<string> {
  if (!tripSlug) return "";
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const read = sb.from("trip_itineraries").select("edition,booked_before,source,start_weekday,days").eq("trip_slug", tripSlug);
    const late = new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error(`no answer in ${LOAD_MS} ms`)), LOAD_MS); });
    const { data, error } = await Promise.race([read, late]);
    if (error) throw new Error(error.message);
    return itineraryBlock(pickItinerary((data ?? []) as TripItinerary[], bookedAt), departureDate);
  } catch (e) {
    console.warn(`itinerary for ${tripSlug} left out of the email:`, e instanceof Error ? e.message : e);
    return "";
  } finally {
    clearTimeout(timer);
  }
}
