// The real ALL IN email templates (supabase/functions/_shared/email.ts, the code
// the edge functions send), filled for one guest. Used by the Guest journeys
// overview (sample guest) and the per-booking journey (the actual booker).
export type GuestEmailData = {
  first: string;
  name: string;
  email: string;
  phone: string;
  /** As the booking emails name it, e.g. "ALL IN Vietnam". */
  tripName: string;
  /** Guest-facing short name used by the later emails, e.g. "14-day Vietnam". */
  shortTrip: string;
  country: string;
  slug: string;
  /** Labels, already formatted. */
  date: string;
  dueDate: string;
  ref: string;
  bookingUrl: string;
  spots: number;
  crew: boolean;
  /** USD totals for the whole booking. */
  paidToday: number;
  balance: number;
  total: number;
  hasBalance: boolean;
  /** This booking's own day-by-day (guestItineraryBlock). Left out for the sample guest. */
  itineraryHtml?: string;
};

/**
 * When guest emails started carrying the day-by-day. The admin fills today's template even for an email that has already
 * gone, so anything sent before this is previewed without it: that guest never got one.
 */
export const DAY_BY_DAY_SINCE = "2026-12-26T00:55:00Z";
export const hadDayByDay = (sentAt: string) => Date.parse(sentAt) >= Date.parse(DAY_BY_DAY_SINCE);

export type RenderedEmail = { subject: string; html: string };

const email = () => import("../../../supabase/functions/_shared/email");
const details = () => import("../../../supabase/functions/_shared/trip-details");
const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;

export const journeyEmails = {
  confirmation: async (g: GuestEmailData): Promise<RenderedEmail> =>
    (await email()).bookingConfirmedEmail({
      firstName: g.first, tripCountry: g.country, tripName: g.tripName, departureDate: g.date, spots: g.spots,
      balanceAmount: usd(g.balance), balanceDueDate: g.dueDate, payBalanceUrl: g.bookingUrl, bookingRef: g.ref,
      bookingUrl: g.bookingUrl, hasBalance: g.hasBalance, itineraryHtml: g.itineraryHtml,
    }),
  opsAlert: async (g: GuestEmailData): Promise<RenderedEmail> =>
    (await email()).bookingOpsNotificationEmail({
      leadName: g.name, leadEmail: g.email, leadPhone: g.phone, tripName: g.tripName, departureDate: g.date,
      spots: g.spots, amount: usd(g.paidToday), bookingRef: g.ref,
      travellerMode: g.crew ? "crew" : "independent",
    }),
  headsUp: async (g: GuestEmailData): Promise<RenderedEmail> =>
    (await email()).underfilledCrewNoticeEmail({
      firstName: g.first, tripName: g.shortTrip, country: g.country, departureDate: g.date, bookingRef: g.ref,
      balanceDate: g.hasBalance ? g.dueDate : "",
    }),
  balancePaid: async (g: GuestEmailData): Promise<RenderedEmail> =>
    (await email()).balancePaidEmail({
      firstName: g.first, tripName: g.tripName, departureDate: g.date, spots: g.spots,
      amountCharged: usd(g.balance), totalPaid: usd(g.total), bookingRef: g.ref, bookingUrl: g.bookingUrl,
    }),
  balanceFailed: async (g: GuestEmailData): Promise<RenderedEmail> =>
    (await email()).balanceFailedEmail({
      firstName: g.first, tripName: g.tripName, departureDate: g.date, amountDue: usd(g.balance),
      attempts: 1, nextAttemptDate: "in 2 days", bookingRef: g.ref, payBalanceUrl: g.bookingUrl,
    }),
  manifest: async (g: GuestEmailData, daysOut: 7 | 1, travellers: number): Promise<RenderedEmail> =>
    (await email()).departureTeamReminderEmail({
      daysOut, tripName: g.tripName, tripDays: null, departureDate: g.date,
      travellers,
      bookings: [{
        ref: g.ref, leadName: g.name, email: g.email, phone: g.phone, spots: g.spots,
        type: g.crew ? "With a crew" : "Independent", payment: g.hasBalance ? "Deposit paid" : "Paid in full", members: "",
      }],
    }),
  dayByDay: async (g: GuestEmailData): Promise<RenderedEmail> =>
    (await email()).dayByDayEmail({
      firstName: g.first, tripCountry: g.country, tripName: g.shortTrip, departureDate: g.date, bookingRef: g.ref, itineraryHtml: g.itineraryHtml ?? "",
    }),
  tomorrow: async (g: GuestEmailData): Promise<RenderedEmail> =>
    (await email()).tripTomorrowEmail({
      firstName: g.first, tripCountry: g.country, tripName: g.shortTrip, departureDate: g.date, bookingRef: g.ref, itineraryHtml: g.itineraryHtml ?? "",
    }),
  finalPaid: async (g: GuestEmailData, daysToGo = 6): Promise<RenderedEmail> => {
    const d = (await details()).tripFinalDetails(g.slug);
    return (await email()).tripCountdownEmail({
      firstName: g.first, tripCountry: g.country, tripName: g.shortTrip, departureDate: g.date, daysToGo,
      bookingRef: g.ref, finalDetailsHtml: d.finalDetailsHtml, whatsappUrl: d.whatsappUrl, itineraryHtml: g.itineraryHtml,
    });
  },
  finalPayLink: async (g: GuestEmailData, daysToGo = 5): Promise<RenderedEmail> => {
    const d = (await details()).tripFinalDetails(g.slug);
    return (await email()).balanceReminderEmail({
      firstName: g.first, tripCountry: g.country, tripName: g.shortTrip, departureDate: g.date, daysToGo,
      balanceAmount: usd(g.balance), payBalanceUrl: g.bookingUrl, bookingRef: g.ref,
      finalDetailsHtml: d.finalDetailsHtml, whatsappUrl: d.whatsappUrl, itineraryHtml: g.itineraryHtml,
    });
  },
};

// Route 3, squad leader (19 Dec 2026). The same templates the squad functions send
// (squad-register, stripe-webhook, _shared/squad-reward.ts), with the arguments those
// functions pass, filled for a sample leader.
/** Mates for each reward: TIER_HALF / TIER_FREE in supabase/functions/_shared/squad-reward.ts (a test keeps them equal). */
export const SQUAD_TIER_HALF = 3;
export const SQUAD_TIER_FREE = 6;

export type SquadLeaderDemo = {
  first: string;
  name: string;
  email: string;
  /** Squad codes are 5 digits (squad-register randomCode). */
  code: string;
  tripName: string;
  ref: string;
  /** squad-reward.ts fmtDate style, e.g. "21 Oct 2026". */
  chargeDate: string;
  /** The leader's own spot, before any reward, and what they paid at booking. USD. */
  spotPrice: number;
  paid: number;
};

export type SquadReward = "half-balance" | "free-balance-refund-pending" | "free-refund-sent";
export type SquadOpsEvent = "half-applied" | "free-approval" | "free-refunded" | "waiting";

/** squad-reward.ts usd(): "$425.00", no currency suffix. */
const money = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Each step is worth half the leader's spot: off the balance first, the rest a refund that waits for Approve. */
export function squadRewardMoney(s: SquadLeaderDemo) {
  const step = s.spotPrice / 2;
  const balance = s.spotPrice - s.paid;
  const halfCut = Math.min(step, balance);
  const afterHalf = balance - halfCut;
  const freeCut = Math.min(step, afterHalf);
  return { step, halfCut, afterHalf, freeCut, afterFree: afterHalf - freeCut, freeRefund: step - freeCut };
}

const squadNext = (mates: number) =>
  mates < SQUAD_TIER_HALF ? { at: SQUAD_TIER_HALF, text: "50% off your trip" }
  : mates < SQUAD_TIER_FREE ? { at: SQUAD_TIER_FREE, text: "a free trip" }
  : { at: mates, text: "the next perk" };

const SQUAD_APPLIES = "Not booked yet? Book with this email address and it applies straight away.";

export const squadJourneyEmails = {
  created: async (s: SquadLeaderDemo): Promise<RenderedEmail> => {
    const m = await email();
    return m.squadCreatedEmail({
      leaderName: s.first, squadName: `${s.name}'s squad`, squadCode: s.code,
      dashboardUrl: `${m.APP_URL}${m.SQUAD_DASHBOARD_PATH}`,
    });
  },
  passwordSet: async (s: SquadLeaderDemo): Promise<RenderedEmail> => {
    const m = await email();
    return m.squadPasswordSetEmail({ leaderName: s.first, squadName: `${s.name}'s squad`, squadCode: s.code, loginUrl: m.SQUAD_LOGIN_URL });
  },
  memberJoined: async (s: SquadLeaderDemo, mates: number, booker: string): Promise<RenderedEmail> => {
    const m = await email();
    const next = squadNext(mates);
    return m.squadMemberJoinedEmail({
      leaderName: s.first, memberName: booker, tripName: s.tripName, bookingsCount: mates,
      toNextMilestone: String(Math.max(0, next.at - mates)), nextReward: next.text,
      dashboardUrl: m.SQUAD_LOGIN_URL, progressGoal: SQUAD_TIER_FREE,
    });
  },
  milestone: async (s: SquadLeaderDemo, tier: "half" | "free"): Promise<RenderedEmail> => {
    const m = await email();
    return m.squadMilestoneEmail({
      leaderName: s.first, squadCode: s.code,
      bookingsCount: tier === "free" ? SQUAD_TIER_FREE : SQUAD_TIER_HALF,
      milestoneHeadline: tier === "free" ? "Free trip unlocked" : "50% off unlocked",
      rewardText: tier === "free" ? "Your trip is on the house" : "Your trip is half price",
      nextStepText: tier === "free"
        ? `We take the rest off your own ALL IN trip automatically, from your balance or back to your card. ${SQUAD_APPLIES}`
        : `We take it off your own ALL IN trip automatically, from your balance or back to your card. ${SQUAD_APPLIES} ${SQUAD_TIER_FREE - SQUAD_TIER_HALF} more mates and your trip is free.`,
      dashboardUrl: m.SQUAD_LOGIN_URL,
    });
  },
  reward: async (s: SquadLeaderDemo, which: SquadReward): Promise<RenderedEmail> => {
    const r = squadRewardMoney(s);
    const base = { leaderName: s.first, tripName: s.tripName, bookingRef: s.ref, chargeDate: s.chargeDate };
    const none = { cut: "", balanceLeft: "", refundPending: "", refundSent: "" };
    const v = which === "half-balance"
      ? { ...base, ...none, free: false, cut: money(r.halfCut), balanceLeft: money(r.afterHalf) }
      : which === "free-balance-refund-pending"
        ? { ...base, ...none, free: true, cut: money(r.freeCut), balanceLeft: money(r.afterFree), refundPending: money(r.freeRefund) }
        : { ...base, ...none, free: true, refundSent: money(r.freeRefund) };
    return (await email()).squadRewardLeaderEmail(v);
  },
  /** The ops note, with squad-reward.ts notifyOps wording. */
  ops: async (s: SquadLeaderDemo, event: SquadOpsEvent): Promise<RenderedEmail> => {
    const m = await email();
    const r = squadRewardMoney(s);
    const who = `${s.name} (code ${s.code})`;
    const v = {
      "half-applied": {
        subject: `Squad reward: ${s.name}, 50% off`,
        body: `${who} has ${SQUAD_TIER_HALF} mates booked and unlocked 50% off. ${money(r.halfCut)} came off the balance on ${s.ref}. Nothing to do.`,
      },
      "free-approval": {
        subject: `Squad reward: ${s.name}, a free trip (approve refund)`,
        body: `${who} has ${SQUAD_TIER_FREE} mates booked and unlocked a free trip (${money(r.step)}). ${r.freeCut ? `${money(r.freeCut)} came off the balance on ${s.ref}. ` : ""}${money(r.freeRefund)} has to go back to their card: approve it in Admin > Squad leaders.`,
      },
      "free-refunded": {
        subject: `Squad reward: ${s.name}, a free trip`,
        body: `${money(r.freeRefund)} refunded to ${who} for a free trip on ${s.ref}.`,
      },
      waiting: {
        subject: `Squad reward: ${s.name}, 50% off`,
        body: `${who} has ${SQUAD_TIER_HALF} mates booked and unlocked 50% off, but has no ALL IN booking under ${s.email}. It applies by itself when they book with that email. If they booked under another email, add their booking ref in Admin > Squad leaders.`,
      },
    }[event];
    return m.squadRewardOpsEmail({ ...v, adminUrl: `${m.APP_URL}/admin` });
  },
};
