// Fake data used ONLY by /adminpreview so the layout can be reviewed without a login.
// Nothing here touches the real database.
import type { AdminTable, BookingItinerary, BookingSheet, CancelQuote } from "@/lib/admin";
import { daysUntilDeparture, type PaymentOnCard, refundQuote } from "../../supabase/functions/_shared/refund-policy";
import type { SquadAdminData } from "@/lib/squad";

const TRIP_IDS = {
  vietnam: "11111111-1111-4111-8111-111111111111",
  vietnam7: "11111111-1111-4111-8111-111111111112",
  indonesia: "11111111-1111-4111-8111-111111111113",
  indonesia7: "11111111-1111-4111-8111-111111111114",
  cambodia: "11111111-1111-4111-8111-111111111115",
};

const DEP_IDS = {
  v1: "22222222-2222-4222-8222-222222222221",
  v2: "22222222-2222-4222-8222-222222222222",
  i1: "22222222-2222-4222-8222-222222222223",
  i2: "22222222-2222-4222-8222-222222222224",
  c1: "22222222-2222-4222-8222-222222222225",
};

const DISCOUNT_IDS = {
  early: "33333333-3333-4333-8333-333333333331",
  creator: "33333333-3333-4333-8333-333333333332",
};

function iso(daysFromNow: number) {
  return new Date(Date.now() + daysFromNow * 86400000).toISOString();
}
function day(daysFromNow: number) {
  return iso(daysFromNow).slice(0, 10);
}

const trips = [
  { id: TRIP_IDS.vietnam, code: "VIE", name: "ALL IN Vietnam", slug: "vietnam", days: 14, activity_count: 22, default_price: 850, default_strikethrough: 1150, active: true, start_weekday: 3, stops: [], testimonials: [], created_at: iso(-210), updated_at: iso(-6) },
  { id: TRIP_IDS.vietnam7, code: "VIE7", name: "ALL IN Vietnam 7 Day", slug: "vietnam-7", days: 7, activity_count: 12, default_price: 495, default_strikethrough: 650, active: true, start_weekday: 3, stops: [], testimonials: [], created_at: iso(-120), updated_at: iso(-6) },
  { id: TRIP_IDS.indonesia, code: "IND", name: "ALL IN Indonesia", slug: "indonesia", days: 13, activity_count: 20, default_price: 799, default_strikethrough: 1050, active: true, start_weekday: 1, stops: [], testimonials: [], created_at: iso(-210), updated_at: iso(-9) },
  { id: TRIP_IDS.indonesia7, code: "IND7", name: "ALL IN Indonesia 7 Day", slug: "indonesia-7", days: 7, activity_count: 11, default_price: 465, default_strikethrough: 620, active: true, start_weekday: 1, stops: [], testimonials: [], created_at: iso(-120), updated_at: iso(-9) },
  { id: TRIP_IDS.cambodia, code: "KHM", name: "ALL IN Cambodia", slug: "cambodia", days: 12, activity_count: 18, default_price: 749, default_strikethrough: 990, active: true, start_weekday: 1, stops: [], testimonials: [], created_at: iso(-200), updated_at: iso(-20) },
];

const departures = [
  { id: DEP_IDS.v1, trip_id: TRIP_IDS.vietnam, departure_code: "VIE-0926", departure_date: day(26), total_spots: 20, spots_remaining: 12, bookable: true, status: "confirmed", confirmed_at: iso(-3), min_bookings_to_confirm: 5, visibility: "public", owner_code: null, force_bookable: false, cancelled_at: null, created_at: iso(-90), updated_at: iso(-3) },
  { id: DEP_IDS.v2, trip_id: TRIP_IDS.vietnam, departure_code: "VIE-1024", departure_date: day(58), total_spots: 20, spots_remaining: 18, bookable: true, status: "pending", confirmed_at: null, min_bookings_to_confirm: 5, visibility: "public", owner_code: null, force_bookable: false, cancelled_at: null, created_at: iso(-90), updated_at: iso(-11) },
  { id: DEP_IDS.i1, trip_id: TRIP_IDS.indonesia, departure_code: "IND-0921", departure_date: day(21), total_spots: 20, spots_remaining: 6, bookable: true, status: "confirmed", confirmed_at: iso(-14), min_bookings_to_confirm: 5, visibility: "public", owner_code: null, force_bookable: false, cancelled_at: null, created_at: iso(-90), updated_at: iso(-2) },
  { id: DEP_IDS.i2, trip_id: TRIP_IDS.indonesia7, departure_code: "IND7-1019", departure_date: day(53), total_spots: 16, spots_remaining: 15, bookable: true, status: "pending", confirmed_at: null, min_bookings_to_confirm: 5, visibility: "public", owner_code: null, force_bookable: false, cancelled_at: null, created_at: iso(-60), updated_at: iso(-8) },
  { id: DEP_IDS.c1, trip_id: TRIP_IDS.cambodia, departure_code: "KHM-1102", departure_date: day(67), total_spots: 20, spots_remaining: 20, bookable: true, status: "pending", confirmed_at: null, min_bookings_to_confirm: 5, visibility: "private", owner_code: "DEMO01", force_bookable: true, cancelled_at: null, created_at: iso(-30), updated_at: iso(-30) },
];

const pricing_calendar = [
  { id: "44444444-4444-4444-8444-444444444441", trip_id: TRIP_IDS.vietnam, month: "September", price: 850, strikethrough: 1150, active: true, created_at: iso(-100), updated_at: iso(-10) },
  { id: "44444444-4444-4444-8444-444444444442", trip_id: TRIP_IDS.vietnam, month: "October", price: 875, strikethrough: 1150, active: true, created_at: iso(-100), updated_at: iso(-10) },
  { id: "44444444-4444-4444-8444-444444444443", trip_id: TRIP_IDS.indonesia, month: "September", price: 799, strikethrough: 1050, active: true, created_at: iso(-100), updated_at: iso(-10) },
  { id: "44444444-4444-4444-8444-444444444444", trip_id: TRIP_IDS.indonesia7, month: "October", price: 465, strikethrough: 620, active: true, created_at: iso(-100), updated_at: iso(-10) },
];

const discount_codes = [
  { id: DISCOUNT_IDS.early, code: "EARLYBIRD100", discount_type: "fixed", discount_amount: 100, active: true, usage_limit: 50, used_count: 12, expiry_date: day(60), applicable_to: ["All"], applicable_months: null, is_creator: false, creator_name: null, creator_email: null, creator_ref: null, commission_7day: null, commission_12day: null, stackable: false, stack_percent: null, created_at: iso(-80), updated_at: iso(-5) },
  { id: DISCOUNT_IDS.creator, code: "DEMOCREATOR", discount_type: "percent", discount_amount: 10, active: true, usage_limit: null, used_count: 7, expiry_date: null, applicable_to: ["vietnam", "indonesia"], applicable_months: ["October", "November"], is_creator: true, creator_name: "Demo Creator", creator_email: "creator@example.com", creator_ref: "DEMO", commission_7day: 40, commission_12day: 70, stackable: true, stack_percent: 5, created_at: iso(-45), updated_at: iso(-4) },
];

const bookingNames = [
  ["Alex Morgan", "alex.morgan@example.com", "United Kingdom", 24],
  ["Sofia Rossi", "sofia.rossi@example.com", "Italy", 22],
  ["Liam O'Brien", "liam.obrien@example.com", "Ireland", 27],
  ["Mia Chen", "mia.chen@example.com", "Australia", 25],
  ["Noah Schmidt", "noah.schmidt@example.com", "Germany", 23],
  ["Ella Nguyen", "ella.nguyen@example.com", "Canada", 26],
  ["Jack Wilson", "jack.wilson@example.com", "United Kingdom", 21],
  ["Zoe Dubois", "zoe.dubois@example.com", "France", 28],
] as const;

const bookings = bookingNames.map(([name, email, country, age], i) => {
  const dep = [DEP_IDS.v1, DEP_IDS.i1, DEP_IDS.v2, DEP_IDS.i2][i % 4];
  const tripId = dep === DEP_IDS.v1 || dep === DEP_IDS.v2 ? TRIP_IDS.vietnam : dep === DEP_IDS.i1 ? TRIP_IDS.indonesia : TRIP_IDS.indonesia7;
  const groupSize = i % 3 === 0 ? 2 : 1;
  const price = tripId === TRIP_IDS.indonesia7 ? 465 : tripId === TRIP_IDS.indonesia ? 799 : 850;
  const isCreatorBooking = i === 1 || i === 5;
  const discount = isCreatorBooking ? 80 : i % 4 === 0 ? 100 : 0;
  const final = (price - discount) * groupSize;
  return {
    id: `55555555-5555-4555-8555-5555555555${(10 + i).toString()}`,
    booking_ref: `DEMO-${1000 + i}`,
    trip_id: tripId,
    departure_id: dep,
    booking_type: groupSize > 1 ? "Group lead" : "Solo",
    group_id: groupSize > 1 ? `GRP-${i}` : null,
    group_size: groupSize,
    spot_number: 1,
    lead_name: name,
    lead_email: email,
    lead_phone: "+44 7000 000000",
    lead_country: country,
    lead_age: age,
    lead_solo: groupSize === 1,
    lead_source: "Instagram",
    additional_travelers: groupSize > 1 ? [{ name: "Travel Buddy", age: age - 1 }] : null,
    group_members: groupSize > 1 ? [name, "Travel Buddy"] : [name],
    payment_type: "Deposit",
    original_price: price * groupSize,
    discount_code_id: isCreatorBooking ? DISCOUNT_IDS.creator : discount ? DISCOUNT_IDS.early : null,
    discount_amount: discount * groupSize,
    final_price: final / groupSize,
    amount_paid: 99,
    balance_amount: final / groupSize - 99,
    balance_due_date: day(14),
    balance_status: "scheduled",
    balance_attempts: 0,
    status: i === 7 ? "Cancelled" : "Confirmed",
    stripe_session_id: `cs_demo_${i}`,
    stripe_customer_id: `cus_Demo${String(1000 + i)}AbCdEf`,
    staff_recommendation: i % 2 === 0 ? ["Reden", "Adel", "Hayley"][i % 3] : null,
    utm_source: i % 2 ? "instagram" : "google",
    utm_medium: i % 2 ? "social" : "cpc",
    utm_campaign: "allin-launch",
    created_at: iso(-i - 1),
    updated_at: iso(-i - 1),
  };
});

// Near-departure examples for the per-guest journey (Bookings → "journey").
const nearDepartures: Record<string, unknown>[] = [
  { id: "22222222-2222-4222-8222-2222222222a1", trip_id: TRIP_IDS.vietnam, departure_code: "VIE-NEAR", departure_date: day(5), total_spots: 20, spots_remaining: 19, bookable: true, status: "confirmed", confirmed_at: iso(-20), min_bookings_to_confirm: 5, visibility: "public", owner_code: null, force_bookable: false, cancelled_at: null, created_at: iso(-90), updated_at: iso(-2), team_reminder_7d_sent_at: iso(-2), team_reminder_1d_sent_at: null },
  { id: "22222222-2222-4222-8222-2222222222a2", trip_id: TRIP_IDS.indonesia7, departure_code: "IND7-NEAR", departure_date: day(9), total_spots: 16, spots_remaining: 14, bookable: true, status: "confirmed", confirmed_at: iso(-1), min_bookings_to_confirm: 5, visibility: "public", owner_code: null, force_bookable: false, cancelled_at: null, created_at: iso(-60), updated_at: iso(-1), team_reminder_7d_sent_at: null, team_reminder_1d_sent_at: null },
];
const nearBase = bookings[0];
const nearBookings: Record<string, unknown>[] = [
  { ...nearBase, id: "55555555-5555-4555-8555-5555555555a1", booking_ref: "DEMO-2001", trip_id: TRIP_IDS.vietnam, departure_id: "22222222-2222-4222-8222-2222222222a1", booking_type: "Solo", group_id: null, group_size: 1, lead_name: "Hannah Lee", lead_email: "hannah.lee@example.com", lead_solo: true, additional_travelers: null, group_members: ["Hannah Lee"], original_price: 850, discount_code_id: null, discount_amount: 0, final_price: 850, amount_paid: 850, balance_amount: 751, balance_due_date: day(-2), balance_status: "charged", status: "Confirmed", stripe_session_id: "cs_demo_near_1", stripe_customer_id: "cus_DemoNear1AbCdEf", created_at: iso(-20), updated_at: iso(-1), traveller_mode: "independent", whatsapp_opt_in: true, whatsapp_opt_in_at: iso(-20), klaviyo_synced_at: iso(-20), reminder_7d_sent_at: iso(-1), underfill_notice_sent_at: null },
  { ...nearBase, id: "55555555-5555-4555-8555-5555555555a2", booking_ref: "DEMO-2002", trip_id: TRIP_IDS.indonesia7, departure_id: "22222222-2222-4222-8222-2222222222a2", booking_type: "Group lead", group_id: "GRP-NEAR", group_size: 2, lead_name: "Tom Becker", lead_email: "tom.becker@example.com", lead_solo: false, additional_travelers: [{ name: "Jess Becker", age: 25 }], group_members: ["Tom Becker", "Jess Becker"], original_price: 465, discount_code_id: null, discount_amount: 0, final_price: 465, amount_paid: 99, balance_amount: 366, balance_due_date: day(2), balance_status: "scheduled", status: "Confirmed", stripe_session_id: "cs_demo_near_2", stripe_customer_id: "cus_DemoNear2AbCdEf", created_at: iso(-12), updated_at: iso(-1), traveller_mode: "crew", whatsapp_opt_in: false, whatsapp_opt_in_at: null, klaviyo_synced_at: iso(-12), reminder_7d_sent_at: null, underfill_notice_sent_at: iso(-1) },
  // Balance already paid, far enough out for the refund rule to give some or all of it back (Cancel booking).
  { ...nearBase, id: "55555555-5555-4555-8555-5555555555a3", booking_ref: "DEMO-2003", trip_id: TRIP_IDS.vietnam, departure_id: DEP_IDS.v2, booking_type: "Solo", group_id: null, group_size: 1, lead_name: "Priya Shah", lead_email: "priya.shah@example.com", lead_solo: true, additional_travelers: null, group_members: ["Priya Shah"], payment_type: "Full", original_price: 850, discount_code_id: null, discount_amount: 0, final_price: 850, amount_paid: 850, balance_amount: 751, balance_due_date: day(51), balance_status: "charged", status: "Confirmed", stripe_session_id: "cs_demo_near_3", stripe_customer_id: "cus_DemoNear3AbCdEf", created_at: iso(-9), updated_at: iso(-2) },
  { ...nearBase, id: "55555555-5555-4555-8555-5555555555a4", booking_ref: "DEMO-2004", trip_id: TRIP_IDS.cambodia, departure_id: DEP_IDS.c1, booking_type: "Group lead", group_id: "GRP-PAID", group_size: 2, lead_name: "Leo Martin", lead_email: "leo.martin@example.com", lead_solo: false, additional_travelers: [{ name: "Ana Martin", age: 27 }], group_members: ["Leo Martin", "Ana Martin"], payment_type: "Full", original_price: 700, discount_code_id: null, discount_amount: 0, final_price: 700, amount_paid: 700, balance_amount: 601, balance_due_date: day(60), balance_status: "charged", status: "Confirmed", stripe_session_id: "cs_demo_near_4", stripe_customer_id: "cus_DemoNear4AbCdEf", created_at: iso(-9), updated_at: iso(-2) },
];

const email_send_log = [
  { id: "66666666-6666-4666-8666-6666666666a1", template_name: "booking_confirmed", recipient_email: "hannah.lee@example.com", cc: null, subject: "You're confirmed ✅ See you in Vietnam!", status: "sent", provider_message_id: "demo-a1", error_message: null, metadata: null, created_at: iso(-20) },
  { id: "66666666-6666-4666-8666-6666666666a2", template_name: "booking_ops_notification", recipient_email: "reden@madmonkeyhostels.com", cc: null, subject: "INDEPENDENT booking: Hannah Lee · ALL IN Vietnam", status: "sent", provider_message_id: "demo-a2", error_message: null, metadata: null, created_at: iso(-20) },
  { id: "66666666-6666-4666-8666-6666666666a3", template_name: "balance_paid", recipient_email: "hannah.lee@example.com", cc: null, subject: "Final payment confirmed", status: "sent", provider_message_id: "demo-a3", error_message: null, metadata: null, created_at: iso(-2) },
  { id: "66666666-6666-4666-8666-6666666666a4", template_name: "trip_countdown_7d", recipient_email: "hannah.lee@example.com", cc: null, subject: "6 days to Vietnam 🎒 Final details inside", status: "sent", provider_message_id: "demo-a4", error_message: null, metadata: null, created_at: iso(-1) },
  { id: "66666666-6666-4666-8666-6666666666a5", template_name: "booking_confirmed", recipient_email: "tom.becker@example.com", cc: null, subject: "You're confirmed ✅ See you in Indonesia!", status: "sent", provider_message_id: "demo-a5", error_message: null, metadata: null, created_at: iso(-12) },
  { id: "66666666-6666-4666-8666-6666666666a6", template_name: "booking_ops_notification", recipient_email: "reden@madmonkeyhostels.com", cc: null, subject: "WITH A CREW booking (2 spots): Tom Becker · ALL IN Indonesia 7 Day", status: "sent", provider_message_id: "demo-a6", error_message: null, metadata: null, created_at: iso(-12) },
  { id: "66666666-6666-4666-8666-6666666666a7", template_name: "underfilled_crew_notice", recipient_email: "tom.becker@example.com", cc: null, subject: "Heads up on your 7-day Indonesia trip", status: "sent", provider_message_id: "demo-a7", error_message: null, metadata: null, created_at: iso(-1) },
  { id: "66666666-6666-4666-8666-666666666661", template_name: "booking_confirmation", recipient_email: "alex.morgan@example.com", cc: "cs@madmonkeyhostels.com", subject: "You're ALL IN — Vietnam", status: "sent", provider_message_id: "demo-1", error_message: null, metadata: null, created_at: iso(-1) },
  { id: "66666666-6666-4666-8666-666666666662", template_name: "trip_confirmed", recipient_email: "sofia.rossi@example.com", cc: null, subject: "Your trip is CONFIRMED", status: "sent", provider_message_id: "demo-2", error_message: null, metadata: null, created_at: iso(-2) },
  { id: "66666666-6666-4666-8666-666666666663", template_name: "squad_created", recipient_email: "leader@example.com", cc: null, subject: "Your squad is live", status: "sent", provider_message_id: "demo-3", error_message: null, metadata: null, created_at: iso(-4) },
  { id: "66666666-6666-4666-8666-666666666664", template_name: "reminder_7d", recipient_email: "mia.chen@example.com", cc: null, subject: "7 days to go", status: "failed", provider_message_id: null, error_message: "Demo failure example", metadata: null, created_at: iso(-6) },
];

export const previewTables: Record<AdminTable, Record<string, unknown>[]> = {
  trips,
  departures: [...departures, ...nearDepartures],
  pricing_calendar,
  discount_codes,
  bookings: [...nearBookings, ...bookings],
  email_send_log,
};

// Two demo bookings already have their booking sheet link attached, so both button states show.
export const previewBookingSheets: BookingSheet[] = [
  { id: "88888888-8888-4888-8888-888888888801", booking_ref: "DEMO-1000", file_name: "Google Sheet", drive_url: "https://docs.google.com/spreadsheets/d/demo-1000-booking-endorsement/edit", uploaded_at: iso(-2) },
  { id: "88888888-8888-4888-8888-888888888802", booking_ref: "DEMO-1002", file_name: "Drive file", drive_url: "https://drive.google.com/file/d/demo-1002-booking-endorsement/view", uploaded_at: iso(-1) },
];

export const previewSquadAdmin: SquadAdminData = {
  leaders: [
    {
      id: "77777777-7777-4777-8777-777777777771",
      name: "Demo Leader",
      email: "leader@example.com",
      phone: "+44 7000 111222",
      instagram: "@demoleader",
      code: "31907",
      preferredTripSlug: "vietnam",
      preferredMonth: "October",
      reason: "Bringing my whole travel group.",
      createdAt: iso(-30),
      accessToken: "demo-token-1",
      isStudent: false,
      status: "approved",
      university: null,
      society: null,
      count: 6,
      tier: "FREE TRIP",
      rewardBookingRef: null,
      // Squad rewards: 50% came off the balance, the free-trip step left the
      // $99 deposit waiting as a refund for Approve.
      rewards: [
        { id: "rw-half", tier: "half", status: "applied", mates_at_unlock: 3, booking_ref: "SOL-VIE-002", amount: 425, balance_cut: 425, refund_due: 0, refunded: 0, last_error: null, applied_at: iso(-3), updated_at: iso(-3) },
        { id: "rw-free", tier: "free", status: "awaiting_approval", mates_at_unlock: 6, booking_ref: "SOL-VIE-002", amount: 425, balance_cut: 326, refund_due: 99, refunded: 0, last_error: null, applied_at: null, updated_at: iso(-1) },
      ],
      bookings: bookings.slice(0, 5).map((b) => ({
        id: b.id,
        squad_leader_id: "77777777-7777-4777-8777-777777777771",
        booker_name: b.lead_name,
        booker_email: b.lead_email,
        trip_slug: "vietnam",
        departure_date: day(26),
        created_at: b.created_at,
      })),
    },
    {
      id: "77777777-7777-4777-8777-777777777772",
      name: "Student Demo",
      email: "student@example.ac.uk",
      phone: "+44 7000 333444",
      instagram: "@studentdemo",
      code: "44821",
      preferredTripSlug: "indonesia",
      preferredMonth: "November",
      reason: "Society trip for 20 people.",
      createdAt: iso(-6),
      accessToken: "demo-token-2",
      isStudent: true,
      status: "pending",
      university: "University of Leeds",
      society: "Surf Society",
      count: 2,
      tier: "—",
      bookings: [],
    },
  ],
  stats: { totalLeaders: 2, totalBookings: 7, unlockedHalf: 0, unlockedFree: 1, pendingStudents: 1 },
};

/** /adminpreview: the real refund rule on made-up payments. Alex leaves in 26 days, so it's shown with the balance paid too. */
export function previewCancelQuote(id: string): CancelQuote {
  const row = [...nearBookings, ...bookings].find((b) => b.id === id) as Record<string, unknown> | undefined;
  const dep = [...departures, ...nearDepartures].find((d) => d.id === row?.departure_id) as Record<string, unknown> | undefined;
  const departureDate = (dep?.departure_date as string | undefined) ?? null;
  const spots = Number(row?.group_size ?? 1) || 1;
  const balancePaid = row?.balance_status === "charged";
  const payments: PaymentOnCard[] = [{ kind: "first", intent: "pi_demo_1", paid: 9900 * spots, refunded: 0 }];
  if (balancePaid) payments.push({ kind: "balance", intent: "pi_demo_2", paid: Math.round(Number(row?.balance_amount ?? 0) * 100) * spots, refunded: 0 });
  return {
    departureDate,
    blocked: null,
    quote: refundQuote({
      payments, spots, paymentType: String(row?.payment_type ?? ""), savedCardOnly: false, daysToGo: daysUntilDeparture(departureDate, new Date()),
      departureCancelled: dep?.status === "cancelled", smallCrewNotice: !!row?.underfill_notice_sent_at,
    }),
  };
}

/**
 * /adminpreview: a made-up day-by-day so the itinerary screen can be reviewed. The real days are the team's sheets in
 * trip_itineraries and never go in this public repo. Cambodia has none, to show that state; Indonesia 7 Day is built
 * for another weekday, to show the warning.
 */
export function previewItinerary(id: string): BookingItinerary {
  const row = [...nearBookings, ...bookings].find((b) => b.id === id) as Record<string, unknown> | undefined;
  const trip = trips.find((t) => t.id === row?.trip_id);
  const dep = [...departures, ...nearDepartures].find((d) => d.id === row?.departure_id) as Record<string, unknown> | undefined;
  const departureDate = (dep?.departure_date as string | undefined) ?? null;
  const base = { trip_name: trip?.name ?? null, departure_date: departureDate };
  if (!trip || trip.slug === "cambodia") return { ...base, itinerary: null };
  const weekday = departureDate ? new Date(`${departureDate}T00:00:00Z`).getUTCDay() : 0;
  return {
    ...base,
    itinerary: {
      edition: "", booked_before: null, source: "DEMO ITINERARY SHEET",
      start_weekday: trip.slug === "indonesia-7" ? (weekday + 1) % 7 : weekday,
      days: [
        { title: "Welcome night", plan: "Arrive at the hostel, meet the crew, family dinner.", items: [
          { kind: "dinner", text: "Family dinner + 2 drinks each", note: "Solo guest: a $20 bar tab instead." },
          { kind: "stay", text: "Demo hostel, 8-bed dorm" },
        ] },
        { title: "Big day out", plan: "Full-day tour, back for sunset.", items: [
          { kind: "activity", text: "Demo day tour (meet at reception 8:00 AM)" },
          { kind: "lunch", text: "Included in the tour" },
          { kind: "stay", text: "Demo hostel, 8-bed dorm" },
        ] },
        { title: "On the move", items: [
          { kind: "transfer", text: "Demo hostel to the next stop, bus (meet 1:30 PM)" },
          { kind: "stay", text: "Second demo hostel, 6-bed dorm" },
        ] },
        { title: "Farewell", plan: "Breakfast and goodbyes.", items: [{ kind: "breakfast", text: "Included" }] },
      ],
    },
  };
}

/** /adminpreview: opening a demo email. The first booking confirmation shows a made-up copy; the rest show the "not saved" state. */
export function previewEmailBody(id: string): { html: string | null; source: "saved" | "resend" | null } {
  const row = email_send_log.find((e) => e.id === id) as Record<string, unknown> | undefined;
  if (!row || row.status !== "sent" || !String(row.template_name ?? "").startsWith("booking_confirm")) return { html: null, source: null };
  const subject = String(row.subject ?? "");
  return {
    source: "saved",
    html: `<!doctype html><html><body style="margin:0;background:#f5f1e8;font-family:Arial,sans-serif;color:#0a0a0a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="background:#fff;border:2px solid #0a0a0a">
<tr><td style="padding:24px"><h1 style="margin:0 0 12px 0;font-size:26px;text-transform:uppercase">${subject.replace(/[<>&]/g, "")}</h1>
<p style="margin:0 0 12px 0">Hey there,</p><p style="margin:0">DEMO EMAIL. In /admin this shows the real email exactly as it was sent.</p></td></tr>
</table></td></tr></table></body></html>`,
  };
}
