// Admin "Guest journeys": every message an ALL IN guest (and the team) gets
// after booking, step by step, for each traveller type. Charlie's 13 Oct 2026
// dashboard meeting: Lexie reviews the wording in context here. Each booking's
// own journey lives on the Bookings tab (BookingJourney.tsx).
//
// The previews are the real templates from supabase/functions/_shared, the
// same code the edge functions send (journey-emails.ts), filled with a sample
// guest. If a template changes, its preview changes with it.
// Plan: docs/journeys/PLAN.md.
import { useState } from "react";
import { Eye, X } from "lucide-react";
import {
  journeyEmails, squadJourneyEmails, squadRewardMoney, SQUAD_TIER_FREE, SQUAD_TIER_HALF,
  type GuestEmailData, type RenderedEmail, type SquadLeaderDemo,
} from "@/components/admin/journey-emails";

type Status = "live" | "planned" | "decision";
type Message = {
  label: string;
  to: string;
  status: Status;
  note?: string;
  /** Builds the email from the real template; absent for steps owned elsewhere (Klaviyo). */
  render?: () => Promise<RenderedEmail>;
};
type Step = { when: string; title: string; condition?: string; messages: Message[] };

export const OPS_RECIPIENTS = "Ops list (Reden, Adel, Hayley, Cai, Lexie, Ewan) + trip GMs";
export const TEAM_RECIPIENTS = "reception@ + trip GMs (+ Vietnam travel desks)";

const sample = (crew: boolean): GuestEmailData => ({
  first: "Sam", name: "Sam Taylor", email: "sam@example.com", phone: "+44 7700 900123",
  tripName: "ALL IN Vietnam", shortTrip: "14-day Vietnam", country: "Vietnam", slug: "vietnam",
  date: "Wed, 28 Oct 2026", dueDate: "Wed, 21 Oct 2026", ref: "ALLIN-VIE-0042",
  bookingUrl: "https://madmonkeyhostels.com/all-in-trips/booking-success",
  spots: crew ? 2 : 1, crew, paidToday: crew ? 198 : 99, balance: crew ? 1502 : 751, total: crew ? 1700 : 850, hasBalance: true,
});

function steps(crew: boolean): Step[] {
  const g = sample(crew);
  const atBooking: Step = {
    when: "At booking",
    title: "Books and pays",
    condition: crew
      ? "$99 deposit per spot if 7+ days out, otherwise pay in full. 1 to 5 spots."
      : "$99 deposit if 7+ days out, otherwise pay in full. Always one traveller.",
    messages: [
      {
        label: "Booking confirmed", to: "Guest", status: "live",
        note: crew
          ? "Planned: own crew wording (meeting 13 Oct). Today both routes get this same email, with their full day-by-day at the bottom."
          : "Planned: slightly different independent wording (meeting 13 Oct). Today both routes get this same email, with their full day-by-day at the bottom.",
        render: () => journeyEmails.confirmation(g),
      },
      { label: "New booking alert", to: OPS_RECIPIENTS, status: "live", render: () => journeyEmails.opsAlert(g) },
      { label: "Klaviyo: profile + Booking Placed (+ WhatsApp consent if ticked)", to: "Klaviyo", status: "live", note: "Feeds Mich's flows. No guest-facing message." },
    ],
  };
  const crewOnly: Step[] = crew
    ? [
        {
          when: "10 days before",
          title: "Under 5 travellers? Heads-up",
          condition: "Fewer than 5 booked on the departure: send. 5 or more: skipped entirely.",
          messages: [
            {
              label: "Heads-up: still going ahead", to: "Guest (lead booker)", status: "live",
              note: "Today: sent 10 to 8 days out. Planned: straight away if they book when it's already inside 10 days.",
              render: () => journeyEmails.headsUp(g),
            },
            { label: "\"Cancel my booking\" button in the heads-up", to: "Guest", status: "decision", note: "Ideal: cancels and refunds automatically, then tells GMs, Reden, ops and cs@. Fallback: emails cs@ with the booking ref. Waiting on Charlie's call (refund amount, auto vs CS)." },
          ],
        },
      ]
    : [];
  return [
    atBooking,
    ...crewOnly,
    {
      when: "7 days before",
      title: "Balance charged automatically",
      condition: "Deposit bookings only. Paid-in-full guests skip this.",
      messages: [
        { label: "Balance paid", to: "Guest", status: "live", render: () => journeyEmails.balancePaid(g) },
        { label: "Balance failed (retries every 2 days)", to: "Guest", status: "live", render: () => journeyEmails.balanceFailed(g) },
      ],
    },
    {
      when: "7 days and 1 day before",
      title: "Property team manifest",
      messages: [{ label: "Departure manifest", to: TEAM_RECIPIENTS, status: "live", render: () => journeyEmails.manifest(g, 7, g.spots) }],
    },
    {
      when: "14 to 8 days before",
      title: "Day by day",
      condition: "Every day of the trip with where and when to meet, plus the app links. Sent once more after 2 days if it wasn't opened.",
      messages: [{ label: "Day by day", to: "Guest", status: "live", note: "Open a booking's journey to see theirs, with the days filled in.", render: () => journeyEmails.dayByDay(g) }],
    },
    {
      when: "6 to 4 days before",
      title: "Final details",
      condition: "Meeting point, free pre-trip night, Day 1, packing, WhatsApp group. Sent once more after 2 days if it wasn't opened.",
      messages: [
        { label: "Final details (balance paid)", to: "Guest", status: "live", note: "The guest's full day-by-day is at the bottom of this one. Open a booking's journey to see theirs.", render: () => journeyEmails.finalPaid(g) },
        { label: "Final details + pay link (charge failed)", to: "Guest", status: "live", note: "The guest's full day-by-day is at the bottom of this one. Open a booking's journey to see theirs.", render: () => journeyEmails.finalPayLink(g) },
      ],
    },
    {
      when: "The day before",
      title: "Starts tomorrow",
      condition: "The full plan again, Day 1 first, with where and when to meet.",
      messages: [{ label: "Tomorrow: the plan and where to meet", to: "Guest", status: "live", note: "Open a booking's journey to see theirs, with the days filled in.", render: () => journeyEmails.tomorrow(g) }],
    },
    {
      when: "Through the trip",
      title: "Day-by-day messages",
      condition: "Built in Klaviyo off the departure date. WhatsApp only to guests who ticked the box at checkout.",
      messages: [{ label: "Klaviyo / WhatsApp flows", to: "Guest", status: "live", note: "Owned by Mich in Klaviyo, so no preview here." }],
    },
  ];
}

// Route 3 (19 Dec 2026): a squad leader as their squad fills up. Everything here is what the squad
// functions do today (squad-register, squad-dashboard, stripe-webhook, _shared/squad-reward.ts).
export const SQUAD_SAMPLE: SquadLeaderDemo = {
  first: "Jess", name: "Jess Rivera", email: "jess@example.com", code: "48213",
  tripName: "ALL IN Vietnam", ref: "ALLIN-VIE-0057", chargeDate: "21 Oct 2026", spotPrice: 850, paid: 99,
};
const LEADER = "Squad leader";
const DASHBOARD = "Squad leader (on their dashboard)";
/** OPS_NOTIFY_EMAILS in _shared/email.ts, which squad-reward.ts notifyOps sends to. */
const SQUAD_OPS = "Ops list (Reden, Adel, Hayley, Cai, Lexie, Ewan)";

export function squadSteps(s: SquadLeaderDemo = SQUAD_SAMPLE): Step[] {
  const r = squadRewardMoney(s);
  const $ = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const toHalf = SQUAD_TIER_HALF - 1;
  return [
    {
      when: "Sign up",
      title: "Becomes a squad leader",
      condition: "Signs up at /squad-leader/register and gets a 5-digit squad code straight away. Student squads wait for Hayley's approval first and work towards 2 free spots at 10 mates, handled by hand.",
      messages: [
        { label: "Your squad is live (code + dashboard link)", to: LEADER, status: "live", render: () => squadJourneyEmails.created(s) },
        { label: "Password locked in", to: LEADER, status: "live", note: "Only if they set a dashboard password. After that they log in with squad code + password.", render: () => squadJourneyEmails.passwordSet(s) },
      ],
    },
    {
      when: "Any time",
      title: "Shares the code from their dashboard",
      condition: `Dashboard: the squad code with COPY and SHARE, ${SQUAD_TIER_FREE} empty mate slots, and a progress bar with 50% OFF and FREE TRIP markers.`,
      messages: [
        { label: `Dashboard: "${SQUAD_TIER_HALF} more mates to unlock 50% off"`, to: DASHBOARD, status: "live", note: "Mates type the code at checkout. It doesn't change their price: it credits the leader." },
      ],
    },
    {
      when: "Any time",
      title: "Books their own trip",
      condition: "Same booking emails as Route 1 or 2. Rewards come off the booking made with the email they signed up with. Their own spot never counts as a mate.",
      messages: [
        { label: "Route 1 or Route 2 booking emails", to: LEADER, status: "live", note: "See the lanes on the left. A reward they've already unlocked comes off this booking straight away." },
      ],
    },
    {
      when: "Each time a mate books",
      title: "Squad just grew",
      condition: "Counts every traveller on a booking made with the code. Cancelled spots stop counting. The mate gets the normal Route 1 or 2 emails, and the team's booking alert shows the squad code.",
      messages: [
        { label: `Squad just grew: 1/${SQUAD_TIER_FREE}`, to: LEADER, status: "live", note: "Sent for every mate booking, including the ones that unlock a reward.", render: () => squadJourneyEmails.memberJoined(s, 1, "Alex Morgan") },
        { label: `Dashboard: the mate fills a slot, "${toHalf} more mates to unlock 50% off"`, to: DASHBOARD, status: "live" },
      ],
    },
    {
      when: `${SQUAD_TIER_HALF} mates booked`,
      title: "50% off unlocked",
      condition: `Worth half their own spot (${$(r.step)} on this ${$(s.spotPrice)} trip). It comes off their unpaid balance first; anything left is a refund to their card that waits for Approve in Squad admin. Once applied it's never taken back, even if a mate cancels later.`,
      messages: [
        { label: "50% off unlocked", to: LEADER, status: "live", render: () => squadJourneyEmails.milestone(s, "half") },
        { label: `Squad reward: 50% off is on your booking (${$(r.halfCut)} off the balance)`, to: LEADER, status: "live", render: () => squadJourneyEmails.reward(s, "half-balance") },
        { label: "Squad reward ops note", to: SQUAD_OPS, status: "live", render: () => squadJourneyEmails.ops(s, "half-applied") },
        { label: "Not booked yet: reward waits", to: SQUAD_OPS, status: "live", note: "It applies by itself when they book with their sign-up email. Their dashboard says to book with that email.", render: () => squadJourneyEmails.ops(s, "waiting") },
        { label: `Dashboard: "50% off locked in. ${SQUAD_TIER_FREE - SQUAD_TIER_HALF} more mates and your trip is FREE" + YOUR REWARD box`, to: DASHBOARD, status: "live" },
      ],
    },
    {
      when: `${SQUAD_TIER_FREE} mates booked`,
      title: "Free trip unlocked",
      condition: `The other half (${$(r.step)}). Here ${$(r.freeCut)} clears the rest of the balance and ${$(r.freeRefund)} has to go back to the card, so it waits for Approve.`,
      messages: [
        { label: "Free trip unlocked", to: LEADER, status: "live", render: () => squadJourneyEmails.milestone(s, "free") },
        { label: "Squad reward: your trip is on us (balance cleared, refund after the team's check)", to: LEADER, status: "live", render: () => squadJourneyEmails.reward(s, "free-balance-refund-pending") },
        { label: "Squad reward ops note (approve refund)", to: SQUAD_OPS, status: "live", render: () => squadJourneyEmails.ops(s, "free-approval") },
        { label: `Dashboard: "Trip unlocked. You're going for FREE"`, to: DASHBOARD, status: "live" },
      ],
    },
    {
      when: "After Approve in Squad admin",
      title: "Refund sent",
      condition: "Squad leaders tab, Approve on the reward. The refund goes back to the card they paid with.",
      messages: [
        { label: "Your squad reward refund is on its way", to: LEADER, status: "live", render: () => squadJourneyEmails.reward(s, "free-refund-sent") },
        { label: "Squad reward ops note (refunded)", to: SQUAD_OPS, status: "live", render: () => squadJourneyEmails.ops(s, "free-refunded") },
      ],
    },
  ];
}

const STATUS: Record<Status, { text: string; cls: string }> = {
  live: { text: "LIVE", cls: "bg-mm-lime" },
  planned: { text: "PLANNED", cls: "bg-mm-yellow" },
  decision: { text: "DECISION NEEDED", cls: "bg-mm-orange" },
};

export function ViewEmailButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="ml-auto inline-flex items-center gap-1 border-[2px] border-mm-black bg-mm-paper px-2 py-1 font-sticker text-[9px] tracking-[0.12em] text-mm-black hover:bg-mm-yellow"
    >
      <Eye className="h-3.5 w-3.5" /> VIEW EMAIL
    </button>
  );
}

/** The real email in a sandboxed frame, subject and recipient on top. */
export function EmailPreviewModal({ email, to, onClose }: { email: RenderedEmail; to: string; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-mm-black/60 p-4" onClick={onClose}>
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col border-[3px] border-mm-black bg-mm-paper shadow-mm-lg" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b-[3px] border-mm-black p-4">
          <div className="min-w-0">
            <p className="font-sticker text-[10px] tracking-[0.14em] text-mm-black/55">SUBJECT</p>
            <p className="mt-1 break-words text-base font-bold normal-case leading-tight text-mm-black">{email.subject}</p>
            <p className="mt-1 text-[12px] text-mm-black/60">To: {to}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="shrink-0 text-mm-black/60 hover:text-mm-black">
            <X className="h-5 w-5" />
          </button>
        </div>
        <iframe title="Email preview" srcDoc={email.html} sandbox="" className="h-[70vh] w-full bg-white" />
      </div>
    </div>
  );
}

/** Open a rendered email; shared by the overview and the per-booking journey. */
export function useEmailPreview() {
  const [open, setOpen] = useState<{ email: RenderedEmail; to: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const show = async (render: () => Promise<RenderedEmail>, to: string) => {
    setError(null);
    try {
      setOpen({ email: await render(), to });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const modal = open ? <EmailPreviewModal email={open.email} to={open.to} onClose={() => setOpen(null)} /> : null;
  return { show, modal, error };
}

function Lane({ title, sub, steps: list, onOpen }: { title: string; sub: string; steps: Step[]; onOpen: (m: Message) => void }) {
  return (
    <section className="min-w-0 flex-1">
      <div className="border-[3px] border-mm-black bg-mm-black p-4 text-mm-bone">
        <h3 className="font-display text-2xl leading-none">{title}</h3>
        <p className="mt-1 text-sm text-mm-bone/75">{sub}</p>
      </div>
      <ol className="relative mt-4 space-y-4 border-l-[3px] border-mm-black pl-5">
        {list.map((step) => (
          <li key={step.when + step.title} className="relative">
            <span className="absolute -left-[31px] top-3 h-4 w-4 border-[3px] border-mm-black bg-mm-pink" aria-hidden />
            <p className="font-sticker text-[10px] tracking-[0.14em] text-mm-black/60">{step.when.toUpperCase()}</p>
            <div className="mt-1 border-[3px] border-mm-black bg-mm-bone p-3 shadow-mm-sm">
              <p className="font-display text-lg leading-tight text-mm-black">{step.title}</p>
              {step.condition && <p className="mt-1 text-[13px] leading-snug text-mm-black/70">{step.condition}</p>}
              <ul className="mt-3 space-y-2">
                {step.messages.map((m) => (
                  <li key={m.label} className="border-t-[2px] border-mm-black/10 pt-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`border-[2px] border-mm-black px-1.5 py-0.5 font-sticker text-[9px] tracking-[0.12em] text-mm-black ${STATUS[m.status].cls}`}>
                        {STATUS[m.status].text}
                      </span>
                      <span className="text-sm font-bold text-mm-black">{m.label}</span>
                      {m.render && <ViewEmailButton onClick={() => onOpen(m)} />}
                    </div>
                    <p className="mt-1 text-[12px] text-mm-black/60">To: {m.to}</p>
                    {m.note && <p className="mt-1 text-[12px] leading-snug text-mm-black/75">{m.note}</p>}
                  </li>
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function GuestJourneys() {
  const { show, modal, error } = useEmailPreview();
  const open = (m: Message) => m.render && show(m.render, m.to);

  return (
    <div>
      <div className="border-[3px] border-mm-black bg-mm-bone p-4">
        <h2 className="font-display text-2xl leading-none text-mm-black">GUEST JOURNEYS</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-mm-black/75">
          Everything that happens after someone books, for each traveller type. "View email" opens the real email
          from the live templates, filled with a sample guest (Sam, Vietnam 14 days, departing 28 Oct). Every
          departure runs: there's no minimum number of travellers. To see one guest's journey, open Bookings and
          click "journey" on their row. Route 3 follows a sample squad leader (Jess, code 48213) whose own Vietnam
          trip was booked with a $99 deposit.
        </p>
        <div className="mt-3 flex flex-wrap gap-3 text-[12px] text-mm-black/70">
          {(Object.keys(STATUS) as Status[]).map((s) => (
            <span key={s} className="inline-flex items-center gap-1.5">
              <span className={`border-[2px] border-mm-black px-1.5 py-0.5 font-sticker text-[9px] tracking-[0.12em] text-mm-black ${STATUS[s].cls}`}>{STATUS[s].text}</span>
              {s === "live" ? "sending today" : s === "planned" ? "agreed, not built yet" : "waiting on a decision"}
            </span>
          ))}
        </div>
        {error && <p className="mt-2 text-sm text-mm-pink">Couldn't build that preview: {error}</p>}
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-3">
        <Lane title="ROUTE 1 · INDEPENDENT" sub="Travelling alone. One spot. Always runs." steps={steps(false)} onOpen={open} />
        <Lane title="ROUTE 2 · WITH A CREW" sub="Booked to travel with a group. Runs whatever the numbers; under 5 gets a heads-up." steps={steps(true)} onOpen={open} />
        <Lane
          title="ROUTE 3 · SQUAD LEADER"
          sub={`Rallies mates with a squad code: 50% off at ${SQUAD_TIER_HALF} mates, free trip at ${SQUAD_TIER_FREE}.`}
          steps={squadSteps()}
          onOpen={open}
        />
      </div>
      {modal}
    </div>
  );
}
