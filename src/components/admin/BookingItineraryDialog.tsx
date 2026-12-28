/* The guest's day-by-day on the booking (Reden, 6 Dec 2026). Reservations post each ALL IN booking in the regional
   property group chats with its day-by-day, so this shows the same dated days as the team's new-booking email and
   copies them as plain text for the chat. Read only. */
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy } from "lucide-react";
import { adminApi, type BookingItinerary } from "@/lib/admin";
import { dayDate, itineraryText, kindLabel, offWeekday } from "../../../supabase/functions/_shared/itinerary-days";

type Row = Record<string, unknown>;

export function BookingItineraryDialog({ booking, names, onClose }: {
  /** The lead booker's row. */
  booking: Row;
  /** Everyone on the booking, e.g. "Tom Becker, Jess Becker". */
  names: string;
  onClose: () => void;
}) {
  const ref = String(booking.booking_ref ?? "");
  const [data, setData] = useState<BookingItinerary | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    adminApi.itinerary(String(booking.id))
      .then((d) => { if (live) setData(d); })
      .catch((e) => { if (live) setFailed(e instanceof Error ? e.message : "Couldn't load the itinerary"); });
    return () => { live = false; };
  }, [booking.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const it = data?.itinerary ?? null;
  const departure = data?.departure_date ?? "";
  const people = Number(booking.group_size ?? 1) || 1;
  const off = it ? offWeekday(it, departure) : null;

  function header(): string[] {
    const start = dayDate(departure, 1);
    return [
      `*${[data?.trip_name, ref].filter(Boolean).join(" · ")}*`,
      names ? `${people === 1 ? "Guest" : "Guests"}: ${names}${people > 1 ? ` (${people})` : ""}` : "",
      start ? `Departs: ${start}` : "",
    ];
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(itineraryText(it, departure, header()));
      toast.success(`Copied ${ref}'s day-by-day. Paste it in the group chat.`);
    } catch {
      toast.error("Couldn't copy. Select the days and copy them by hand.");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-mm-black/60 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="itinerary-title"
        className="flex max-h-[90vh] w-full max-w-2xl flex-col border-[3px] border-mm-black bg-mm-paper shadow-mm-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="border-b-[3px] border-mm-black p-5 pb-4">
          <div className="mb-1 flex items-center justify-between">
            <h2 id="itinerary-title" className="font-display text-2xl">DAY BY DAY</h2>
            <button onClick={onClose} className="text-mm-black/60 hover:text-mm-black" aria-label="Close">✕</button>
          </div>
          <p className="text-sm">
            <span className="font-mono font-bold">{ref}</span>
            {names ? <span className="text-mm-black/70"> · {names}</span> : null}
          </p>
          <p className="mt-0.5 text-xs text-mm-black/60">
            {[data?.trip_name, `${people} traveller${people === 1 ? "" : "s"}`, departure ? `departs ${dayDate(departure, 1)}` : null].filter(Boolean).join(" · ")}
          </p>
          <button
            onClick={copy}
            disabled={!data}
            className="mt-3 inline-flex items-center gap-1.5 border-[2px] border-mm-black bg-mm-lime px-3 py-1.5 font-sticker text-xs tracking-[0.1em] hover:bg-mm-pink hover:text-mm-bone disabled:opacity-50"
          >
            <Copy size={14} /> COPY FOR GROUP CHAT
          </button>
        </div>

        <div className="overflow-y-auto p-5 pt-4">
          {failed ? (
            <p role="alert" className="text-sm font-bold text-red-600">{failed}</p>
          ) : !data ? (
            <p className="text-sm text-mm-black/60">Loading the day-by-day…</p>
          ) : !it?.days?.length ? (
            <p className="text-sm text-mm-black/60">No day-by-day has been added for this trip yet.</p>
          ) : (
            <>
              {off && (
                <p className="mb-3 border-[2px] border-mm-black bg-mm-orange px-3 py-2 text-sm"><strong>Check the days:</strong> {off}</p>
              )}
              {!departure && (
                <p className="mb-3 border-[2px] border-mm-black bg-mm-bone px-3 py-2 text-sm">This booking has no departure date, so the days aren't dated.</p>
              )}
              <ol className="border-[2px] border-mm-black">
                {it.days.map((d, i) => {
                  const date = dayDate(departure, i + 1);
                  return (
                    <li key={i} className="border-t border-mm-black first:border-t-0">
                      <div className="bg-mm-lime px-3 py-1.5 text-sm">
                        <strong>Day {i + 1}</strong>
                        {date ? <> · <strong>{date}</strong></> : null} · {d.title}
                      </div>
                      {d.meet?.length ? (
                        <ul className="bg-mm-black px-3 py-2 text-sm text-white">
                          {d.meet.map((m, j) => (
                            <li key={j}><strong className="text-mm-lime">Meet {m.time}</strong> · <strong>{m.place}</strong>{m.what ? ` · ${m.what}` : ""}</li>
                          ))}
                        </ul>
                      ) : null}
                      {d.meet_todo ? <p className="bg-mm-orange px-3 py-1.5 text-sm"><strong>Meet time to confirm:</strong> {d.meet_todo}</p> : null}
                      <div className="px-3 py-2 text-sm">
                        {d.plan ? <p className="mb-1.5">{d.plan}</p> : null}
                        <dl className="grid grid-cols-[72px_1fr] gap-x-2 gap-y-0.5">
                          {d.items.map((x, j) => (
                            <div key={j} className="contents">
                              <dt className="pt-px text-xs font-bold text-mm-black/60">{kindLabel(x.kind)}</dt>
                              <dd>
                                {x.text}
                                {x.note ? <span className="block text-xs text-mm-black/60">{x.note}</span> : null}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </div>
                    </li>
                  );
                })}
              </ol>
              <p className="mt-2 text-xs text-mm-black/60">From the sheet: {it.source}. Day 1 is the departure date.</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
