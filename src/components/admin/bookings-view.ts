// Bookings tab (admin brief, 19 Dec 2026): one line per booking, grouped by how close the departure is
// (On trip, 7 days to go, 30 days to go, 30+ days out), filtered by trip, departure dates and status.
// Pure so it can be tested; Admin.tsx draws it.

export type Row = Record<string, unknown>;
export type TripInfo = { name: string; code: string; slug: string; days: number };
export type Phase = "on" | "7" | "30" | "later" | "done" | "none";
export type StatusFilter = "Confirmed" | "Cancelled" | "all";
export type BookingFilters = { trip: string; from: string; to: string; status: StatusFilter; search: string };

export type Booking = {
  key: string;
  /** The lead booker's row (or the solo guest's). Cancel, journey and the day-by-day all use it. */
  lead: Row;
  /** Every row of the booking, one per spot, lead first. */
  all: Row[];
  trip: TripInfo | null;
  date: string | null;
  phase: Phase;
  guests: number;
  cancelled: boolean;
};

export const PHASES: { id: Phase; label: string; startOpen: boolean }[] = [
  { id: "on", label: "On trip", startOpen: true },
  { id: "7", label: "7 days to go", startOpen: true },
  { id: "30", label: "30 days to go", startOpen: true },
  { id: "later", label: "30+ days out", startOpen: true },
  { id: "none", label: "No departure date", startOpen: true },
  { id: "done", label: "Finished", startOpen: false },
];

const DAY = 86_400_000;
const isoDay = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);

/** Today as YYYY-MM-DD in the viewer's own time zone. */
export function todayISO(now = new Date()): string {
  const y = now.getFullYear(), m = now.getMonth() + 1, d = now.getDate();
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Whole days from `from` to `to` (both YYYY-MM-DD). */
export function dayDiff(from: string, to: string): number {
  return Math.round((isoDay(to) - isoDay(from)) / DAY);
}

export function phaseFor(date: string | null, days: number, today: string): Phase {
  if (!date) return "none";
  const until = dayDiff(today, date);
  if (until > 30) return "later";
  if (until > 7) return "30";
  if (until > 0) return "7";
  // Leaves today or has left: on the trip until its last day.
  return -until < Math.max(1, days) ? "on" : "done";
}

/** "in 5 days", "leaves today", "day 3 of 10", "finished 2 Jan". */
export function whenLabel(date: string | null, days: number, today: string): string {
  if (!date) return "";
  const until = dayDiff(today, date);
  if (until > 1) return `in ${until} days`;
  if (until === 1) return "tomorrow";
  if (until === 0) return "leaves today";
  const n = Math.max(1, days);
  if (-until < n) return `day ${-until + 1} of ${n}`;
  return "finished";
}

/** "Sun 20 Dec 2026". */
export function niceDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const t = isoDay(String(iso));
  if (isNaN(t)) return String(iso);
  return new Date(t).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

const isLeadType = (r: Row) => /lead|solo/i.test(String(r.booking_type ?? ""));

/** Rows of the same booking sit together: the same booking ref, else the same group, else alone. */
export function groupRows(rows: Row[]): { key: string; lead: Row; all: Row[] }[] {
  const byKey = new Map<string, Row[]>();
  for (const r of rows) {
    const key = String(r.booking_ref || r.group_id || r.id);
    const list = byKey.get(key);
    if (list) list.push(r); else byKey.set(key, [r]);
  }
  return [...byKey.entries()].map(([key, all]) => {
    const sorted = [...all].sort((a, b) => {
      const la = isLeadType(a) ? 0 : 1, lb = isLeadType(b) ? 0 : 1;
      if (la !== lb) return la - lb;
      return (Number(a.spot_number ?? 1) || 1) - (Number(b.spot_number ?? 1) || 1);
    });
    return { key, lead: sorted[0], all: sorted };
  });
}

export function buildBookings(rows: Row[], trips: Record<string, TripInfo>, depDates: Record<string, string>, today: string): Booking[] {
  return groupRows(rows).map(({ key, lead, all }) => {
    const trip = trips[String(lead.trip_id ?? "")] ?? null;
    const date = depDates[String(lead.departure_id ?? "")] ?? null;
    return {
      key, lead, all, trip, date,
      phase: phaseFor(date, trip?.days ?? 1, today),
      guests: Math.max(all.length, Number(lead.group_size) || 1),
      cancelled: String(lead.status ?? "") === "Cancelled",
    };
  });
}

export function filterBookings(list: Booking[], f: BookingFilters): Booking[] {
  const s = f.search.trim().toLowerCase();
  return list.filter((b) => {
    if (f.status === "Confirmed" && b.cancelled) return false;
    if (f.status === "Cancelled" && !b.cancelled) return false;
    if (f.trip && String(b.lead.trip_id ?? "") !== f.trip) return false;
    if ((f.from || f.to) && !b.date) return false;
    if (f.from && b.date! < f.from) return false;
    if (f.to && b.date! > f.to) return false;
    if (s && !JSON.stringify(b.all).toLowerCase().includes(s) && !(b.trip?.name ?? "").toLowerCase().includes(s)) return false;
    return true;
  });
}

/** Sections in brief order, soonest departure first; finished trips newest first. Empty sections are left out. */
export function sectionBookings(list: Booking[]): { phase: Phase; label: string; startOpen: boolean; items: Booking[] }[] {
  return PHASES.map((p) => {
    const items = list.filter((b) => b.phase === p.id).sort((a, b) => {
      const da = a.date ?? "", db = b.date ?? "";
      if (da !== db) return p.id === "done" ? db.localeCompare(da) : da.localeCompare(db);
      return String(a.lead.created_at ?? "").localeCompare(String(b.lead.created_at ?? ""));
    });
    return { phase: p.id, label: p.label, startOpen: p.startOpen, items };
  }).filter((s) => s.items.length > 0);
}

/** Money for the whole booking: each spot carries its own price and payments, so they add up. */
export function bookingMoney(b: Booking) {
  let price = 0, original = 0, paid = 0, discount = 0, due = 0;
  for (const r of b.all) {
    const fp = Number(r.final_price ?? 0) || 0;
    const ap = Number(r.amount_paid ?? 0) || 0;
    price += fp;
    original += Number(r.original_price ?? fp) || fp;
    paid += ap;
    discount += Number(r.discount_amount ?? 0) || 0;
    due += Math.max(0, fp - ap);
  }
  return { price, original, paid, discount, due };
}

export const money = (n: number) =>
  `$${n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
