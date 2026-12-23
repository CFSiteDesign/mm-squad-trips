// The two emails sent when admin cancels a booking (19 Dec 2026): the guest, and Reden, Adel + Mark
// to cancel it in Cloudbeds and Rezdy. Built here so it can be tested; admin-api sends them.
import { bookingCancelledEmail, bookingCancelOpsEmail, CANCEL_OPS_EMAILS } from "./email.ts";

export type CancelInfo = {
  bookingRef: string;
  leadName: string;
  leadEmail: string | null;
  spots: number;
  tripName: string;
  departureDate: string | null;
};
export type CancelRefund = { status: "sent" | "failed" | "busy"; cents: number } | null;
export type OutgoingEmail = { to: string[]; subject: string; html: string; templateName: string; metadata: Record<string, unknown> };

export const usd = (cents: number) =>
  `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

/** "Sun 20 Dec 2026" from "2026-12-20"; "" when there's no date. */
export function longDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function cancelEmails(info: CancelInfo, refund: CancelRefund, emailGuest: boolean): OutgoingEmail[] {
  const date = longDate(info.departureDate);
  const refundText = refund && refund.cents > 0 ? usd(refund.cents) : "";
  const meta = { booking_ref: info.bookingRef, refund_cents: refund?.cents ?? 0, refund_status: refund?.status ?? "none" };
  const guestEmail = (info.leadEmail ?? "").trim();
  const guestOk = emailGuest && EMAIL_RE.test(guestEmail);
  const out: OutgoingEmail[] = [];
  if (guestOk) {
    const g = bookingCancelledEmail({
      firstName: (info.leadName || "there").trim().split(/\s+/)[0],
      tripName: info.tripName,
      departureDate: date,
      bookingRef: info.bookingRef,
      refund: refundText,
      refundSent: refund?.status === "sent",
    });
    out.push({ to: [guestEmail], ...g, templateName: "booking_cancelled", metadata: meta });
  }
  const refundLine = !refundText ? "" : refund?.status === "sent" ? `${refundText} refunded` : `${refundText} refund ${refund?.status === "busy" ? "sending" : "failed, retry in admin"}`;
  const o = bookingCancelOpsEmail({
    bookingRef: info.bookingRef,
    guest: info.leadName || "Unknown",
    guestEmail,
    tripName: info.tripName,
    departureDate: date,
    spots: info.spots,
    refund: refundLine,
    guestEmailed: guestOk,
  });
  out.push({ to: [...CANCEL_OPS_EMAILS], ...o, templateName: "booking_cancelled_ops", metadata: meta });
  return out;
}
