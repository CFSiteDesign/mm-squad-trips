// Cron-driven final-details reminder before departure. Runs daily (14:00 UTC).
// For every Confirmed booking on a confirmed departure 6 to 4 days away (and
// not yet reminded), sends either:
//  - balanceReminderEmail (if balance outstanding) with payment link, or
//  - tripCountdownEmail (if balance already paid)
// Both emails include trip-specific final details, a property WhatsApp link and
// the guest's day-by-day (Kyle, 24 Dec 2026).
//
// Fixed 6 Oct 2026: it selected bookings.trip_slug / trip_name, which don't
// exist, so every run errored and no guest ever got this email. Trip comes from
// the departure now. The window starts at 6 days, not 7, because the balance
// is charged at 7 days by charge-trip-balances at the same 14:00 UTC: a day
// later the guest gets the right email (paid, or the pay link if the charge
// failed). A range rather than one exact day, so a missed run still sends.
// POST {"dry_run": true} lists what would go out.
//
// POST {"day_by_day_refs": ["SOL-VIE-001"]} only sends those bookings their day-by-day (dayByDayEmail), once each:
// for guests whose final details went out before that email carried it. Add "dry_run": true to see what would go.
//
// Around the final details, three more (Kyle, 28 Dec 2026; the rules are in _shared/guest-itinerary-emails.ts):
//  - the day-by-day on its own, 14 to 8 days before
//  - the evening before Day 1, the plan again
//  - the same email once more, two days later, when it wasn't opened
// Each on its own try, after the final details, so a problem there can't stop the others.
//
// It also sends the heads-up 3 days before a balance is charged (5 Nov 2026), which
// the Black Friday T&Cs promise. That's on its own query, so a problem there can't
// stop the final-details emails.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import {
  APP_URL,
  balanceHeadsUpEmail,
  balanceReminderEmail,
  dayByDayEmail,
  sendEmail,
  tripCountdownEmail,
  tripTomorrowEmail,
} from "../_shared/email.ts";
import { HEADS_UP_DAYS, headsUpDue } from "../_shared/balance-heads-up.ts";
import {
  againSubject, AGAIN_UNTIL_MS, DAY_BY_DAY, dueAgain, EARLY_FROM_DAYS, EARLY_TO_DAYS, FINAL_DETAILS, JUST_BOOKED_DAYS, SENT_AGAIN_FOR, type SentEmail, TOMORROW,
} from "../_shared/guest-itinerary-emails.ts";
import { loadGuestItinerary } from "../_shared/itinerary.ts";
import { tripCountryFromSlug, tripFinalDetails } from "../_shared/trip-details.ts";

function fmtDate(d: string | null | undefined): string {
  if (!d) return "";
  try {
    return new Date(d).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  } catch {
    return d;
  }
}
function fmtUsd(n: number): string {
  return `$${n.toFixed(2)} USD`;
}

function ymdPlusDays(days: number): string {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

async function sendHeadsUps(sb: SupabaseClient, dry: boolean) {
  const out: Array<Record<string, unknown>> = [];
  const now = Date.now();
  const { data, error } = await sb
    .from("bookings")
    .select("id,stripe_session_id,lead_email,lead_name,group_size,amount_paid,balance_amount,balance_next_attempt_at,booking_ref,created_at,departures!inner(departure_date,trips(slug,days))")
    .eq("spot_number", 1)
    .eq("status", "Confirmed")
    .eq("balance_status", "scheduled")
    .is("balance_heads_up_sent_at", null)
    .lte("balance_next_attempt_at", new Date(now + HEADS_UP_DAYS * 86_400_000).toISOString());
  if (error) {
    console.error("heads-up query failed:", error.message);
    return [{ error: error.message }];
  }
  for (const row of data ?? []) {
    if (!row.lead_email || !headsUpDue(row, now)) continue;
    const dep = row.departures as unknown as { departure_date?: string; trips?: { slug?: string; days?: number } | null } | null;
    const country = (dep?.trips?.slug ?? "").split("-")[0].replace(/^./, (c) => c.toUpperCase());
    const tripName = dep?.trips?.days && country ? `${dep.trips.days}-day ${country}` : country || "your trip";
    const amount = fmtUsd(Number(row.balance_amount) * Number(row.group_size));
    if (dry) {
      out.push({ to: row.lead_email, trip: tripName, amount, result: "would send" });
      continue;
    }
    try {
      const bookingRef = (row.booking_ref as string) || (row.stripe_session_id as string);
      const { subject, html } = balanceHeadsUpEmail({
        firstName: ((row.lead_name as string | null) ?? "").split(" ")[0] || "traveler",
        tripName,
        departureDate: fmtDate(dep?.departure_date),
        chargeDate: fmtDate(row.balance_next_attempt_at as string),
        amount,
        bookingRef,
        payBalanceUrl: `${APP_URL}/pay-balance?ref=${encodeURIComponent(bookingRef)}&email=${encodeURIComponent(row.lead_email as string)}`,
        nothingPaidYet: Number(row.amount_paid ?? 0) === 0,
      });
      await sendEmail({ to: row.lead_email as string, subject, html, templateName: "balance_heads_up" });
      await sb.from("bookings").update({ balance_heads_up_sent_at: new Date().toISOString() }).eq("id", row.id);
      out.push({ session: row.stripe_session_id, kind: "heads_up" });
    } catch (e) {
      // No stamp, so tomorrow's run tries again.
      console.warn("heads-up email failed", e);
    }
  }
  return out;
}

/** One Confirmed booking on a confirmed departure, with what every guest email here needs. */
const GUEST_COLS =
  "id,stripe_session_id,lead_email,lead_name,group_size,balance_amount,balance_status,booking_ref,created_at,reminder_7d_sent_at,departure_id,departures!inner(departure_date,status,trips(slug,days))";
type GuestRow = {
  stripe_session_id: string; lead_email: string | null; lead_name: string | null; group_size: unknown; balance_amount: unknown; balance_status: string | null;
  booking_ref: string | null; created_at: string | null;
  departures: { departure_date?: string; trips?: { slug?: string; days?: number } | null } | null;
};
type Out = Record<string, unknown>;

const guestBookings = (sb: SupabaseClient) =>
  sb.from("bookings").select(GUEST_COLS).eq("spot_number", 1).eq("status", "Confirmed").eq("departures.status", "confirmed");

function guestFacts(row: GuestRow) {
  const dep = row.departures;
  const depDate = dep?.departure_date ?? "";
  const slug = dep?.trips?.slug ?? "";
  // Same guest-facing name as the crew heads-up: "14-day Vietnam".
  const countryName = slug.split("-")[0].replace(/^./, (c) => c.toUpperCase());
  const today = new Date().toISOString().slice(0, 10);
  const ref = row.booking_ref || row.stripe_session_id;
  const booked = new Date(row.created_at ?? "");
  return {
    ref, slug, depDate,
    email: row.lead_email ?? "",
    firstName: (row.lead_name ?? "").split(" ")[0] || "traveler",
    country: tripCountryFromSlug(slug),
    tripName: dep?.trips?.days && countryName ? `${dep.trips.days}-day ${countryName}` : countryName || "your trip",
    daysToGo: Math.round((Date.parse(depDate + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 86_400_000),
    bookedAt: isNaN(booked.getTime()) ? new Date() : booked,
    paid: row.balance_status === "charged" || row.balance_status === "not_required",
    owed: fmtUsd(Number(row.balance_amount ?? 0) * Number(row.group_size ?? 1)),
    payUrl: `${APP_URL}/pay-balance?ref=${encodeURIComponent(ref)}&email=${encodeURIComponent(row.lead_email ?? "")}`,
  };
}
type Facts = ReturnType<typeof guestFacts>;
const daysFor = (sb: SupabaseClient, f: Facts) => loadGuestItinerary(sb, f.slug, f.depDate, f.bookedAt);

/** The final details: the countdown when it's all paid, the pay link when it isn't. */
async function buildFinalDetails(sb: SupabaseClient, f: Facts) {
  const details = tripFinalDetails(f.slug, f.depDate);
  const itineraryHtml = await daysFor(sb, f);
  const same = {
    firstName: f.firstName, tripCountry: f.country, tripName: f.tripName, departureDate: fmtDate(f.depDate), daysToGo: f.daysToGo, bookingRef: f.ref,
    finalDetailsHtml: details.finalDetailsHtml, whatsappUrl: details.whatsappUrl, itineraryHtml,
  };
  return f.paid
    ? { ...tripCountdownEmail(same), kind: "countdown", templateName: "trip_countdown_7d", hasDays: itineraryHtml !== "" }
    : { ...balanceReminderEmail({ ...same, balanceAmount: f.owed, payBalanceUrl: f.payUrl }), kind: "reminder", templateName: "balance_reminder_7d", hasDays: itineraryHtml !== "" };
}

const buildDayByDay = (f: Facts, itineraryHtml: string) =>
  dayByDayEmail({ firstName: f.firstName, tripCountry: f.country, tripName: f.tripName, departureDate: fmtDate(f.depDate), bookingRef: f.ref, itineraryHtml });

/** Booking refs that already have this email in the log. */
async function alreadySent(sb: SupabaseClient, template: string, refs: string[]): Promise<Set<string>> {
  if (!refs.length) return new Set();
  const { data, error } = await sb.from("email_send_log").select("metadata").eq("template_name", template).eq("status", "sent").in("metadata->>booking_ref", refs);
  if (error) throw new Error(error.message);
  return new Set((data ?? []).map((l) => (l.metadata as { booking_ref?: string } | null)?.booking_ref ?? ""));
}

/** One booking's day-by-day on its own. A booking that already has one in the email log is skipped, so a repeat call is safe. */
async function sendDayByDays(sb: SupabaseClient, refs: string[], dry: boolean): Promise<Out[]> {
  const { data: rows, error } = await guestBookings(sb).in("booking_ref", refs);
  if (error) throw new Error(error.message);
  const had = await alreadySent(sb, DAY_BY_DAY, refs);
  const out: Out[] = [];
  for (const ref of refs) {
    const row = ((rows ?? []) as unknown as GuestRow[]).find((r) => r.booking_ref === ref);
    if (!row) { out.push({ ref, trip: "", departure: "", result: "skipped: no confirmed booking" }); continue; }
    const f = guestFacts(row);
    const say = (result: string) => out.push({ ref, trip: f.slug, departure: f.depDate, result });
    if (!f.email) { say("skipped: no email address"); continue; }
    if (f.daysToGo < 0) { say("skipped: trip has started"); continue; }
    if (had.has(ref)) { say("skipped: already sent"); continue; }
    const itineraryHtml = await daysFor(sb, f);
    if (!itineraryHtml) { say("skipped: no day-by-day for this departure"); continue; }
    if (dry) { say("would send"); continue; }
    const { subject, html } = buildDayByDay(f, itineraryHtml);
    const sent = await sendEmail({ to: f.email, subject, html, templateName: DAY_BY_DAY, metadata: { booking_ref: ref }, trackOpens: true });
    had.add(ref);
    if (sent) {
      const { error: stampErr } = await sb.from("bookings").update({ day_by_day_sent_at: new Date().toISOString() }).eq("stripe_session_id", row.stripe_session_id);
      if (stampErr) console.warn(`day-by-day stamp failed for ${ref}:`, stampErr.message);
    }
    say(sent ? "sent" : "failed: see the email log");
  }
  return out;
}

/** 14 to 8 days before: the day-by-day on its own. */
async function sendEarly(sb: SupabaseClient, dry: boolean): Promise<Out[]> {
  const { data, error } = await guestBookings(sb)
    .is("day_by_day_sent_at", null)
    .gte("departures.departure_date", ymdPlusDays(EARLY_TO_DAYS))
    .lte("departures.departure_date", ymdPlusDays(EARLY_FROM_DAYS))
    .lte("created_at", new Date(Date.now() - JUST_BOOKED_DAYS * 86_400_000).toISOString());
  if (error) throw new Error(error.message);
  const refs = [...new Set(((data ?? []) as unknown as GuestRow[]).map((r) => r.booking_ref).filter((r): r is string => !!r))];
  return refs.length ? await sendDayByDays(sb, refs, dry) : [];
}

/** The evening before Day 1. */
async function sendTomorrows(sb: SupabaseClient, dry: boolean): Promise<Out[]> {
  const { data, error } = await guestBookings(sb).eq("departures.departure_date", ymdPlusDays(1));
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as GuestRow[];
  const had = await alreadySent(sb, TOMORROW, rows.map((r) => guestFacts(r).ref));
  const out: Out[] = [];
  for (const row of rows) {
    const f = guestFacts(row);
    if (!f.email || had.has(f.ref)) continue;
    const itineraryHtml = await daysFor(sb, f);
    if (!itineraryHtml) { out.push({ ref: f.ref, departure: f.depDate, result: "skipped: no day-by-day for this departure" }); continue; }
    if (dry) { out.push({ ref: f.ref, departure: f.depDate, owes: !f.paid, result: "would send" }); continue; }
    const { subject, html } = tripTomorrowEmail({
      firstName: f.firstName, tripCountry: f.country, tripName: f.tripName, departureDate: fmtDate(f.depDate), bookingRef: f.ref, itineraryHtml,
      owed: f.paid ? null : { amount: f.owed, payUrl: f.payUrl },
    });
    const sent = await sendEmail({ to: f.email, subject, html, templateName: TOMORROW, metadata: { booking_ref: f.ref }, trackOpens: true });
    out.push({ ref: f.ref, departure: f.depDate, result: sent ? "sent" : "failed: see the email log" });
  }
  return out;
}

/** Not opened after two days: the same email once more, written again so the days to go and the balance are today's. */
async function sendAgain(sb: SupabaseClient, dry: boolean): Promise<Out[]> {
  // Far enough back to see a copy that already went again, and anything newer the booking got since.
  const { data: log, error } = await sb.from("email_send_log").select("id,template_name,created_at,open_token,opened_at,metadata")
    .in("template_name", [...SENT_AGAIN_FOR, TOMORROW]).eq("status", "sent").gte("created_at", new Date(Date.now() - 2 * AGAIN_UNTIL_MS).toISOString());
  if (error) throw new Error(error.message);
  const due = dueAgain((log ?? []) as unknown as SentEmail[]);
  if (!due.length) return [];
  const { data, error: rowErr } = await guestBookings(sb).in("booking_ref", due.map((e) => e.metadata!.booking_ref!));
  if (rowErr) throw new Error(rowErr.message);
  const out: Out[] = [];
  for (const e of due) {
    const ref = e.metadata!.booking_ref!;
    const row = ((data ?? []) as unknown as GuestRow[]).find((r) => r.booking_ref === ref);
    const f = row ? guestFacts(row) : null;
    // Cancelled, or so close that the evening-before email has it covered.
    if (!f?.email || f.daysToGo < 2) continue;
    const final = FINAL_DETAILS.includes(e.template_name);
    const itineraryHtml = final ? "" : await daysFor(sb, f);
    if (!final && !itineraryHtml) continue;
    const mail = final ? await buildFinalDetails(sb, f) : { ...buildDayByDay(f, itineraryHtml), templateName: DAY_BY_DAY };
    if (dry) { out.push({ ref, email: mail.templateName, first_sent: e.created_at, result: "would send again" }); continue; }
    const sent = await sendEmail({
      to: f.email, subject: againSubject(mail.subject), html: mail.html, templateName: mail.templateName, metadata: { booking_ref: ref, resend_of: e.id }, trackOpens: true,
    });
    out.push({ ref, email: mail.templateName, result: sent ? "sent again" : "failed: see the email log" });
  }
  return out;
}

async function onItsOwn(name: string, job: () => Promise<Out[]>): Promise<Out[]> {
  try {
    return await job();
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    console.error(`${name} failed:`, error);
    return [{ error }];
  }
}

const normalizeCronSecret = (value: string | null) => {
  const trimmed = value?.trim() ?? "";
  return /^[0-9a-fA-F]{64}$/.test(trimmed) ? trimmed.toLowerCase() : trimmed;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const sbUrl = Deno.env.get("SUPABASE_URL");
  const sbKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!sbUrl || !sbKey) {
    return new Response("not configured", { status: 503, headers: corsHeaders });
  }
  const sb = createClient(sbUrl, sbKey);

  const providedCronSecret = normalizeCronSecret(req.headers.get("x-cron-secret"));
  const { data: vaultCronSecret, error: vaultErr } = await sb.rpc("get_cron_secret");
  if (vaultErr) {
    return new Response("cron secret unavailable", { status: 503, headers: corsHeaders });
  }
  const cronSecret = normalizeCronSecret(
    typeof vaultCronSecret === "string" ? vaultCronSecret : null,
  );
  if (!cronSecret || providedCronSecret !== cronSecret) {
    return new Response("forbidden", { status: 403, headers: corsHeaders });
  }

  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { /* cron sends {} */ }
  const dry = body.dry_run === true;
  // Its own job: nothing else runs on this call. A malformed list is refused, not treated as the daily run.
  if (body.day_by_day_refs !== undefined) {
    const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const refs = Array.isArray(body.day_by_day_refs) ? [...new Set(body.day_by_day_refs.map((r) => String(r).trim()).filter(Boolean))] : [];
    if (!refs.length || refs.length > 50) return json({ error: "day_by_day_refs needs 1 to 50 booking refs" }, 400);
    try {
      return json({ ok: true, dry, dayByDays: await sendDayByDays(sb, refs, dry) });
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : String(e) }, 500);
    }
  }
  const headsUps = await sendHeadsUps(sb, dry);

  const { data: rows, error } = await guestBookings(sb)
    .is("reminder_7d_sent_at", null)
    .gte("departures.departure_date", ymdPlusDays(4))
    .lte("departures.departure_date", ymdPlusDays(6));

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const results: Out[] = [];

  for (const row of (rows ?? []) as unknown as GuestRow[]) {
    if (!row.lead_email) continue;
    const f = guestFacts(row);
    const mail = await buildFinalDetails(sb, f);
    if (dry) {
      results.push({ session: row.stripe_session_id, to: row.lead_email, trip: f.tripName, departure: f.depDate, kind: mail.kind, day_by_day: mail.hasDays, result: "would send" });
      continue;
    }
    const sent = await sendEmail({ to: row.lead_email, subject: mail.subject, html: mail.html, templateName: mail.templateName, metadata: { booking_ref: f.ref }, trackOpens: true });
    // Only stamped when it went, so a failed one is tried again tomorrow while it's still 4 days out.
    if (sent) {
      await sb
        .from("bookings")
        .update({ reminder_7d_sent_at: new Date().toISOString() })
        .eq("stripe_session_id", row.stripe_session_id);
    }
    results.push({ session: row.stripe_session_id, kind: mail.kind, ...(sent ? {} : { result: "failed: see the email log" }) });
  }

  const early = await onItsOwn("early day-by-day", () => sendEarly(sb, dry));
  const tomorrows = await onItsOwn("tomorrow email", () => sendTomorrows(sb, dry));
  const again = await onItsOwn("not opened, again", () => sendAgain(sb, dry));

  return new Response(
    JSON.stringify({ ok: true, dry, processed: results.length, results, headsUps, early, tomorrows, again }),
    { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
});
