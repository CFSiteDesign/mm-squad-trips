// The guest's dated day-by-day, without any database: the team's new-booking email (itinerary.ts), the guest emails
// (guestItineraryBlock, 26 Dec 2026) and the admin booking screen (Reden, 6 Dec 2026) all use it, so a booking reads the
// same everywhere. The admin page imports this file too, so it has no imports of its own.
// The days themselves live in `trip_itineraries`, never in this public repo.

/** `note` is for the team only. `guest` is what the guest reads instead of `text`; false keeps the line out of their email. */
export type ItineraryItem = { kind: string; text: string; note?: string; guest?: string | false };
/** Where to be and when, called out at the top of the day (Kyle, 27 Dec 2026). */
export type MeetPoint = { time: string; place: string; what?: string };
/** `meet_todo` is a meet time nobody has confirmed yet: the team sees it, the guest never does. */
export type ItineraryDay = { title: string; plan?: string; items: ItineraryItem[]; meet?: MeetPoint[]; meet_todo?: string };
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
    for (const m of day.meet ?? []) lines.push(`*Meet ${oneLine(m.time)}* · ${oneLine(m.place)}${m.what ? ` · ${oneLine(m.what)}` : ""}`);
    if (day.meet_todo) lines.push(`*Meet time to confirm:* ${oneLine(day.meet_todo)}`);
    if (day.plan) lines.push(oneLine(day.plan));
    for (const x of day.items) lines.push(`- ${kindLabel(x.kind)}: ${oneLine(x.text)}${x.note ? ` (${oneLine(x.note)})` : ""}`);
    return lines.join("\n");
  });
  return [...(head.length ? [head.join("\n")] : []), ...(off ? [`Check the days: ${off}`] : []), ...days].join("\n\n");
}

const oneLine = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim();

export const esc = (s: unknown) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** The day's meet times as one black row under the day's heading, for the guest's emails and the team's. "" when there are none. */
export function meetRow(day: ItineraryDay): string {
  const lines = (day.meet ?? []).filter((m) => oneLine(m.time) && oneLine(m.place)).map((m) =>
    `<tr><td width="92" style="padding:3px 10px 3px 0;vertical-align:top;font-size:16px;line-height:1.3;font-weight:900;color:#ccff01;white-space:nowrap">${esc(oneLine(m.time))}</td><td style="padding:3px 0;vertical-align:top;font-size:14px;line-height:1.4;color:#ffffff"><strong style="color:#ffffff">${esc(oneLine(m.place))}</strong>${
      m.what ? `<br>${esc(oneLine(m.what))}` : ""}</td></tr>`).join("");
  return lines
    ? `<tr><td bgcolor="#0a0a0a" style="padding:10px 12px;background:#0a0a0a;border:1px solid #0a0a0a;color:#ffffff"><div style="margin:0 0 4px 0;font-size:12px;font-weight:900;text-transform:uppercase;letter-spacing:.12em;color:#ffffff">Meet</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${lines}</table></td></tr>`
    : "";
}

/**
 * What a guest reads for one line of a day, or null to leave it out. The sheets are written for the team, so this only lets
 * through what is safe by default: notes never show, "other" lines and unknown kinds only show with their own `guest` text,
 * and a stay is just the place (no bed type or rate).
 */
export function guestLine(x: ItineraryItem): string | null {
  if (x.guest === false) return null;
  if (typeof x.guest === "string") return oneLine(x.guest) || null;
  if (x.kind === "other" || !KIND[x.kind]) return null;
  const text = oneLine(x.text);
  return (x.kind === "stay" ? text.replace(/\s*\([^()]*\)$/, "").replace(/,\s*(standard|dorm|\d+-bed)\b.*$/i, "") : text) || null;
}

/**
 * The guest's own day-by-day for their emails, as table rows (Kyle, 24 Dec 2026: guests should get their itinerary by email).
 * "" when there are no days yet, or when the departure is on another weekday than the days were built for: better no
 * day-by-day than wrong nights. Everything is escaped here.
 */
export function guestItineraryBlock(it: TripItinerary | null, departureDate: string): string {
  if (!it?.days?.length || !utc(departureDate) || offWeekday(it, departureDate)) return "";
  const rows = it.days.map((day, i) => {
    const lines = day.items.map((x) => {
      const text = guestLine(x);
      return text === null ? "" : `<tr><td width="76" style="padding:2px 8px 2px 0;vertical-align:top;font-size:12px;line-height:1.6;font-weight:700;color:#555">${esc(kindLabel(x.kind))}</td><td style="padding:2px 0;vertical-align:top;font-size:14px;line-height:1.45;color:#0a0a0a">${esc(text)}</td></tr>`;
    }).join("");
    return `<tr><td style="padding:8px 12px;background:#ccff01;border:1px solid #0a0a0a;color:#0a0a0a"><strong>Day ${i + 1} · ${dayDate(departureDate, i + 1)}</strong><br>${esc(day.title)}</td></tr>
${meetRow(day)}<tr><td style="padding:10px 12px;border:1px solid #0a0a0a">${
      day.plan ? `<div style="margin:0 0 ${lines ? 8 : 0}px 0">${esc(day.plan)}</div>` : ""
    }${lines ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${lines}</table>` : ""}</td></tr>`;
  }).join("\n");
  return `<tr><td style="padding:0 24px 16px 24px;font-size:14px;line-height:1.5;color:#0a0a0a">
<h2 style="margin:0 0 10px 0;font-size:20px;font-weight:900;text-transform:uppercase;letter-spacing:-.01em">Your day by day</h2>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:2px solid #0a0a0a;border-collapse:collapse">
${rows}
</table></td></tr>`;
}
