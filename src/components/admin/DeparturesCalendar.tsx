/* Departures as a calendar (admin updates brief, 19 Dec 2026): replaces the long list. Each day shows its
   departures as chips; clicking one gives edit, change price (this date only) and delete. */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { adminApi } from "@/lib/admin";
import { getLocalPrice } from "@/data/pricingCalendar";
import { Button } from "@/components/ui/button";

type Row = Record<string, unknown>;

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
// Literal class names so Tailwind keeps them. Trips get a colour by code order, so it never changes between visits.
const TRIP_COLOURS = [
  "bg-mm-lime text-mm-black",
  "bg-mm-cyan text-mm-black",
  "bg-mm-yellow text-mm-black",
  "bg-mm-orange text-mm-black",
  "bg-mm-pink text-mm-bone",
  "bg-mm-purple text-mm-bone",
  "bg-mm-green text-mm-black",
  "bg-mm-blue text-mm-bone",
];

const pad = (n: number) => String(n).padStart(2, "0");
/** YYYY-MM-DD in local time. */
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Every day shown for a month, Monday first, padded to whole weeks with the days either side. */
export function monthGrid(year: number, month: number): string[] {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7; // Monday = 0
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = Math.ceil((lead + daysInMonth) / 7) * 7;
  return Array.from({ length: cells }, (_, i) => isoDay(new Date(year, month, 1 - lead + i)));
}

/** Guests booked on each departure: every row that isn't cancelled is one spot (group members have their own rows). */
export function guestsByDeparture(bookings: Row[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const b of bookings) {
    if (String(b.status ?? "") === "Cancelled") continue;
    const dep = b.departure_id ? String(b.departure_id) : "";
    if (dep) out[dep] = (out[dep] ?? 0) + 1;
  }
  return out;
}

/** Open for bookings and on the public page. Anything else shows dashed and faded. */
export function departureIsOpen(d: Row): boolean {
  return d.bookable === true && d.status !== "cancelled" && (d.visibility ?? "public") === "public";
}

export function departureState(d: Row): string {
  if (d.status === "cancelled") return "Cancelled";
  const parts: string[] = [];
  if (d.bookable !== true) parts.push("Not bookable");
  if ((d.visibility ?? "public") !== "public") parts.push("Private");
  return parts.length ? parts.join(", ") : "Open";
}

const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
const usd = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const errText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

export function DeparturesCalendar({ refreshKey, toolbar }: { refreshKey?: number; toolbar?: ReactNode }) {
  const now = new Date();
  const [cursor, setCursor] = useState({ year: now.getFullYear(), month: now.getMonth() });
  const [departures, setDepartures] = useState<Row[]>([]);
  const [trips, setTrips] = useState<Row[]>([]);
  const [bookings, setBookings] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [tripFilter, setTripFilter] = useState("all");
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [d, t, b] = await Promise.all([
        adminApi.list<Row>("departures", { orderBy: "departure_date", ascending: true, limit: 2000 }),
        adminApi.list<Row>("trips", { limit: 1000 }),
        adminApi.list<Row>("bookings", { limit: 2000 }),
      ]);
      setDepartures(d);
      setTrips(t);
      setBookings(b);
    } catch (e) {
      toast.error(errText(e, "Couldn't load departures"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load, refreshKey]);

  const sortedTrips = useMemo(() => [...trips].sort((a, b) => String(a.code ?? "").localeCompare(String(b.code ?? ""))), [trips]);
  const tripById = useMemo(() => Object.fromEntries(trips.map((t) => [String(t.id), t])), [trips]);
  const colourByTrip = useMemo(
    () => Object.fromEntries(sortedTrips.map((t, i) => [String(t.id), TRIP_COLOURS[i % TRIP_COLOURS.length]])),
    [sortedTrips],
  );
  const guests = useMemo(() => guestsByDeparture(bookings), [bookings]);

  const byDay = useMemo(() => {
    const out: Record<string, Row[]> = {};
    for (const d of departures) {
      if (tripFilter !== "all" && String(d.trip_id) !== tripFilter) continue;
      const day = String(d.departure_date ?? "").slice(0, 10);
      if (!day) continue;
      (out[day] ??= []).push(d);
    }
    for (const list of Object.values(out)) {
      list.sort((a, b) => String(tripById[String(a.trip_id)]?.code ?? "").localeCompare(String(tripById[String(b.trip_id)]?.code ?? "")));
    }
    return out;
  }, [departures, tripFilter, tripById]);

  const grid = monthGrid(cursor.year, cursor.month);
  const monthKey = `${cursor.year}-${pad(cursor.month + 1)}`;
  const today = isoDay(now);
  const monthLabel = new Date(cursor.year, cursor.month, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const inMonth = grid.filter((d) => d.startsWith(monthKey)).reduce((n, d) => n + (byDay[d]?.length ?? 0), 0);
  const open = openId ? departures.find((d) => String(d.id) === openId) ?? null : null;

  const step = (delta: number) =>
    setCursor((c) => {
      const d = new Date(c.year, c.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });

  return (
    <div className="border-[2px] border-mm-black bg-mm-bone p-3 md:p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button variant="outline" onClick={() => step(-1)} aria-label="Previous month" className="h-9 w-9 rounded-none border-[2px] border-mm-black p-0">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="outline" onClick={() => step(1)} aria-label="Next month" className="h-9 w-9 rounded-none border-[2px] border-mm-black p-0">
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            onClick={() => setCursor({ year: now.getFullYear(), month: now.getMonth() })}
            className="h-9 rounded-none border-[2px] border-mm-black font-sticker text-[10px] tracking-[0.1em]"
          >
            TODAY
          </Button>
        </div>
        <h3 className="font-display text-xl md:text-2xl" aria-live="polite">{monthLabel.toUpperCase()}</h3>
        <span className="text-xs text-mm-black/60">{inMonth} departure{inMonth === 1 ? "" : "s"}</span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2">
            <span className="font-sticker text-[10px] tracking-[0.1em]">TRIP</span>
            <select
              value={tripFilter}
              onChange={(e) => setTripFilter(e.target.value)}
              className="h-9 rounded-none border-[2px] border-mm-black bg-mm-paper px-2 text-sm"
              aria-label="Filter by trip"
            >
              <option value="all">All trips</option>
              {sortedTrips.map((t) => (
                <option key={String(t.id)} value={String(t.id)}>{String(t.name ?? t.code)}</option>
              ))}
            </select>
          </label>
          {toolbar}
        </div>
      </div>

      <div className="mb-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-mm-black/70">
        {sortedTrips.map((t) => (
          <span key={String(t.id)} className="inline-flex items-center gap-1">
            <span className={`inline-block h-3 w-3 border border-mm-black ${colourByTrip[String(t.id)]}`} aria-hidden />
            {String(t.code ?? "")}
          </span>
        ))}
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-3 w-3 border border-dashed border-mm-black opacity-50" aria-hidden />
          Not bookable, private or cancelled
        </span>
      </div>

      {loading ? (
        <p className="p-6 text-center text-sm text-mm-black/60">Loading departures…</p>
      ) : (
        <div className="overflow-x-auto">
          <div className="grid min-w-[640px] grid-cols-7 border-l-[2px] border-t-[2px] border-mm-black">
            {WEEKDAYS.map((w) => (
              <div key={w} className="border-b-[2px] border-r-[2px] border-mm-black bg-mm-paper px-2 py-1 font-sticker text-[10px] tracking-[0.1em]">
                {w.toUpperCase()}
              </div>
            ))}
            {grid.map((day) => {
              const list = byDay[day] ?? [];
              const outside = !day.startsWith(monthKey);
              return (
                <div
                  key={day}
                  className={`flex min-h-[96px] flex-col border-b-[2px] border-r-[2px] border-mm-black p-1 ${outside ? "bg-mm-paper/60 text-mm-black/40" : "bg-mm-bone"}`}
                >
                  <div className={`mb-1 self-start px-1 text-xs font-bold ${day === today ? "bg-mm-black text-mm-bone" : ""}`}>
                    {Number(day.slice(8))}
                  </div>
                  <div className="flex max-h-[120px] flex-col gap-1 overflow-y-auto">
                    {list.map((d) => {
                      const trip = tripById[String(d.trip_id)];
                      const code = String(trip?.code ?? "?");
                      const n = guests[String(d.id)] ?? 0;
                      const isOpen = departureIsOpen(d);
                      return (
                        <button
                          key={String(d.id)}
                          onClick={() => setOpenId(String(d.id))}
                          title={`${String(trip?.name ?? code)} · ${longDate(day)} · ${n} guest${n === 1 ? "" : "s"} · ${departureState(d)}`}
                          className={`flex w-full items-center justify-between gap-1 border-[1.5px] px-1.5 py-0.5 text-left font-sticker text-[10px] leading-tight tracking-[0.05em] hover:outline hover:outline-2 hover:outline-mm-black ${colourByTrip[String(d.trip_id)] ?? "bg-mm-paper"} ${isOpen ? "border-mm-black" : "border-dashed border-mm-black opacity-50"} ${d.status === "cancelled" ? "line-through" : ""}`}
                        >
                          <span className="truncate">{code}</span>
                          <span className="shrink-0">{n}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {open && (
        <DepartureDialog
          departure={open}
          trip={tripById[String(open.trip_id)]}
          guests={guests[String(open.id)] ?? 0}
          onClose={() => setOpenId(null)}
          onDone={async () => { setOpenId(null); await load(); }}
        />
      )}
    </div>
  );
}

type Mode = "view" | "edit" | "price" | "delete";

function DepartureDialog({ departure, trip, guests, onClose, onDone }: {
  departure: Row;
  trip: Row | undefined;
  guests: number;
  onClose: () => void;
  onDone: () => void;
}) {
  const id = String(departure.id);
  const date = String(departure.departure_date ?? "").slice(0, 10);
  const tripName = String(trip?.name ?? trip?.code ?? "Trip");
  const ownPrice = departure.price != null && Number(departure.price) > 0 ? Number(departure.price) : null;
  const local = trip?.slug && date ? getLocalPrice(String(trip.slug), date) : null;
  const monthPrice = local?.price ?? (trip?.default_price != null ? Number(trip.default_price) : null);

  const [mode, setMode] = useState<Mode>("view");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    departure_code: String(departure.departure_code ?? ""),
    departure_date: date,
    total_spots: departure.total_spots == null ? "" : String(departure.total_spots),
    bookable: departure.bookable === true,
    visibility: String(departure.visibility ?? "public"),
  });
  const [price, setPrice] = useState(ownPrice != null ? String(ownPrice) : "");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, busy]);

  async function run(work: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await work();
      toast.success(done);
      onDone();
    } catch (e) {
      toast.error(errText(e, "That didn't save"));
    } finally {
      setBusy(false);
    }
  }

  function saveEdit() {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.departure_date)) return toast.error("Pick a date");
    const spots = form.total_spots.trim() === "" ? null : Number(form.total_spots);
    if (spots != null && (!Number.isInteger(spots) || spots < 0)) return toast.error("Total spots must be a whole number");
    const values: Record<string, unknown> = {};
    if (form.departure_code.trim() !== String(departure.departure_code ?? "")) values.departure_code = form.departure_code.trim() || null;
    if (form.departure_date !== date) values.departure_date = form.departure_date;
    if (spots !== (departure.total_spots == null ? null : Number(departure.total_spots))) values.total_spots = spots;
    if (form.bookable !== (departure.bookable === true)) values.bookable = form.bookable;
    if (form.visibility !== String(departure.visibility ?? "public")) values.visibility = form.visibility;
    if (!Object.keys(values).length) return setMode("view");
    run(() => adminApi.update("departures", id, values), "Departure saved");
  }

  function savePrice(useMonth: boolean) {
    if (useMonth) return run(() => adminApi.update("departures", id, { price: null }), "Back on the month price");
    const n = Number(price);
    if (!price.trim() || !Number.isFinite(n) || n <= 0) return toast.error("Enter a price above $0");
    run(() => adminApi.update("departures", id, { price: n }), `Price for ${longDate(date)} set to ${usd(n)}`);
  }

  const label = "font-sticker text-[10px] tracking-[0.1em]";
  const input = "h-9 w-full rounded-none border-[2px] border-mm-black bg-mm-paper px-2 text-sm";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-mm-black/60 p-4" onClick={() => !busy && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="departure-title"
        className="flex max-h-[90vh] w-full max-w-md flex-col border-[3px] border-mm-black bg-mm-paper shadow-mm-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="border-b-[3px] border-mm-black p-5 pb-4">
          <div className="mb-1 flex items-center justify-between gap-3">
            <h2 id="departure-title" className="font-display text-2xl">{tripName.toUpperCase()}</h2>
            <button onClick={onClose} disabled={busy} className="text-mm-black/60 hover:text-mm-black" aria-label="Close">✕</button>
          </div>
          <p className="text-sm font-bold">{date ? longDate(date) : "No date"}</p>
        </div>

        <div className="overflow-y-auto p-5 pt-4">
          <dl className="mb-4 grid grid-cols-[110px_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-mm-black/60">Code</dt><dd className="font-mono">{String(departure.departure_code ?? "None")}</dd>
            <dt className="text-mm-black/60">Guests booked</dt><dd>{guests}</dd>
            <dt className="text-mm-black/60">Status</dt><dd>{departureState(departure)}</dd>
            <dt className="text-mm-black/60">Price</dt>
            <dd>
              {ownPrice != null
                ? <><strong>{usd(ownPrice)}</strong> <span className="text-mm-black/60">(this date only)</span></>
                : <>{monthPrice != null ? usd(monthPrice) : "Month price"} <span className="text-mm-black/60">(month price)</span></>}
            </dd>
          </dl>

          {mode === "view" && (
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setMode("edit")} variant="outline" className={`rounded-none border-[2px] border-mm-black ${label}`}>EDIT</Button>
              <Button onClick={() => setMode("price")} className={`rounded-none border-[2px] border-mm-black bg-mm-lime text-mm-black hover:bg-mm-lime ${label}`}>CHANGE PRICE</Button>
              <Button onClick={() => setMode("delete")} variant="outline" className={`rounded-none border-[2px] border-mm-black text-red-600 ${label}`}>DELETE</Button>
            </div>
          )}

          {mode === "edit" && (
            <div className="space-y-3">
              <label className="block">
                <span className={label}>CODE</span>
                <input value={form.departure_code} onChange={(e) => setForm({ ...form, departure_code: e.target.value })} className={input} />
              </label>
              <label className="block">
                <span className={label}>DATE</span>
                <input type="date" value={form.departure_date} onChange={(e) => setForm({ ...form, departure_date: e.target.value })} className={input} />
              </label>
              <label className="block">
                <span className={label}>TOTAL SPOTS</span>
                <input type="number" min={0} step={1} value={form.total_spots} onChange={(e) => setForm({ ...form, total_spots: e.target.value })} className={input} />
              </label>
              <label className="block">
                <span className={label}>VISIBILITY</span>
                <select value={form.visibility} onChange={(e) => setForm({ ...form, visibility: e.target.value })} className={input}>
                  <option value="public">Public</option>
                  <option value="private">Private</option>
                </select>
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.bookable} onChange={(e) => setForm({ ...form, bookable: e.target.checked })} className="h-4 w-4" />
                Bookable (guests can book this date)
              </label>
              <div className="flex gap-2 pt-1">
                <Button onClick={saveEdit} disabled={busy} className={`rounded-none border-[2px] border-mm-black bg-mm-pink text-mm-bone hover:bg-mm-pink ${label}`}>
                  {busy ? "SAVING…" : "SAVE"}
                </Button>
                <Button onClick={() => setMode("view")} disabled={busy} variant="outline" className={`rounded-none border-[2px] border-mm-black ${label}`}>BACK</Button>
              </div>
            </div>
          )}

          {mode === "price" && (
            <div className="space-y-3">
              <p className="text-sm">This changes the price for this date only. The trip page and checkout use it.</p>
              <label className="block">
                <span className={label}>PRICE PER PERSON (USD)</span>
                <input
                  type="number"
                  min={1}
                  step="any"
                  inputMode="decimal"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder={monthPrice != null ? String(monthPrice) : ""}
                  className={input}
                  autoFocus
                />
              </label>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button onClick={() => savePrice(false)} disabled={busy} className={`rounded-none border-[2px] border-mm-black bg-mm-pink text-mm-bone hover:bg-mm-pink ${label}`}>
                  {busy ? "SAVING…" : "SAVE PRICE"}
                </Button>
                {ownPrice != null && (
                  <Button onClick={() => savePrice(true)} disabled={busy} variant="outline" className={`rounded-none border-[2px] border-mm-black ${label}`}>
                    USE THE MONTH PRICE
                  </Button>
                )}
                <Button onClick={() => setMode("view")} disabled={busy} variant="outline" className={`rounded-none border-[2px] border-mm-black ${label}`}>BACK</Button>
              </div>
            </div>
          )}

          {mode === "delete" && (
            <div className="space-y-3">
              {guests > 0 && (
                <p role="alert" className="border-[2px] border-mm-black bg-mm-orange px-3 py-2 text-sm">
                  <strong>{guests} guest{guests === 1 ? " is" : "s are"} booked on this date.</strong> A departure with bookings can't be deleted. To close it, use Edit and untick Bookable.
                </p>
              )}
              <p className="text-sm font-bold">Delete the {date ? longDate(date) : ""} {tripName} departure? This can't be undone.</p>
              <div className="flex gap-2 pt-1">
                <Button
                  onClick={() => run(() => adminApi.remove("departures", id), "Departure deleted")}
                  disabled={busy}
                  className={`rounded-none border-[2px] border-mm-black bg-red-600 text-mm-bone hover:bg-red-700 ${label}`}
                >
                  {busy ? "DELETING…" : "DELETE"}
                </Button>
                <Button onClick={() => setMode("view")} disabled={busy} variant="outline" className={`rounded-none border-[2px] border-mm-black ${label}`}>BACK</Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
