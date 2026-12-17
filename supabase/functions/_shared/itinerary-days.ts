// The guest's dated day-by-day, without any database or HTML: the team's new-booking email (itinerary.ts) and the
// admin booking screen (Reden, 6 Dec 2026) both use it, so a booking reads the same in both places. The admin page
// imports this file too, so it has no imports of its own.
// The days themselves live in `trip_itineraries`, never in this public repo.

export type ItineraryItem = { kind: string; text: string; note?: string };
export type ItineraryDay = { title: string; plan?: string; items: ItineraryItem[] };
export type TripItinerary = { edition: string; booked_before: string | null; source: string; start_weekday: number; days: ItineraryDay[] };

export const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const KIND: Record<string, string> = {
  stay: "Stay", transfer: "Transfer", activity: "Activity", breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", drinks: "Drinks", other: "Note",
};
export const kindLabel = (kind: string) => KIND[kind] ?? "Note";

/** "2026-12-09" → a UTC date; anything else → null. */
export function utc(iso: string): Date | null {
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

/**
 * An edition named after a departure date ("2026-12-30") is that one departure's own day-by-day, for everyone on it,
 * whenever they booked. First one: the Koh Rong package's New Year's Eve departure (brief 17 Dec 2026).
 */
export const isDepartureEdition = (i: Pick<TripItinerary, "edition">) => /^\d{4}-\d{2}-\d{2}$/.test(i.edition ?? "");

/**
 * The version this guest gets: their departure's own day-by-day if it has one, otherwise an older route if they booked
 * before it changed, otherwise the one on sale. Another departure's own edition is never picked.
 */
export function pickItinerary(all: TripItinerary[], bookedAt: Date, departureDate?: string | null): TripItinerary | null {
  const day = departureDate ? departureDate.slice(0, 10) : "";
  const own = day ? all.find((i) => isDepartureEdition(i) && i.edition === day) : undefined;
  if (own) return own;
  const routes = all.filter((i) => !isDepartureEdition(i));
  const older = routes
    .filter((i) => i.booked_before && bookedAt.getTime() < Date.parse(i.booked_before))
    .sort((a, b) => Date.parse(a.booked_before!) - Date.parse(b.booked_before!));
  return older[0] ?? routes.find((i) => !i.booked_before) ?? null;
}

/** When the departure falls on another weekday than the sheet was built for, the days need checking. Null when it's fine. */
export function offWeekday(it: TripItinerary, departureDate: string): string | null {
  const start = utc(departureDate);
  return start && start.getUTCDay() !== it.start_weekday
    ? `This trip starts on a ${DOW[start.getUTCDay()]}, but the itinerary is built for a ${DOW[it.start_weekday]} start.`
    : null;
}

/**
 * Plain text to paste into the property group chats (Reden, 6 Dec 2026). *Bold* works in Google Chat and WhatsApp.
 * The header lines are the booking's own (ref, names, trip), then every day with its date.
 */
export function itineraryText(it: TripItinerary | null, departureDate: string, header: string[] = []): string {
  const head = header.map((l) => l.trim()).filter(Boolean);
  if (!it?.days?.length) return [...head, "No day-by-day has been added for this trip yet."].join("\n");
  const off = offWeekday(it, departureDate);
  const days = it.days.map((day, i) => {
    const date = dayDate(departureDate, i + 1);
    const lines = [`*Day ${i + 1}${date ? ` · ${date}` : ""} · ${oneLine(day.title)}*`];
    if (day.plan) lines.push(oneLine(day.plan));
    for (const x of day.items) lines.push(`- ${kindLabel(x.kind)}: ${oneLine(x.text)}${x.note ? ` (${oneLine(x.note)})` : ""}`);
    return lines.join("\n");
  });
  return [...(head.length ? [head.join("\n")] : []), ...(off ? [`Check the days: ${off}`] : []), ...days].join("\n\n");
}

const oneLine = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim();
