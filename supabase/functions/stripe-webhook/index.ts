// Stripe webhook → Postgres bookings.
// - Verifies signature (STRIPE_WEBHOOK_SECRET)
// - Handles checkout.session.completed
// - Idempotent: skips if a booking with the same Stripe Session ID exists
// - Multi-traveler: writes N rows (1 lead + N-1 members) sharing a Group ID
// - Trigger recomputes departures.spots_remaining and discount_codes.used_count
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import {
  APP_URL,
  bookingOpsNotificationEmail,
  OPS_NOTIFY_EMAILS,
  opsCcForTrip,
  sendEmail,
  bookingConfirmedEmail,
  countryForSlug,
  squadMemberJoinedEmail,
  squadMilestoneEmail,
  bookingNotSavedOpsEmail,
} from "../_shared/email.ts";
import { loadBookingItineraries } from "../_shared/itinerary.ts";
import { departureHeadsUp } from "../_shared/departure-notes.ts";
import { BOOKING_NOT_SAVED_TEMPLATE, isDuplicateSave } from "../_shared/booking-save.ts";
import { triggerCommissionPush } from "../_shared/push-commission.ts";
import { enqueueKlaviyo } from "../_shared/klaviyo.ts";
import { handleTripBuilderPaid } from "../_shared/trip-builder.ts";
import { isUniTripKind, relayUniTripPaid } from "../_shared/uni-trip.ts";
import {
  matesByLeader,
  settleForLeaderEmail,
  settleSquadRewards,
  type SquadLeader,
  STUDENT_GOAL,
  TIER_FREE,
  TIER_HALF,
} from "../_shared/squad-reward.ts";
import { allInReminderProperties, enqueueAllInToMmk } from "../_shared/mmk-reminders.ts";

function envClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("Supabase not configured");
  return createClient(url, key);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
  const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  if (!stripeKey || !webhookSecret) return new Response("webhook not configured", { status: 503, headers: corsHeaders });

  const sig = req.headers.get("stripe-signature");
  if (!sig) return new Response("missing signature", { status: 400, headers: corsHeaders });

  const raw = await req.text();
  const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });

  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(raw, sig, webhookSecret);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("Signature verification failed:", msg);
    return new Response(`Bad signature: ${msg}`, { status: 400, headers: corsHeaders });
  }

  try {
    if (event.type === "checkout.session.completed") {
      const session = event.data.object as Stripe.Checkout.Session;
      const kind = (session.metadata as Record<string, string> | null)?.kind;
      if (isUniTripKind(kind)) {
        // UNI Advisors' uni trip (uni-trip-pay): a separate product, never an ALL IN
        // booking. Relayed to UNI Advisors; a failed relay answers 500 so Stripe retries.
        const r = await relayUniTripPaid(envClient(), stripe, session);
        return new Response(JSON.stringify({ received: r.ok, ...(r.error ? { error: r.error } : {}) }), {
          status: r.ok ? 200 : 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (kind === "balance") {
        await markBalancePaid(session);
      } else if (kind === "trip_builder_deposit" || kind === "trip_builder_balance" || kind === "trip_builder_instalment" || kind === "trip_builder_card") {
        // Ewan's trip builder (public/trip-builder): not an ALL IN booking.
        await handleTripBuilderPaid(envClient(), session);
      } else {
        // 27 Nov 2026: a booking that didn't save answers 500, so Stripe retries it (live mode
        // keeps trying for up to 3 days), and the ops team hears about it once. Until now this
        // answered 200 even when the save failed, so a guest's booking vanished with no retry
        // and no alert (Holly, 26 Nov). Once the rows are in, a later hiccup never asks for a
        // retry: the retry would find the booking and stop anyway.
        const progress = { saved: false };
        try {
          await writeBookings(session, progress);
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          if (!progress.saved) {
            console.error("Booking not saved, asking Stripe to retry:", session.id, msg);
            await alertBookingNotSaved(session, msg);
            return new Response(JSON.stringify({ received: false, error: msg }), {
              status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }
          console.error("Booking saved, a follow-up step failed:", session.id, msg);
          await recordWebhookError(event, "after_save", msg);
        }
      }
      // Keep the Creator Revenue Hub in sync (new booking → pending
      // commission; balance paid → confirmed). Fire-and-forget.
      await triggerCommissionPush(envClient());
    } else {
      console.log("Ignoring event type:", event.type);
    }
    return new Response(JSON.stringify({ received: true }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("Webhook handler error:", msg);
    // Still 200 (unchanged), but no longer only a log line: the morning health
    // check reads webhook_errors and names what failed (1 Dec 2026).
    await recordWebhookError(event, "handler", msg);
    return new Response(JSON.stringify({ received: true, error: msg }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

function parseTraveler(v: string): Record<string, string> {
  const [name = "", email = "", age = "", dietary = ""] = v.split("|");
  return { name, email, age, dietary };
}

async function nextSequencedRef(
  sb: ReturnType<typeof envClient>,
  column: "group_id" | "booking_ref",
  prefix: string,
): Promise<string> {
  const { data } = await sb
    .from("bookings")
    .select(column)
    .like(column, `${prefix}%`);
  let max = 0;
  for (const r of data ?? []) {
    const v = (r as Record<string, unknown>)[column] as string | null;
    if (!v) continue;
    const n = parseInt(v.slice(prefix.length), 10);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `${prefix}${String(max + 1).padStart(3, "0")}`;
}


async function writeBookings(session: Stripe.Checkout.Session, progress: { saved: boolean } = { saved: false }) {
  const sb = envClient();
  const m = session.metadata ?? {};
  const sessionId = session.id;

  // Guard: this Stripe account is shared with the hostels business. Only process
  // sessions that came from our trip booking flow (create-checkout-session always
  // sets trip_id or trip_slug in metadata). Everything else — hostel room
  // bookings, bar tabs, etc — must be ignored.
  if (!m.trip_id && !m.trip_slug) {
    console.log("Ignoring non-trip checkout session:", sessionId);
    return;
  }

  // Idempotency
  const { data: existing } = await sb
    .from("bookings")
    .select("id")
    .eq("stripe_session_id", sessionId)
    .limit(1);
  if ((existing ?? []).length > 0) {
    console.log("Booking already exists for", sessionId);
    return;
  }


  // Resolve trip + departure ids (metadata carries Postgres uuids set by create-checkout-session)
  let tripId: string | null = m.trip_id || null;
  if (!tripId && m.trip_slug) {
    const { data: t } = await sb.from("trips").select("id").eq("slug", m.trip_slug).maybeSingle();
    tripId = t?.id ?? null;
  }
  let departureId: string | null = m.departure_id || null;

  // Custom date: the guest picked a date with no departure row. Materialise it
  // now that payment succeeded (abandoned checkouts never create one). Idempotent
  // via the unique-ish trip+date lookup, so a webhook retry reuses the same row.
  if (!departureId && m.custom_date && tripId) {
    const iso = String(m.custom_date);
    const { data: existing } = await sb
      .from("departures")
      .select("id")
      .eq("trip_id", tripId)
      .eq("departure_date", iso)
      .maybeSingle();
    if (existing?.id) {
      departureId = String(existing.id);
    } else {
      const { data: created, error: cErr } = await sb
        .from("departures")
        .insert({
          trip_id: tripId,
          departure_code: m.departure_code || `${m.trip_code ?? "TRIP"}-${iso}`,
          departure_date: iso,
          total_spots: 20,
          spots_remaining: 20,
          bookable: true,
          status: "pending",
          visibility: m.custom_visibility === "public" ? "public" : "private",
          owner_code: m.custom_owner_code || null,
        })
        .select("id")
        .single();
      if (cErr) {
        // Lost a race with a concurrent booking on the same date — re-read.
        const { data: retry } = await sb
          .from("departures")
          .select("id")
          .eq("trip_id", tripId)
          .eq("departure_date", iso)
          .maybeSingle();
        departureId = retry?.id ? String(retry.id) : null;
        if (!departureId) console.error("custom departure create failed", cErr.message);
      } else {
        departureId = String(created.id);
        console.log(`Created custom departure ${iso} for trip ${tripId} (${m.custom_visibility || "private"})`);
      }
    }
  }

  // Discount id: metadata if set, else lookup
  let discountId: string | null = m.discount_code_id || null;
  if (!discountId && m.discount_code) {
    const { data: d } = await sb
      .from("discount_codes")
      .select("id")
      .eq("code", String(m.discount_code).toUpperCase())
      .maybeSingle();
    discountId = d?.id ?? null;
  }

  const groupSize = Math.max(1, Number(m.group_size || "1"));
  const paymentType = m.payment_type === "deposit" ? "Deposit" : "Full";
  // On every row, pay-in-full too: finance find bookings in Stripe by customer (admin shows it, 11 Nov 2026).
  const stripeCustomerId = (typeof session.customer === "string" ? session.customer : session.customer?.id) ?? null;
  const amountPaidTotal = (session.amount_total ?? 0) / 100;
  const subtotal = Number(m.subtotal || "0");
  const discountAmount = Number(m.discount_amount || "0");
  const fullDue = Number(m.full_due || String(subtotal - discountAmount));
  const pricePerSpot = Number(m.price_per_spot || "0");
  const perSpotPaid = amountPaidTotal / groupSize;
  const perSpotFinal = fullDue / groupSize;
  const perSpotDiscount = discountAmount / groupSize;

  const isSolo = groupSize === 1;
  const tripCode = (m.trip_code || "XXX").toUpperCase();
  const groupId = isSolo ? null : await nextSequencedRef(sb, "group_id", `GRP-${tripCode}-`);
  const bookingRef = isSolo
    ? await nextSequencedRef(sb, "booking_ref", `SOL-${tripCode}-`)
    : groupId!;


  const additionalTravelers: Record<string, string>[] = [];
  for (let i = 1; i < groupSize; i++) {
    const raw = (m as Record<string, string>)[`traveler_${i}`];
    additionalTravelers.push(
      raw ? parseTraveler(raw) : { name: "", email: "", age: "", dietary: "" },
    );
  }

  const rows: Record<string, unknown>[] = [];
  // Lead
  rows.push({
    trip_id: tripId,
    departure_id: departureId,
    booking_type: isSolo ? "Solo" : "Group lead",
    group_id: groupId,
    booking_ref: bookingRef,
    group_size: groupSize,
    spot_number: 1,
    friend_names_mentioned: m.friends_mentioned || null,
    lead_name: m.lead_name ?? null,
    lead_email: m.lead_email ?? null,
    lead_phone: m.lead_phone ?? null,
    lead_country: m.lead_country || null,
    lead_age: m.lead_age ? Number(m.lead_age) : null,
    lead_solo: m.lead_solo === "true",
    lead_source: m.lead_source || null,
    staff_recommendation: m.staff_recommendation || null,
    additional_travelers: additionalTravelers.length > 0 ? additionalTravelers : null,
    payment_type: paymentType,
    original_price: pricePerSpot || subtotal / groupSize,
    discount_code_id: discountId,
    discount_amount: Math.round(perSpotDiscount * 100) / 100,
    final_price: Math.round(perSpotFinal * 100) / 100,
    amount_paid: Math.round(perSpotPaid * 100) / 100,
    status: "Confirmed",
    stripe_session_id: sessionId,
    stripe_customer_id: stripeCustomerId,
    utm_source: m.utm_source || null,
    utm_medium: m.utm_medium || null,
    utm_campaign: m.utm_campaign || null,
    utm_content: m.utm_content || null,
    // Adventure Advisors link token, on every row: their commission is per
    // traveller, so each spot has to be findable by the link that sold it.
    advisor_ref: m.advisor_ref || null,
    traveller_mode: m.traveller_mode || null,
    // WhatsApp trip-updates consent, lead only (it's their phone). The time is
    // the consent record; klaviyo-sync passes it on as WhatsApp transactional.
    whatsapp_opt_in: m.whatsapp_opt_in === "true",
    whatsapp_opt_in_at: m.whatsapp_opt_in === "true" ? new Date((session.created ?? Date.now() / 1000) * 1000).toISOString() : null,
  });
  // Members
  for (let i = 1; i < groupSize; i++) {
    rows.push({
      trip_id: tripId,
      departure_id: departureId,
      booking_type: "Group member",
      group_id: groupId,
      booking_ref: bookingRef,
      group_size: groupSize,
      spot_number: i + 1,
      lead_name: m.lead_name ?? null,
      lead_email: m.lead_email ?? null,
      payment_type: paymentType,
      original_price: pricePerSpot || subtotal / groupSize,
      discount_code_id: discountId,
      discount_amount: Math.round(perSpotDiscount * 100) / 100,
      final_price: Math.round(perSpotFinal * 100) / 100,
      amount_paid: Math.round(perSpotPaid * 100) / 100,
      status: "Confirmed",
      stripe_session_id: sessionId,
      stripe_customer_id: stripeCustomerId,
      advisor_ref: m.advisor_ref || null,
      traveller_mode: m.traveller_mode || null,
    });
  }

  // defaultToNull: false (27 Nov 2026). In a multi-row insert, supabase-js sends any column one row
  // has and another lacks as NULL for the row that lacks it, unless told to use the column default.
  // Member rows have no whatsapp_opt_in (NOT NULL, default false), so since 13 Oct every booking of
  // 2+ people failed here and was lost: Allie's group had to be backfilled, Holly's vanished.
  const { data: inserted, error: insErr } = await sb.from("bookings").insert(rows, { defaultToNull: false }).select("id");
  if (insErr && isDuplicateSave(insErr)) {
    // Stripe delivered the same event twice at once and the other delivery saved it first.
    progress.saved = true;
    console.log("Booking already saved by another delivery for", sessionId);
    return;
  }
  if (insErr) throw new Error(`bookings insert: ${insErr.message}`);
  progress.saved = true;
  console.log(`Created ${inserted?.length ?? 0} booking row(s) for ${sessionId} group ${groupId}`);
  // Klaviyo hears about it via the outbox; never blocks the booking.
  await enqueueKlaviyo(sb, sessionId, "booking_placed", {
    amount: amountPaidTotal,
    amount_paid: amountPaidTotal,
    full_due: fullDue,
    balance_due: Math.max(0, fullDue - amountPaidTotal),
    spots: groupSize,
    payment_type: paymentType,
    currency: "USD",
  });
  const leadName = String(m.lead_name ?? "").trim();
  const [firstName, ...restName] = leadName.split(/\s+/);
  const leadId = inserted?.[0]?.id != null ? String(inserted[0].id) : null;
  const departureDate = String(m.departure_date ?? m.custom_date ?? "");
  // Fire-and-forget: MMK must not delay Stripe, emails, or the T-7 card-on-file setup.
  enqueueAllInToMmk({
    bookingRef,
    email: String(m.lead_email ?? ""),
    firstName: firstName || undefined,
    lastName: restName.join(" ") || undefined,
    departureDate,
    tripSlug: String(m.trip_slug ?? ""),
    properties: allInReminderProperties({
      bookingId: leadId,
      bookingRef,
      email: String(m.lead_email ?? ""),
      firstName,
      lastName: restName.join(" ") || null,
      tripSlug: m.trip_slug,
      tripName: m.trip_name,
      tripDays: m.trip_days ? Number(m.trip_days) : null,
      departureDate,
      bookedAt: new Date().toISOString(),
      amountPaid: amountPaidTotal,
      fullDue,
      spots: groupSize,
      stripeSessionId: sessionId,
    }),
  }).catch((e) => console.warn("MMK reminder enqueue failed:", e instanceof Error ? e.message : e));

  // Link group members (best-effort)
  if (!isSolo && (inserted?.length ?? 0) > 1) {
    const ids = (inserted ?? []).map((r) => r.id);
    try {
      for (const r of inserted ?? []) {
        await sb.from("bookings")
          .update({ group_members: ids.filter((id) => id !== r.id) })
          .eq("id", r.id);
      }
    } catch (e) {
      console.warn("group_members link failed:", e instanceof Error ? e.message : e);
    }
  }

  // Card-on-file + balance schedule for deposit bookings
  if (paymentType === "Deposit") {
    // Black Friday $0 deposit: nothing has been taken, so a booking with no schedule would never be
    // paid at all. It always gets one; with no card, charge-trip-balances tells CS on the due date.
    const saveCardOnly = session.mode === "setup";
    const scheduleDue = new Date(String(m.departure_date) + "T00:00:00Z");
    scheduleDue.setUTCDate(scheduleDue.getUTCDate() - 7);
    if (saveCardOnly) {
      const { error: holdErr } = await sb.from("bookings").update({
        balance_amount: Math.round(perSpotFinal * 100) / 100,
        balance_due_date: scheduleDue.toISOString().slice(0, 10),
        balance_status: perSpotFinal > 0 ? "scheduled" : "not_required",
        balance_next_attempt_at: perSpotFinal > 0 ? new Date(scheduleDue.getTime() + 14 * 3_600_000).toISOString() : null,
      }).eq("stripe_session_id", sessionId);
      if (holdErr) console.error("$0 deposit schedule failed:", sessionId, holdErr.message);
    }
    try {
      const stripeKey = Deno.env.get("STRIPE_SECRET_KEY")!;
      const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });
      const full = await stripe.checkout.sessions.retrieve(sessionId, {
        expand: ["payment_intent", "payment_intent.payment_method", "setup_intent"],
      });
      const pi = full.payment_intent as Stripe.PaymentIntent | null;
      const customerId = (typeof full.customer === "string" ? full.customer : full.customer?.id) ?? null;
      const si = full.setup_intent as Stripe.SetupIntent | null;
      const paidWith = pi?.payment_method ?? si?.payment_method ?? null;
      const pmId = (typeof paidWith === "string" ? paidWith : paidWith?.id) ?? null;
      const piId = pi?.id ?? null;

      const depDateIso = m.departure_date as string;
      // Balance due 7 days before departure (UTC)
      const due = new Date(depDateIso + "T00:00:00Z");
      due.setUTCDate(due.getUTCDate() - 7);
      const balanceDueDate = due.toISOString().slice(0, 10);
      const balancePerSpot = Math.max(0, perSpotFinal - perSpotPaid);

      const nowIso = new Date().toISOString();
      const nextAttempt = new Date(due);
      // first attempt at the due date at 14:00 UTC
      nextAttempt.setUTCHours(14, 0, 0, 0);

      const { error: updErr } = await sb
        .from("bookings")
        .update({
          stripe_customer_id: customerId,
          stripe_payment_method_id: pmId,
          stripe_payment_intent_id: piId,
          balance_amount: Math.round(balancePerSpot * 100) / 100,
          balance_due_date: balanceDueDate,
          balance_status: balancePerSpot > 0 && (pmId || saveCardOnly) ? "scheduled" : "not_required",
          balance_next_attempt_at: balancePerSpot > 0 && (pmId || saveCardOnly) ? nextAttempt.toISOString() : null,
        })
        .eq("stripe_session_id", sessionId);
      if (updErr) console.warn("balance schedule update failed:", updErr.message);
      else console.log(`Scheduled balance ${balancePerSpot} per spot for ${sessionId}, due ${balanceDueDate}`);
    } catch (e) {
      console.warn("balance setup failed:", e instanceof Error ? e.message : e);
    }
  }


  // Squad leader credit
  const squadCode = (m.squad_code as string) || (m.discount_code as string);
  if (squadCode) {
    try {
      const { data: leader } = await sb
        .from("squad_leaders")
        .select("id")
        .eq("code", squadCode)
        .maybeSingle();
      if (leader) {
        const { error: sErr } = await sb.from("squad_bookings").insert({
          squad_leader_id: leader.id,
          booker_name: m.lead_name ?? null,
          booker_email: m.lead_email ?? null,
          trip_slug: m.trip_slug ?? null,
          departure_date: m.departure_date ?? null,
          stripe_session_id: sessionId,
        });
        if (sErr && !`${sErr.message}`.toLowerCase().includes("duplicate")) {
          console.warn("squad_bookings insert failed:", sErr.message);
        }

        // Notify the squad leader (member-joined, milestone when one is
        // crossed), then apply any reward the new mates unlocked. Counts mates,
        // not checkouts: every traveller on the booking, never the leader.
        try {
          const { data: full } = await sb
            .from("squad_leaders")
            .select("id, name, email, code, is_student, reward_booking_ref")
            .eq("id", leader.id)
            .maybeSingle();
          const isStudent = Boolean(full?.is_student);
          const all = full ? ((await matesByLeader(sb, [full as SquadLeader])).get(leader.id) ?? []) : [];
          const mates = all.length;
          const added = all.filter((x) => x.stripe_session_id === sessionId).length;
          const before = mates - added;
          const dashboardUrl = isStudent
            ? `${APP_URL}/students/squad-leader/login`
            : `${APP_URL}/squad-leader/login`;
          // added is 0 when the leader booked their own trip with their own code.
          if (full?.email && added > 0) {
            const leaderFirst = (full.name as string | null)?.split(" ")[0] || "captain";
            const goal = isStudent ? STUDENT_GOAL : TIER_FREE;
            const nextRewardObj = isStudent
              ? mates < STUDENT_GOAL
                ? { at: STUDENT_GOAL, text: "2 free squad leader spots" }
                : { at: mates, text: "the next perk" }
              : mates < TIER_HALF
                ? { at: TIER_HALF, text: "50% off your trip" }
                : mates < TIER_FREE
                  ? { at: TIER_FREE, text: "a free trip" }
                  : { at: mates, text: "the next perk" };
            const booker = (m.lead_name as string) || "A new booker";
            const joined = squadMemberJoinedEmail({
              leaderName: leaderFirst,
              memberName: added > 1 ? `${booker} and ${added - 1} more` : booker,
              tripName: (m.trip_name as string) || "their trip",
              bookingsCount: mates,
              toNextMilestone: String(Math.max(0, nextRewardObj.at - mates)),
              nextReward: nextRewardObj.text,
              dashboardUrl,
              progressGoal: goal,
            });
            await sendEmail({ to: full.email as string, subject: joined.subject, html: joined.html, templateName: "squad_member_joined" }).catch(
              (e) => console.warn("squad-member-joined email failed", e),
            );
            const crossed = (n: number) => before < n && mates >= n;
            const milestone = isStudent
              ? (crossed(STUDENT_GOAL) ? "students" : null)
              : crossed(TIER_FREE) ? "free" : crossed(TIER_HALF) ? "half" : null;
            if (milestone) {
              const applies = "Not booked yet? Book with this email address and it applies straight away.";
              const ms = squadMilestoneEmail({
                leaderName: leaderFirst,
                squadCode: (full.code as string) ?? "",
                bookingsCount: mates,
                milestoneHeadline: milestone === "students"
                  ? "2 free spots unlocked"
                  : milestone === "free" ? "Free trip unlocked" : "50% off unlocked",
                rewardText: milestone === "students"
                  ? "2 FREE SQUAD LEADER SPOTS"
                  : milestone === "free" ? "Your trip is on the house" : "Your trip is half price",
                nextStepText: milestone === "students"
                  ? "Email hayley@madmonkeyhostels.com to book in your 2 free squad leader spots."
                  : milestone === "free"
                    ? `We take the rest off your own ALL IN trip automatically, from your balance or back to your card. ${applies}`
                    : `We take it off your own ALL IN trip automatically, from your balance or back to your card. ${applies} ${TIER_FREE - TIER_HALF} more mates and your trip is free.`,
                dashboardUrl,
              });
              await sendEmail({ to: full.email as string, subject: ms.subject, html: ms.html, templateName: "squad_milestone" })
                .catch((e) => console.warn("squad-milestone email failed", e));
            }
          }
          if (!isStudent && added > 0) {
            const r = await settleSquadRewards(sb, leader.id);
            if (r.actions.length) console.log(`squad reward ${full?.code}: ${r.actions.join("; ")}`);
          }
        } catch (e) {
          console.warn("squad notify failed:", e instanceof Error ? e.message : e);
        }
      }
    } catch (e) {
      console.warn("Squad credit failed:", e instanceof Error ? e.message : e);
    }
  }

  // A squad leader booking their own trip: a reward they've already unlocked
  // comes off this booking straight away.
  if (m.lead_email) {
    try {
      for (const r of await settleForLeaderEmail(sb, String(m.lead_email))) {
        if (r.actions.length) console.log(`squad reward (own booking): ${r.actions.join("; ")}`);
      }
    } catch (e) {
      console.warn("squad reward for leader's own booking failed:", e instanceof Error ? e.message : e);
    }
  }

  // Booking confirmation to the lead booker
  try {
    if (m.lead_email) {
      // From the slug: trip names ("ALL IN · Vietnam") don't give a clean country.
      const country = countryForSlug(m.trip_slug as string) || "your trip";
      const firstName = ((m.lead_name as string) || "").split(" ")[0] || "traveler";
      const isSoloLead = m.lead_solo === "true"; // labels the ops email only
      const itinerary = await loadBookingItineraries(sb, m.trip_slug as string, (m.departure_date as string) || "", new Date(session.created * 1000));
      {
        // No minimum (8 Oct 2026): every booking is confirmed now, crews included.
        const balanceTotal = Math.max(0, fullDue - amountPaidTotal);
        const depForDue = new Date(((m.departure_date as string) || "") + "T00:00:00Z");
        depForDue.setUTCDate(depForDue.getUTCDate() - 7);
        const balDue = isNaN(depForDue.getTime()) ? "" : depForDue.toISOString().slice(0, 10);
        const { subject, html } = bookingConfirmedEmail({
          firstName,
          tripCountry: country,
          tripName: (m.trip_name as string) || (m.trip_slug as string) || "",
          departureDate: (m.departure_date as string) || "",
          spots: groupSize,
          balanceAmount: `$${balanceTotal.toFixed(2)} ${(session.currency || "usd").toUpperCase()}`,
          balanceDueDate: balDue,
          payBalanceUrl: `${APP_URL}/pay-balance?ref=${encodeURIComponent(bookingRef)}&email=${encodeURIComponent(m.lead_email as string)}`,
          bookingRef,
          bookingUrl: `${APP_URL}/booking-success?session_id=${encodeURIComponent(sessionId)}`,
          hasBalance: balanceTotal > 0,
          nothingChargedToday: session.mode === "setup",
          creatorCode: m.creator_code || null,
          headsUp: departureHeadsUp(m.trip_slug as string, m.departure_date as string),
          itineraryHtml: itinerary.guest,
        });
        sendEmail({ to: m.lead_email as string, subject, html, templateName: "booking_confirmed" }).catch((e) => console.warn("solo-confirmation email failed", e));
        // Kept as the "told they are confirmed" stamp.
        await sb.from("bookings").update({ trip_confirmed_notified_at: new Date().toISOString() }).eq("stripe_session_id", sessionId);
      }

      // Ops team notification — single email to the internal crew
      try {
        const ops = bookingOpsNotificationEmail({
          leadName: (m.lead_name as string) || "Unknown",
          leadEmail: (m.lead_email as string) || "",
          leadPhone: (m.lead_phone as string) || undefined,
          tripName: (m.trip_name as string) || (m.trip_slug as string) || "",
          departureDate: (m.departure_date as string) || "",
          spots: groupSize,
          amount: `${amountPaidTotal.toFixed(2)} ${(session.currency || "usd").toUpperCase()}${m.sale === "black_friday" ? ` (Black Friday, ${m.sale_off} off${session.mode === "setup" ? `, card saved, ${fullDue.toFixed(2)} due 7 days before` : ""})` : ""}`,
          bookingRef,
          squadCode: (m.squad_code as string) || undefined,
          staffRecommendation: (m.staff_recommendation as string) || undefined,
          discountCode: (m.discount_code as string) || undefined,
          bookingType: isSoloLead || groupSize === 1 ? "solo" : "group",
          travellerMode: m.traveller_mode === "independent" || m.traveller_mode === "crew" ? m.traveller_mode : undefined,
          itineraryHtml: itinerary.team,
        });
        const cc = opsCcForTrip(m.trip_name as string | null, m.trip_slug as string | null);
        sendEmail({ to: OPS_NOTIFY_EMAILS, cc: cc.length ? cc : undefined, subject: ops.subject, html: ops.html, templateName: "booking_ops_notification" }).catch((e) =>
          console.warn("booking ops email failed", e),
        );
      } catch (e) {
        console.warn("ops notify build failed:", e instanceof Error ? e.message : e);
      }
    }
  } catch (e) {
    console.warn("booking confirmation email build failed:", e instanceof Error ? e.message : e);
  }
}

/** Tells the ops team once per Stripe session that a finished checkout didn't become a booking. Never throws. */
/** Best effort: a failed step leaves a row for the morning health check. Never throws. */
async function recordWebhookError(event: Stripe.Event, stage: "handler" | "after_save", message: string) {
  try {
    const obj = event.data?.object as { id?: string; object?: string; metadata?: Record<string, string> | null } | undefined;
    await envClient().from("webhook_errors").insert({
      event_id: event.id,
      event_type: event.type,
      kind: obj?.metadata?.kind ?? null,
      session_id: obj?.object === "checkout.session" ? obj.id ?? null : null,
      stage,
      message: message.slice(0, 1000),
    });
  } catch (e) {
    console.warn("webhook_errors insert failed:", e instanceof Error ? e.message : e);
  }
}

async function alertBookingNotSaved(session: Stripe.Checkout.Session, reason: string) {
  try {
    const sb = envClient();
    const { count } = await sb
      .from("email_send_log")
      .select("id", { count: "exact", head: true })
      .eq("template_name", BOOKING_NOT_SAVED_TEMPLATE)
      .contains("metadata", { session_id: session.id });
    if (count) return;
    const m = (session.metadata ?? {}) as Record<string, string>;
    const { subject, html } = bookingNotSavedOpsEmail({
      guestName: m.lead_name || "Unknown guest",
      guestEmail: m.lead_email || "",
      tripName: m.trip_name || m.trip_slug || "Unknown trip",
      departureDate: m.departure_date || m.custom_date || "",
      spots: Number(m.group_size || "1"),
      paidToday: (session.amount_total ?? 0) / 100,
      cardSavedOnly: session.mode === "setup",
      sessionId: session.id,
      reason,
    });
    await sendEmail({
      to: OPS_NOTIFY_EMAILS,
      replyTo: m.lead_email || undefined,
      subject,
      html,
      templateName: BOOKING_NOT_SAVED_TEMPLATE,
      metadata: { session_id: session.id },
    });
  } catch (e) {
    console.warn("booking-not-saved alert failed:", e instanceof Error ? e.message : e);
  }
}

// Handles checkout.session.completed for the balance-payment-link flow:
// guests pay their outstanding balance manually via the link from the
// "Trip Confirmed" or 7-day reminder emails.
async function markBalancePaid(session: Stripe.Checkout.Session) {
  const sb = envClient();
  const m = (session.metadata as Record<string, string> | null) ?? {};
  const originalSessionId = m.original_session_id;
  const bookingRef = m.booking_ref;
  if (!originalSessionId && !bookingRef) {
    console.warn("balance webhook missing identifiers", session.id);
    return;
  }

  const baseSelect = sb
    .from("bookings")
    .select("id,stripe_session_id,amount_paid,balance_amount,balance_status");
  const { data: rows } = originalSessionId
    ? await baseSelect.eq("stripe_session_id", originalSessionId)
    : await baseSelect.eq("booking_ref", bookingRef);
  if (!rows?.length) {
    console.warn("balance webhook: no bookings matched", { originalSessionId, bookingRef });
    return;
  }

  const updates = {
    balance_status: "charged",
    balance_charged_at: new Date().toISOString(),
    balance_last_error: null,
    balance_next_attempt_at: null,
    stripe_balance_payment_intent_id: session.payment_intent as string,
    payment_type: "Full",
  };
  if (originalSessionId) {
    await sb.from("bookings").update(updates).eq("stripe_session_id", originalSessionId);
  } else {
    await sb.from("bookings").update(updates).eq("booking_ref", bookingRef);
  }

  // Roll the per-spot amount_paid forward
  for (const r of rows) {
    const paid = Number(r.amount_paid ?? 0) + Number(r.balance_amount ?? 0);
    await sb.from("bookings").update({ amount_paid: Math.round(paid * 100) / 100 }).eq("id", r.id);
  }

  await enqueueKlaviyo(sb, originalSessionId ?? String(rows[0].stripe_session_id ?? ""), "balance_paid", { amount: (session.amount_total ?? 0) / 100, via: "link" });
  console.log(`✓ balance link paid for ${originalSessionId ?? bookingRef}`);
}
