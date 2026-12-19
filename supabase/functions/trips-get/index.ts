// GET trip by slug + future departures. Reads from Postgres.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { SALE_CAP_FROM_MS, SALE_CAP_TO_MS, saleCapFor } from "../_shared/black-friday.ts";

function todayPlusDays(d: number): string {
  const t = new Date();
  t.setUTCHours(0, 0, 0, 0);
  t.setUTCDate(t.getUTCDate() + d);
  return t.toISOString().slice(0, 10);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const { slug, squadCode } = await req.json().catch(() => ({}));
    if (!slug || typeof slug !== "string") return jr({ error: "slug required" }, 400);
    // A squad code reveals that squad's private custom departure(s) only.
    // Strip to [A-Z0-9-] — this value is interpolated into a PostgREST `or`
    // filter, so punctuation must never reach it.
    const revealCode = typeof squadCode === "string" && squadCode.trim()
      ? (squadCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 40) || null)
      : null;

    const url = Deno.env.get("SUPABASE_URL");
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !key) return jr({ error: "Supabase not configured" }, 503);
    const sb = createClient(url, key);

    const { data: trip, error: tErr } = await sb
      .from("trips")
      .select("*")
      .eq("slug", slug)
      .eq("active", true)
      .maybeSingle();
    if (tErr) return jr({ error: tErr.message }, 500);
    if (!trip) return jr({ error: "Trip not found" }, 404);

    // No lead time: dates stay listed right up to departure day.
    const minDate = todayPlusDays(0);
    const today = todayPlusDays(0);
    let depQuery = sb
      .from("departures")
      .select("*")
      .eq("trip_id", trip.id)
      .gt("departure_date", today)
      .neq("status", "cancelled");
    // Private (guest-created) dates never appear in public browsing. Supplying a
    // squad code additionally reveals the private dates owned by that code.
    depQuery = revealCode
      ? depQuery.or(`visibility.eq.public,and(visibility.eq.private,owner_code.eq.${revealCode})`)
      : depQuery.eq("visibility", "public");
    const { data: deps, error: dErr } = await depQuery.order("departure_date", { ascending: true });
    if (dErr) return jr({ error: dErr.message }, 500);

    // Pricing override per month (optional table — client also has local fallback)
    const { data: pricing } = await sb
      .from("pricing_calendar")
      .select("month,price,strikethrough,active")
      .eq("trip_id", trip.id)
      .eq("active", true);
    const priceByMonth = new Map<string, { price: number; strikethrough: number | null }>();
    for (const p of pricing ?? []) {
      priceByMonth.set(p.month, { price: Number(p.price), strikethrough: p.strikethrough });
    }

    // Normal dates need 7 days' lead time; admin-added run dates override that.
    const visibleDeps = (deps ?? []).filter(
      (d) => d.force_bookable === true || (d.departure_date as string) > minDate,
    );
    // Black Friday cap (Vietnam 7 days: 50 spots over the sale): once it's used up every date reads as closed
    // (bookable false). Pages show no spots counts and departures have no capacity (Charlie, 23 Nov 2026), so this
    // is the only limit guests can meet. create-checkout-session enforces it.
    const cap = saleCapFor(trip.slug);
    let capLeft: number | null = null;
    const capCacheSecs = Math.max(0, Math.min(60, Math.floor((SALE_CAP_TO_MS - Date.now()) / 1000)));
    if (cap !== null) {
      const { data: left, error: cErr } = await sb.rpc("sale_cap_left", {
        p_trip_id: trip.id,
        p_cap: cap,
        p_from: new Date(SALE_CAP_FROM_MS).toISOString(),
        p_to: new Date(SALE_CAP_TO_MS).toISOString(),
      });
      if (cErr) console.error("sale_cap_left failed", cErr.message);
      else capLeft = Math.max(0, Number(left) || 0);
    }

    const resolvedDepartures = visibleDeps.map((d) => {
      const month = (d.departure_date as string).slice(0, 7);
      const pm = priceByMonth.get(month);
      return {
        id: d.id,
        departureId: d.departure_code ?? `${trip.code}-${d.departure_date}`,
        date: d.departure_date,
        spotsRemaining: capLeft === null
          ? d.spots_remaining ?? d.total_spots ?? 0
          : Math.min(capLeft, d.spots_remaining ?? d.total_spots ?? 0),
        bookable: d.bookable === true && (capLeft === null || capLeft > 0),
        isPrivate: d.visibility === "private",
        forceBookable: d.force_bookable === true,
        // A price set on this one departure (admin calendar, 19 Dec 2026) beats the month price.
        price: Number(d.price) > 0 ? Number(d.price) : pm?.price ?? Number(trip.default_price),
        customPrice: Number(d.price) > 0,
        strikethrough: pm?.strikethrough ?? trip.default_strikethrough ?? null,
      };
    });

    const out = {
      id: trip.id,
      code: trip.code,
      name: trip.name,
      slug: trip.slug,
      days: trip.days,
      stops: Array.isArray(trip.stops) ? trip.stops : [],
      testimonials: Array.isArray(trip.testimonials) ? trip.testimonials : [],
      activityCount: trip.activity_count,
      heroVideoUrl: trip.hero_video_url ?? "",
      videoTestimonialUrl: trip.video_testimonial_url ?? "",
      defaultPrice: Number(trip.default_price),
      defaultStrikethrough: Number(trip.default_strikethrough ?? 0),
      /** Only weekday this trip may depart on (Sun=0 … Sat=6, UTC). */
      startWeekday: trip.start_weekday ?? null,
      departures: resolvedDepartures,
    };

    return new Response(JSON.stringify({ trip: out }), {
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
        // A code-revealed response contains a squad's private dates — it must
        // never sit in a shared cache where another visitor could receive it.
        "Cache-Control": revealCode
          ? "private, no-store"
          // A capped trip can sell out within minutes, so it's cached for a minute, not five, and never past
          // the end of the sale, so the cap lifts on the page at the same moment the deal ends.
          : cap !== null
          ? `public, s-maxage=${capCacheSecs}, stale-while-revalidate=${capCacheSecs}`
          : "public, s-maxage=300, stale-while-revalidate=600",
      },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("trips-get error", msg);
    return jr({ error: msg }, 500);
  }
});

function jr(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
