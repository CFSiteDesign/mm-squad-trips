import { useEffect, useState } from "react";
import { toast } from "sonner";
import { adminApi, type CancelQuote, type RefundChoice } from "@/lib/admin";
import { Button } from "@/components/ui/button";

// Cancel a booking, with or without a refund (Charlie, 4 Dec 2026). The amounts come from Stripe and the rule from
// supabase/functions/_shared/refund-policy.ts. The server works the amount out again before anything is sent.

const usd = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const day = (iso: string | null) => iso ? new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "no date";

export function CancelBookingDialog({ row, onClose, onDone }: { row: Record<string, unknown>; onClose: () => void; onDone: () => void }) {
  const [quote, setQuote] = useState<CancelQuote | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [choice, setChoice] = useState<RefundChoice | null>(null);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  // The guest is emailed unless this is unticked (a comp or test booking, say). Reden, Adel and Mark always are (19 Dec 2026).
  const [emailGuest, setEmailGuest] = useState(true);

  const id = String(row.id);
  const ref = String(row.booking_ref ?? "this booking");
  const guest = String(row.lead_name ?? "this guest");
  const guestEmail = String(row.lead_email ?? "").trim();
  const spots = Number(row.group_size ?? 1) || 1;
  const fromTripBuilder = String(row.stripe_session_id ?? "").startsWith("tb:");

  useEffect(() => {
    let live = true;
    adminApi.cancelQuote(id)
      .then((q) => { if (live) { setQuote(q); setChoice(q.quote && !q.blocked ? q.quote.recommended : "none"); } })
      .catch((e) => { if (live) { setLoadError(e instanceof Error ? e.message : "Couldn't work out the refund"); setChoice("none"); } });
    return () => { live = false; };
  }, [id]);

  const q = quote?.blocked ? null : quote?.quote ?? null;
  const amount = q && (choice === "policy" || choice === "full") ? q[choice] : 0;

  async function go() {
    if (!choice) return;
    if (amount > 0 && !confirm(`Send ${usd(amount)} back to ${guest}'s card and cancel ${ref}?\n\nThis can't be undone.`)) return;
    if (amount === 0 && !confirm(`Cancel ${ref} with no refund?\n\nThis can't be undone here.`)) return;
    setSending(true);
    try {
      const res = await adminApi.cancelBooking(id, amount > 0 ? choice : "none", amount, emailGuest && !!guestEmail);
      const told = res.emails
        ? [res.emails.guest ? "the guest" : "", res.emails.ops ? "Reden, Adel and Mark" : ""].filter(Boolean).join(", ")
        : "";
      const mailNote = told ? ` Emailed ${told}.` : " The emails didn't go: tell the guest, Reden, Adel and Mark yourself.";
      if (res.refund && res.refund.status !== "sent") { setFailed(res.refund.error ?? "Stripe didn't accept it"); toast(mailNote.trim()); return; }
      toast.success((res.refund ? `Booking cancelled and ${usd(res.refund.cents)} is on its way back to the card.` : "Booking cancelled. No more payments will be taken.") + mailNote);
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not cancel the booking");
    } finally {
      setSending(false);
    }
  }

  async function retry() {
    setSending(true);
    try {
      const res = await adminApi.retryRefund(id);
      if (res.refund.status === "sent") { toast.success(`${usd(res.refund.cents)} is on its way back to the card.`); onDone(); }
      else setFailed(res.refund.error ?? "Stripe didn't accept it");
    } catch (e) {
      setFailed(e instanceof Error ? e.message : "Could not send the refund");
    } finally {
      setSending(false);
    }
  }

  const options: { key: RefundChoice; title: string; text: string; off?: boolean }[] = q ? [
    { key: "policy", title: `Refund by the policy: ${usd(q.policy)}`, text: q.rule, off: q.policy <= 0 },
    { key: "full", title: `Refund everything: ${usd(q.full)}`, text: "Only when Mad Monkey cancels, or we've promised it. Includes the deposit.", off: q.full <= 0 },
    { key: "none", title: "No refund", text: "Keeps what they've paid." },
  ] : [];

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-mm-black/60 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="cancel-title" className="max-h-[90vh] w-full max-w-lg overflow-y-auto border-[3px] border-mm-black bg-mm-paper p-5 shadow-mm-lg">
        {failed ? (
          <>
            <h2 id="cancel-title" className="font-display text-2xl">REFUND NOT SENT</h2>
            <p className="mt-3 text-sm">{ref} is cancelled and no more payments will be taken, but the refund didn't go through:</p>
            <p className="mt-2 border-[2px] border-mm-black bg-mm-orange p-3 text-sm">{failed}</p>
            <p className="mt-2 text-sm">Try again now, or later from this booking. It can never pay twice.</p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={onDone} disabled={sending} className="rounded-none border-[2px] border-mm-black">CLOSE</Button>
              <Button onClick={retry} disabled={sending} className="rounded-none border-[2px] border-mm-black bg-mm-pink text-mm-bone hover:bg-mm-pink">{sending ? "SENDING…" : "TRY AGAIN"}</Button>
            </div>
          </>
        ) : (
          <>
            <h2 id="cancel-title" className="font-display text-2xl">CANCEL {ref}</h2>
            <p className="mt-2 text-sm"><strong>{guest}</strong> · {spots} spot{spots === 1 ? "" : "s"} · leaves {day(quote?.departureDate ?? null)}{q?.daysToGo != null && q.daysToGo >= 0 ? ` (${q.daysToGo} day${q.daysToGo === 1 ? "" : "s"} away)` : ""}</p>
            {q && <p className="mt-1 text-sm">Paid so far: <strong>{usd(q.paid)}</strong>{q.alreadyRefunded > 0 ? `, of which ${usd(q.alreadyRefunded)} has already gone back` : ""}</p>}
            {!quote && !loadError && <p className="mt-4 text-sm">Checking Stripe…</p>}
            {(loadError || quote?.blocked) && <p className="mt-4 border-[2px] border-mm-black bg-mm-orange p-3 text-sm">{loadError ?? quote?.blocked} You can still cancel without a refund.</p>}
            {q?.recommendedWhy && <p className="mt-4 border-[2px] border-mm-black bg-mm-lime p-3 text-sm">{q.recommendedWhy}</p>}
            {options.length > 0 && (
              <div role="radiogroup" aria-label="Refund" className="mt-4 space-y-2">
                {options.map((o) => (
                  <label key={o.key} className={`flex gap-3 border-[2px] border-mm-black p-3 ${o.off ? "cursor-not-allowed opacity-50" : "cursor-pointer"} ${choice === o.key ? "bg-mm-lime" : "bg-mm-paper"}`}>
                    <input type="radio" name="refund" value={o.key} checked={choice === o.key} disabled={o.off || sending} onChange={() => setChoice(o.key)} className="mt-1" />
                    <span className="text-sm"><strong className="block">{o.title}</strong>{o.text}</span>
                  </label>
                ))}
              </div>
            )}
            <label className={`mt-4 flex gap-3 border-[2px] border-mm-black p-3 text-sm ${guestEmail ? "cursor-pointer bg-mm-paper" : "cursor-not-allowed opacity-60"}`}>
              <input type="checkbox" checked={emailGuest && !!guestEmail} disabled={!guestEmail || sending} onChange={(e) => setEmailGuest(e.target.checked)} className="mt-1" />
              <span><strong className="block">Email the guest</strong>{guestEmail ? `Tells ${guestEmail} the booking is cancelled, and the refund if there is one.` : "There's no email on this booking, so tell them yourself."}</span>
            </label>
            <p className="mt-3 text-xs text-mm-black/70">
              {fromTripBuilder ? "This came from the trip builder, so it closes the whole trip there too. " : ""}
              Any payment still to come is stopped and the spots are freed. Reden, Adel and Mark get an email to cancel it in Cloudbeds and Rezdy. Refunds go to the card they paid with, usually within 5 to 10 working days.
            </p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={onClose} disabled={sending} className="rounded-none border-[2px] border-mm-black">KEEP BOOKING</Button>
              <Button onClick={go} disabled={sending || !choice} className="rounded-none border-[2px] border-mm-black bg-mm-pink text-mm-bone hover:bg-mm-pink">
                {sending ? "WORKING…" : amount > 0 ? `CANCEL + REFUND ${usd(amount)}` : "CANCEL, NO REFUND"}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** On a cancelled booking: what was refunded, or a button to try again if Stripe said no. */
export function RefundLine({ row }: { row: Record<string, unknown> }) {
  const [refund, setRefund] = useState<Awaited<ReturnType<typeof adminApi.refundFor>>>(null);
  const [busy, setBusy] = useState(false);
  const id = String(row.id);
  useEffect(() => { let live = true; adminApi.refundFor(id).then((r) => { if (live) setRefund(r); }).catch(() => {}); return () => { live = false; }; }, [id]);
  if (!refund) return null;

  async function retry() {
    if (!confirm(`Try the ${usd(refund!.amount_cents)} refund again?`)) return;
    setBusy(true);
    try {
      const res = await adminApi.retryRefund(id);
      if (res.refund.status === "sent") toast.success(`${usd(res.refund.cents)} is on its way back to the card.`);
      else toast.error(res.refund.error ?? "Stripe didn't accept it");
      setRefund(await adminApi.refundFor(id));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not send the refund");
    } finally {
      setBusy(false);
    }
  }

  const done = refund.status === "sent" || refund.choice === "none";
  return (
    <div className={`mt-4 flex items-center justify-between gap-3 border-[2px] border-mm-black p-3 text-sm ${done ? "bg-mm-lime" : "bg-mm-orange"}`}>
      <span>
        {refund.choice === "none" ? "Cancelled with no refund."
          : refund.status === "sent" ? `Refunded ${usd(refund.refunded_cents)} to their card.`
          : `Refund of ${usd(refund.amount_cents)} NOT finished${refund.last_error ? `: ${refund.last_error}` : "."}`}
      </span>
      {!done && <Button onClick={retry} disabled={busy} className="rounded-none border-[2px] border-mm-black bg-mm-pink text-mm-bone hover:bg-mm-pink">{busy ? "SENDING…" : "TRY AGAIN"}</Button>}
    </div>
  );
}
