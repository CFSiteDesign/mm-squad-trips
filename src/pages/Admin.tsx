import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { RefreshCw, Copy, Paperclip, ExternalLink, Trash2, CalendarDays, Pencil, ChevronDown, ChevronRight } from "lucide-react";
import { adminLogin, adminApi, bookingSheets, driveLink, driveLinkProblem, type BookingSheet, addCompBooking, queueMmkReminder, backfillMmkReminders, listMmkReminderJobs, getAdminToken, setAdminToken, setAdminPreview, type AdminTable, type MmkQueueJob } from "@/lib/admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { GuestJourneys } from "@/components/admin/GuestJourneys";
import { BookingJourney } from "@/components/admin/BookingJourney";
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from "@/components/ui/tooltip";

import { AdminWalkthrough } from "@/components/admin/AdminWalkthrough";
import SquadAdmin, { clearSquadCache } from "./SquadAdmin";
import TripBuilderAdmin from "@/components/admin/TripBuilderAdmin";
import { CancelBookingDialog, RefundLine } from "@/components/admin/CancelBookingDialog";
import { BookingItineraryDialog } from "@/components/admin/BookingItineraryDialog";
import { DeparturesCalendar } from "@/components/admin/DeparturesCalendar";
import { EmailLogPanel } from "@/components/admin/EmailLogPanel";
import { TRIP_HEROES } from "@/components/admin/trip-heroes";
import { BASE_PATH } from "@/lib/base-path";
import { type CodeForm, type CodeKind, EMPTY_CODE, codeFormFrom, codeValues } from "@/components/admin/code-form";
import { type Booking, type BookingFilters, type StatusFilter, type TripInfo, buildBookings, bookingMoney, filterBookings, money, niceDate, sectionBookings, todayISO, whenLabel } from "@/components/admin/bookings-view";

type TravelerInfo = {
  role: string;
  name: string;
  email: string;
  age: string;
  country: string;
  dietary: string;
  phone: string;
};

function getTravelerForRow(r: Record<string, unknown>, ctx: LookupCtx): TravelerInfo | null {
  const bt = String(r.booking_type ?? "");
  const isMember = bt === "Group member";
  const gid = r.group_id ? String(r.group_id) : "";
  const spot = Number(r.spot_number ?? 0);

  if (isMember && gid && ctx.groupLeaders[gid]) {
    const leader = ctx.groupLeaders[gid];
    const idx = Math.max(0, spot - 2);
    const add = Array.isArray(leader.additional_travelers) ? leader.additional_travelers[idx] : null;
    if (add) {
      return {
        role: `Traveler ${spot}`,
        name: String(add.name ?? ""),
        email: String(add.email ?? ""),
        age: add.age != null ? String(add.age) : "",
        country: String(add.country ?? ""),
        dietary: String(add.dietary ?? ""),
        phone: String(add.phone ?? ""),
      };
    }
  }

  return {
    role: bt || "Lead",
    name: String(r.lead_name ?? ""),
    email: String(r.lead_email ?? ""),
    age: r.lead_age != null ? String(r.lead_age) : "",
    country: String(r.lead_country ?? ""),
    dietary: "",
    phone: String(r.lead_phone ?? ""),
  };
}


type Row = Record<string, unknown>;

interface ColumnDef {
  key: string;
  label: string;
  tooltip?: string;
  type?: "text" | "number" | "boolean" | "date" | "json" | "textarea" | "select";
  /** For type "select": the only values the column accepts. The first is the default. */
  options?: { value: string; label: string }[];
  readOnly?: boolean;
  /** Bookings: read-only in the table, but editable on a lead row (e.g. Rezdy imports with no email). */
  editableOnLead?: boolean;
  hidden?: boolean;
  hideInTable?: boolean; // hidden from on-screen table but still included in CSV export
  hideInCsv?: boolean; // synthetic/derived column — exclude from CSV
  lookup?: "trip" | "departure" | "discount";
  format?: "date-only" | "ref8" | "travelers";
  compute?: (row: Row, ctx: LookupCtx) => unknown;
}


type LeaderInfo = {
  lead_name?: string;
  lead_email?: string;
  lead_phone?: string;
  lead_country?: string;
  lead_age?: number | string | null;
  additional_travelers?: Array<Record<string, unknown>> | null;
};

type LookupCtx = {
  trip: Record<string, string>;
  departure: Record<string, string>;
  discount: Record<string, string>;
  member: Record<string, string>;
  groupMembers: Record<string, string>; // group_id -> "Alice, Bob, Carol"
  groupLeaders: Record<string, LeaderInfo>; // group_id -> leader row data
};



const COLUMNS: Record<AdminTable, ColumnDef[]> = {
  trips: [
    { key: "id", label: "ID", readOnly: true, hidden: true },
    { key: "code", label: "Code", tooltip: "Unique trip code used in URLs and references", type: "text" },
    { key: "name", label: "Name", tooltip: "Display name of the trip shown to customers", type: "text" },
    { key: "slug", label: "Slug", tooltip: "URL-friendly identifier for the trip page", type: "text" },
    { key: "days", label: "Days", tooltip: "Number of days the trip lasts", type: "number" },
    { key: "activity_count", label: "Activities", tooltip: "Total number of activities included in the trip", type: "number" },
    { key: "default_price", label: "Default Price", tooltip: "Standard trip price before any discounts or calendar pricing", type: "number" },
    { key: "default_strikethrough", label: "Strikethrough", tooltip: "Original price shown with a strikethrough to indicate a discount", type: "number" },
    { key: "active", label: "Active", tooltip: "Whether this trip is visible and bookable on the site", type: "boolean" },
    { key: "video_testimonial_url", label: "Testimonial Video URL", tooltip: "URL to a testimonial video for this trip", type: "text" },
    { key: "stops", label: "Stops (JSON)", tooltip: "Itinerary stops and locations in JSON format", type: "json" },
    { key: "testimonials", label: "Testimonials (JSON)", tooltip: "Customer testimonials in JSON format", type: "json" },
  ],
  departures: [
    { key: "id", label: "ID", readOnly: true, hidden: true },
    { key: "trip_id", label: "Trip ID", readOnly: true, hidden: true },
    { key: "departure_code", label: "Code", tooltip: "Unique code for this departure date", type: "text" },
    { key: "departure_date", label: "Date", tooltip: "The scheduled departure date for this trip run", type: "date" },
    { key: "total_spots", label: "Total Spots", tooltip: "Maximum number of travelers for this departure", type: "number" },
    { key: "spots_remaining", label: "Spots Remaining", tooltip: "Automatically calculated open spots left", type: "number", readOnly: true },
    { key: "bookable", label: "Bookable", tooltip: "Whether customers can currently book this departure", type: "boolean" },
  ],
  pricing_calendar: [
    { key: "id", label: "ID", readOnly: true, hidden: true },
    { key: "trip_id", label: "Trip", tooltip: "Which trip this pricing applies to", type: "text", lookup: "trip" },
    { key: "month", label: "Month (YYYY-MM)", tooltip: "Month this pricing is valid for, e.g. 2026-07", type: "text" },
    { key: "price", label: "Price", tooltip: "Trip price for this specific month", type: "number" },
    { key: "strikethrough", label: "Strikethrough", tooltip: "Original price shown with a strikethrough for this month", type: "number" },
    { key: "active", label: "Active", tooltip: "Whether this monthly pricing is currently enabled", type: "boolean" },
  ],
  discount_codes: [
    { key: "id", label: "ID", readOnly: true, hidden: true },
    { key: "code", label: "Code", tooltip: "The discount code customers enter at checkout", type: "text" },
    // A dropdown, not free text: the database only accepts these two values, and
    // staff kept typing "Fixed", "$" or "%" (Hayley, Lexie, Oct 2026).
    { key: "discount_type", label: "Type", tooltip: "Dollar amount off, or a percentage of the subtotal off", type: "select",
      options: [{ value: "fixed", label: "Fixed ($ off)" }, { value: "percent", label: "Percent (% off)" }] },
    { key: "discount_amount", label: "Amount ($ or %)", tooltip: "Dollar amount for fixed codes, percentage (e.g. 20 = 20%) for percent codes", type: "number" },
    { key: "stackable", label: "Stackable", tooltip: "Allow this code to combine with ONE other stackable code at checkout (one fixed + one percent; fixed comes off first, then the % on the rest). Total capped at the global max discount ($300)", type: "boolean" },
    { key: "active", label: "Active", tooltip: "Whether this code can currently be used", type: "boolean" },
    { key: "usage_limit", label: "Usage Limit", tooltip: "Maximum number of times this code can be redeemed", type: "number" },
    { key: "used_count", label: "Used Count", tooltip: "How many times this code has already been used", type: "number", readOnly: true },
    { key: "expiry_date", label: "Expiry", tooltip: "Date after which the code can no longer be used", type: "date" },
    { key: "applicable_to", label: "Applicable To (JSON array)", tooltip: "List of trip codes this discount can be applied to", type: "json" },
    { key: "applicable_months", label: "Months (JSON array)", tooltip: "Departure months this code works for, e.g. [9,10,11] = Sept/Oct/Nov. Empty = any month", type: "json" },
    { key: "is_creator", label: "Creator Code", tooltip: "Tracking-only code for a creator/partner: $0 discount, bookings enter the prize draw and accrue commission", type: "boolean" },
    { key: "creator_name", label: "Creator", tooltip: "Display name of the creator/partner this code belongs to", type: "text" },
    { key: "commission_7day", label: "Commission 7d ($)", tooltip: "Commission per 7-day booking made with this code", type: "number" },
    { key: "commission_12day", label: "Commission 12d+ ($)", tooltip: "Commission per 12+ day booking made with this code", type: "number" },
  ],
  bookings: [
    { key: "id", label: "ID", readOnly: true, hidden: true },
    { key: "booking_ref", label: "Booking Ref", tooltip: "Short reference code for this booking", readOnly: true, compute: (r) =>
        r.booking_ref ?? r.group_id ?? String(r.id ?? "").slice(0, 8).toUpperCase() },
    { key: "trip_id", label: "Trip", tooltip: "Which trip was booked", readOnly: true, lookup: "trip" },
    { key: "trip_duration", label: "Duration", tooltip: "Length of the trip the guest booked", readOnly: true, compute: (r, ctx) => {
        const code = String(ctx.trip[String(r.trip_id ?? "")] ?? "").toUpperCase();
        if (!code) return "";
        const DAYS: Record<string, number> = { IND7: 7, VIE7: 7, VIE: 14, CAM: 14, IND: 12, THA: 11 };
        const d = DAYS[code];
        return d ? `${d} days` : code;
      } },
    { key: "departure_id", label: "Departure", tooltip: "Which departure date was selected", readOnly: true, lookup: "departure" },
    { key: "booking_type", label: "Booking Type", tooltip: "Lead traveler or group member", readOnly: true },
    { key: "whatsapp_opt_in", label: "WhatsApp", tooltip: "Ticked 'Keep me posted on WhatsApp' at checkout (trip updates only)", type: "boolean", readOnly: true },
    { key: "traveller_mode", label: "Travelling", tooltip: "Independent = travelling alone. With a crew = travelling with a group. Every departure runs either way.", readOnly: true, compute: (r) => {
        const m = String(r.traveller_mode ?? "");
        if (m === "independent") return "Independent (guaranteed)";
        if (m === "crew") return "With a crew";
        if (r.booking_type === "Group member") return "";
        return r.lead_solo ? "Solo (guaranteed)" : "Group";
      } },
    { key: "group_size", label: "Group Size", tooltip: "Total number of people in this booking group", readOnly: true },
    { key: "group_members", label: "Group Members", tooltip: "Names of all travelers in this group", readOnly: true, compute: (r, ctx) => {
        const gid = r.group_id ? String(r.group_id) : "";
        if (gid && ctx.groupMembers[gid]) return ctx.groupMembers[gid];
        const add = r.additional_travelers;
        if (Array.isArray(add) && add.length > 0) {
          const lead = r.lead_name ? [String(r.lead_name)] : [];
          const names = add
            .map((t: Record<string, unknown>) => (t?.name ? String(t.name) : ""))
            .filter(Boolean);
          return [...lead, ...names].join(", ");
        }
        return "";
      } },
    { key: "lead_name", label: "Lead Name", tooltip: "Full name of the primary traveler", readOnly: true, editableOnLead: true, compute: (r, ctx) => getTravelerForRow(r, ctx)?.name ?? "" },
    { key: "lead_email", label: "Lead Email", tooltip: "Email address of the primary traveler", readOnly: true, editableOnLead: true, compute: (r, ctx) => getTravelerForRow(r, ctx)?.email ?? "" },
    { key: "lead_phone", label: "Lead Phone", tooltip: "Phone number of the primary traveler", readOnly: true, editableOnLead: true, compute: (r, ctx) => getTravelerForRow(r, ctx)?.phone ?? "" },
    { key: "lead_country", label: "Lead Country", tooltip: "Country the primary traveler is from", readOnly: true, compute: (r, ctx) => getTravelerForRow(r, ctx)?.country ?? "" },
    { key: "lead_age", label: "Lead Age", tooltip: "Age of the primary traveler", readOnly: true, compute: (r, ctx) => getTravelerForRow(r, ctx)?.age ?? "" },
    { key: "lead_source", label: "Source", tooltip: "How the traveler found the trip (e.g. Instagram, Google)", readOnly: true },
    { key: "staff_recommendation", label: "Staff Rec", tooltip: "Mad Monkey staff member the guest says recommended the trip", readOnly: true },

    { key: "payment_type", label: "Payment Type", tooltip: "Full payment or deposit booking", readOnly: true },
    { key: "discount_code_id", label: "Discount Code", tooltip: "Code used to reduce the price, if any", readOnly: true, lookup: "discount" },
    { key: "discount_amount", label: "Discount Amount", tooltip: "Total dollar amount saved with the discount code", readOnly: true, type: "number" },
    { key: "final_price", label: "Final Price", tooltip: "Price after discount, before any payments", readOnly: true, type: "number" },
    { key: "amount_paid", label: "Amount Paid", tooltip: "Total money collected so far for this booking", readOnly: true, type: "number" },
    { key: "balance_due", label: "Balance Due", tooltip: "Remaining amount still owed by the traveler", readOnly: true, compute: (r) => {
      const fp = Number(r.final_price ?? 0); const ap = Number(r.amount_paid ?? 0);
      return Math.max(0, fp - ap);
    } },
    // Combined Balance cell: status + (error when failed). Synthetic — excluded from CSV
    // because raw balance_status and balance_last_error are exported as their own columns.
    { key: "balance_combined", label: "Balance", tooltip: "Automated balance charge status. Shows the failure reason when a charge fails.", readOnly: true, hideInCsv: true, compute: (r) => {
      const st = r.balance_status ? String(r.balance_status) : "";
      if (!st) return "";
      if (st === "failed") {
        const err = r.balance_last_error ? String(r.balance_last_error) : "";
        return err ? `failed — ${err}` : "failed";
      }
      return st;
    } },
    { key: "balance_due_date", label: "Balance Due Date", tooltip: "Date the remaining balance must be paid by", readOnly: true, format: "date-only" },
    { key: "card_on_file", label: "Card on File", tooltip: "Whether a saved payment method exists for automatic charging", readOnly: true, hideInCsv: true, compute: (r) => !!r.stripe_payment_method_id },
    { key: "status", label: "Status", tooltip: "Overall booking status (e.g. Confirmed, Cancelled)", readOnly: true },
    // Finance search Stripe by customer, so the table shows the Customer ID; the session ID is still in the CSV (Charlie, 11 Nov 2026).
    { key: "stripe_customer_id", label: "Stripe Customer ID", tooltip: "Stripe customer for this booking: search it in Stripe to see every payment on it", readOnly: true },
    { key: "created_at", label: "Created", tooltip: "Date and time this booking was first created", readOnly: true, format: "date-only" },

    // ===== Columns below are hidden from the on-screen table but included in CSV export =====
    { key: "balance_status", label: "Balance Status (raw)", readOnly: true, hideInTable: true },
    { key: "balance_last_error", label: "Balance Last Error", readOnly: true, hideInTable: true },
    { key: "balance_amount", label: "Balance Amount", readOnly: true, hideInTable: true, type: "number" },
    { key: "balance_attempts", label: "Balance Attempts", readOnly: true, hideInTable: true, type: "number" },
    { key: "balance_next_attempt_at", label: "Balance Next Attempt At", readOnly: true, hideInTable: true },
    { key: "balance_charged_at", label: "Balance Charged At", readOnly: true, hideInTable: true },
    { key: "group_id", label: "Group ID", readOnly: true, hideInTable: true },
    { key: "spot_number", label: "Spot Number", readOnly: true, hideInTable: true, type: "number" },
    { key: "original_price", label: "Original Price", readOnly: true, hideInTable: true, type: "number" },
    { key: "lead_solo", label: "Solo?", readOnly: true, hideInTable: true, type: "boolean" },
    { key: "friend_names_mentioned", label: "Friend Names", readOnly: true, hideInTable: true },
    { key: "utm_source", label: "UTM Source", readOnly: true, hideInTable: true },
    { key: "utm_medium", label: "UTM Medium", readOnly: true, hideInTable: true },
    { key: "utm_campaign", label: "UTM Campaign", readOnly: true, hideInTable: true },
    { key: "utm_content", label: "UTM Content", readOnly: true, hideInTable: true },
    { key: "stripe_session_id", label: "Stripe Session ID", readOnly: true, hideInTable: true },
    { key: "stripe_payment_method_id", label: "Stripe Payment Method ID", readOnly: true, hideInTable: true },
    { key: "stripe_payment_intent_id", label: "Stripe Payment Intent ID", readOnly: true, hideInTable: true },
    { key: "stripe_balance_payment_intent_id", label: "Stripe Balance Payment Intent ID", readOnly: true, hideInTable: true },
    { key: "additional_travelers", label: "Additional Travelers", readOnly: true, hideInTable: true },
    { key: "updated_at", label: "Updated", readOnly: true, hideInTable: true },
  ],

  email_send_log: [
    { key: "id", label: "ID", readOnly: true, hidden: true },
    { key: "created_at", label: "Sent At", tooltip: "When the email was sent", readOnly: true },
    { key: "template_name", label: "Template", tooltip: "Which email template was used", readOnly: true },
    { key: "recipient_email", label: "Recipient", tooltip: "The email address the message was sent to", readOnly: true },
    { key: "cc", label: "CC", tooltip: "Any additional recipients CC'd on the email", readOnly: true },
    { key: "subject", label: "Subject", tooltip: "Subject line of the email", readOnly: true },
    { key: "status", label: "Status", tooltip: "Whether the email was sent, failed or skipped", readOnly: true },
    { key: "error_message", label: "Error", tooltip: "Reason the email failed, if any", readOnly: true },
    { key: "provider_message_id", label: "Provider ID", tooltip: "Message ID returned by the email provider", readOnly: true, hideInTable: true },
    { key: "metadata", label: "Metadata", readOnly: true, hideInTable: true },
  ],
};

// Admin brief, 19 Dec 2026: Trips are photo squares, Departures a calendar, Emails open to show what was sent,
// and Discounts + Creators share one tab. Pricing and Bookings still use TableEditor.
const TABS: { id: AdminTable | "discounts_creators"; label: string }[] = [
  { id: "trips", label: "Trips" },
  { id: "departures", label: "Departures" },
  { id: "pricing_calendar", label: "Pricing" },
  { id: "bookings", label: "Bookings" },
  { id: "email_send_log", label: "Emails" },
  { id: "discounts_creators", label: "Discounts + Creators" },
];


export default function Admin({ preview = false }: { preview?: boolean } = {}) {
  setAdminPreview(preview);
  const [authed, setAuthed] = useState<boolean>(() => preview || !!getAdminToken());
  const [view, setView] = useState<"database" | "squad" | "builder">("database");
  const [refreshKey, setRefreshKey] = useState(0);

  if (!authed) return <Login onSuccess={() => setAuthed(true)} />;


  function handleRefresh() {
    // Clear all module-level caches
    for (const k of Object.keys(tableCache) as AdminTable[]) {
      delete tableCache[k];
    }
    lookupCache.trip = undefined;
    lookupCache.departure = undefined;
    lookupCache.tripInfo = undefined;
    lookupCache.depDate = undefined;
    clearSquadCache();
    setRefreshKey((k) => k + 1);
    toast.success("Data refreshed");
  }

  return (
    <TooltipProvider delayDuration={300}>
      <main className="min-h-screen bg-mm-paper px-4 py-8 text-mm-black md:px-8">
        <AdminWalkthrough />
        {preview && (
          <div className="mx-auto mb-4 max-w-7xl border-[2px] border-mm-black bg-mm-lime px-3 py-2 font-sticker text-[10px] tracking-[0.15em] text-mm-black">
            PREVIEW MODE — SHOWING DEMO DATA. LOG IN AT /admin FOR REAL DATA
          </div>
        )}

        <header className="mx-auto mb-6 flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h1 className="font-display text-3xl md:text-4xl">ADMIN</h1>
            <div className="flex border-[2px] border-mm-black">
              <button
                onClick={() => setView("database")}
                className={`px-3 py-1.5 font-sticker text-[10px] tracking-[0.15em] ${view === "database" ? "bg-mm-pink text-mm-bone" : "bg-mm-bone text-mm-black"}`}
              >
                DATABASE
              </button>
              <button
                onClick={() => setView("squad")}
                className={`border-l-[2px] border-mm-black px-3 py-1.5 font-sticker text-[10px] tracking-[0.15em] ${view === "squad" ? "bg-mm-pink text-mm-bone" : "bg-mm-bone text-mm-black"}`}
              >
                SQUAD LEADERS
              </button>
              <button
                onClick={() => setView("builder")}
                className={`border-l-[2px] border-mm-black px-3 py-1.5 font-sticker text-[10px] tracking-[0.15em] ${view === "builder" ? "bg-mm-pink text-mm-bone" : "bg-mm-bone text-mm-black"}`}
              >
                TRIP BUILDER
              </button>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={handleRefresh}
              className="rounded-none border-[2px] border-mm-black"
            >
              <RefreshCw className="mr-2 h-4 w-4" />
              REFRESH
            </Button>
            <Button
              variant="outline"
              onClick={() => { setAdminToken(null); setAuthed(false); }}
              className="rounded-none border-[2px] border-mm-black"
            >
              LOG OUT
            </Button>
          </div>
        </header>

        {view === "squad" ? (
          <div className="mx-auto max-w-7xl">
            <SquadAdmin refreshKey={refreshKey} />
          </div>
        ) : view === "builder" ? (
          <div className="mx-auto max-w-7xl">
            <TripBuilderAdmin refreshKey={refreshKey} />
          </div>
        ) : (
          <Tabs defaultValue={preview ? "journeys" : "trips"} className="mx-auto max-w-7xl">
            <TabsList className="flex h-auto flex-wrap justify-start gap-1 rounded-none border-[2px] border-mm-black bg-mm-bone p-1">
              <TabsTrigger value="journeys" className="rounded-none data-[state=active]:bg-mm-pink data-[state=active]:text-mm-bone">
                Guest journeys
              </TabsTrigger>
              {TABS.map((t) => (
                <TabsTrigger key={t.id} value={t.id} className="rounded-none data-[state=active]:bg-mm-pink data-[state=active]:text-mm-bone">
                  {t.label}
                </TabsTrigger>
              ))}
              <TabsTrigger value="leaderboard" className="rounded-none data-[state=active]:bg-mm-pink data-[state=active]:text-mm-bone">
                Leaderboard
              </TabsTrigger>
              <TabsTrigger value="links" className="rounded-none data-[state=active]:bg-mm-pink data-[state=active]:text-mm-bone">
                Booking Links
              </TabsTrigger>
            </TabsList>
            {TABS.map((t) => (
              <TabsContent key={t.id} value={t.id} className="mt-4">
                {t.id === "trips" ? <TripsGrid refreshKey={refreshKey} />
                  : t.id === "departures" ? <DeparturesTab refreshKey={refreshKey} />
                  : t.id === "email_send_log" ? <EmailLogPanel refreshKey={refreshKey} />
                  : t.id === "discounts_creators" ? <DiscountsCreators refreshKey={refreshKey} />
                  : <TableEditor table={t.id} refreshKey={refreshKey} />}
              </TabsContent>
            ))}
            <TabsContent value="journeys" className="mt-4">
              <GuestJourneys />
            </TabsContent>
            <TabsContent value="leaderboard" className="mt-4">
              <StaffLeaderboard refreshKey={refreshKey} />
            </TabsContent>
            <TabsContent value="links" className="mt-4">
              <BookingLinkGenerator refreshKey={refreshKey} />
            </TabsContent>
          </Tabs>
        )}
      </main>
    </TooltipProvider>
  );
}

function Login({ onSuccess }: { onSuccess: () => void }) {
  const [pw, setPw] = useState("");
  const [loading, setLoading] = useState(false);
  const isStudent = typeof window !== "undefined" && window.location.pathname.includes("/students/admin");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await adminLogin(pw, isStudent ? "student" : undefined);
      onSuccess();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-mm-black px-5 text-mm-bone">
      <form onSubmit={submit} className="w-full max-w-sm border-[3px] border-mm-bone bg-mm-paper p-6 text-mm-black shadow-mm-lg md:p-8">
        <h1 className="font-display text-3xl">{isStudent ? "STUDENT ADMIN LOGIN" : "ADMIN LOGIN"}</h1>
        <p className="mt-2 text-sm text-mm-black/70">Enter the {isStudent ? "student admin " : ""}password.</p>
        <Label className="mt-5 block font-sticker text-[10px] tracking-[0.15em]">PASSWORD</Label>
        <Input
          type="password"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          autoFocus
          className="mt-1 h-11 rounded-none border-[3px] border-mm-black bg-mm-paper font-medium"
        />
        <Button
          type="submit"
          disabled={loading}
          className="mt-5 h-12 w-full rounded-none border-[3px] border-mm-black bg-mm-pink font-display text-mm-bone hover:bg-mm-pink shadow-mm"
        >
          {loading ? "CHECKING…" : "LOG IN"}
        </Button>
      </form>
    </main>
  );
}


// Module-level cache: persists across tab switches (and component unmount/remount)
const tableCache: Partial<Record<AdminTable, Row[]>> = {};
// Booking sheets for every booking, loaded with the Bookings tab.
let sheetsCache: BookingSheet[] | null = null;
const lookupCache: {
  trip?: Record<string, string>;
  departure?: Record<string, string>;
  discount?: Record<string, string>;
  member?: Record<string, string>;
  groupMembers?: Record<string, string>;
  groupLeaders?: Record<string, LeaderInfo>;
  /** Trip name as on the website, code, slug and days, by trip id (Bookings, 19 Dec 2026). */
  tripInfo?: Record<string, TripInfo>;
  /** Departure date by departure id. */
  depDate?: Record<string, string>;
} = {};

function TableEditor({ table, refreshKey }: { table: AdminTable; refreshKey?: number }) {
  const cols = COLUMNS[table];
  const visibleCols = useMemo(() => cols.filter((c) => !c.hidden && !c.hideInTable), [cols]);
  const csvCols = useMemo(() => cols.filter((c) => !c.hidden && !c.hideInCsv), [cols]);

  const needsTripLookup = useMemo(() => cols.some((c) => c.lookup === "trip"), [cols]);
  const needsDepartureLookup = useMemo(() => cols.some((c) => c.lookup === "departure"), [cols]);
  const needsDiscountLookup = useMemo(() => cols.some((c) => c.lookup === "discount"), [cols]);
  const needsMemberLookup = table === "bookings";
  const [rows, setRows] = useState<Row[]>(() => tableCache[table] ?? []);
  const [tripMap, setTripMap] = useState<Record<string, string>>(() => lookupCache.trip ?? {});
  const [departureMap, setDepartureMap] = useState<Record<string, string>>(() => lookupCache.departure ?? {});
  const [tripInfo, setTripInfo] = useState<Record<string, TripInfo>>(() => lookupCache.tripInfo ?? {});
  const [depDates, setDepDates] = useState<Record<string, string>>(() => lookupCache.depDate ?? {});
  const [discountMap, setDiscountMap] = useState<Record<string, string>>(() => lookupCache.discount ?? {});
  const [memberMap, setMemberMap] = useState<Record<string, string>>(() => lookupCache.member ?? {});
  const [groupMembersMap, setGroupMembersMap] = useState<Record<string, string>>(() => lookupCache.groupMembers ?? {});
  const [groupLeadersMap, setGroupLeadersMap] = useState<Record<string, LeaderInfo>>(() => lookupCache.groupLeaders ?? {});
  const [loading, setLoading] = useState(() => !tableCache[table]);
  const [editing, setEditing] = useState<Row | null>(null);
  const [creating, setCreating] = useState(false);
  // Bookings only: the guest journey drawer, always for the lead booker's row.
  const [journeyFor, setJourneyFor] = useState<Row | null>(null);
  // Bookings only: the booking sheets (Excel booking endorsement) per booking ref.
  const [sheets, setSheets] = useState<BookingSheet[]>(() => sheetsCache ?? []);
  const [sheetsFor, setSheetsFor] = useState<Row | null>(null);
  // Bookings only: the guest's day-by-day (Reden, 6 Dec 2026), always for the lead booker's row.
  const [itineraryFor, setItineraryFor] = useState<Row | null>(null);
  const sheetsByRef = useMemo(() => {
    const m: Record<string, BookingSheet[]> = {};
    for (const sh of sheets) (m[sh.booking_ref] ??= []).push(sh);
    return m;
  }, [sheets]);
  function updateSheets(next: BookingSheet[]) {
    sheetsCache = next;
    setSheets(next);
  }
  const leadRowOf = (r: Row) =>
    Number(r.spot_number ?? 1) === 1 ? r : rows.find((x) => x.stripe_session_id === r.stripe_session_id && Number(x.spot_number ?? 1) === 1) ?? r;
  const [compOpen, setCompOpen] = useState(false);
  const [klaviyoOpen, setKlaviyoOpen] = useState(false);
  const [runDateOpen, setRunDateOpen] = useState(false);
  const [search, setSearch] = useState("");
  // Bookings (admin brief, 19 Dec 2026): filters, and the booking being cancelled.
  const [bTrip, setBTrip] = useState("");
  const [bFrom, setBFrom] = useState("");
  const [bTo, setBTo] = useState("");
  const [bStatus, setBStatus] = useState<StatusFilter>("Confirmed");
  const [cancelFor, setCancelFor] = useState<Row | null>(null);

  async function reload(force = true) {
    const hasCached = !!tableCache[table];
    if (!force && hasCached) return;
    if (!hasCached) setLoading(true);
    try {
      const tasks: Promise<unknown>[] = [
        adminApi.list<Row>(table, { orderBy: "created_at", ascending: false, limit: 1000 }).then((r) => {
          tableCache[table] = r;
          setRows(r);
          if (needsMemberLookup) {
            const m: Record<string, string> = { ...(lookupCache.member ?? {}) };
            const gm: Record<string, string> = {};
            const gl: Record<string, LeaderInfo> = {};
            for (const b of r) {
              if (b.id) m[String(b.id)] = String(b.lead_name ?? String(b.id).slice(0, 8).toUpperCase());
              const gid = b.group_id ? String(b.group_id) : "";
              const add = b.additional_travelers;
              // Leader rows carry additional_travelers — index by group_id
              if (gid && Array.isArray(add)) {
                gl[gid] = {
                  lead_name: b.lead_name as string | undefined,
                  lead_email: b.lead_email as string | undefined,
                  lead_phone: b.lead_phone as string | undefined,
                  lead_country: b.lead_country as string | undefined,
                  lead_age: b.lead_age as number | string | null | undefined,
                  additional_travelers: add as Array<Record<string, unknown>>,
                };
                if (add.length > 0) {
                  const lead = b.lead_name ? [String(b.lead_name)] : [];
                  const names = add
                    .map((t: Record<string, unknown>) => (t?.name ? String(t.name) : ""))
                    .filter(Boolean);
                  gm[gid] = [...lead, ...names].join(", ");
                }
              }
            }
            lookupCache.member = m;
            lookupCache.groupMembers = gm;
            lookupCache.groupLeaders = gl;
            setMemberMap(m);
            setGroupMembersMap(gm);
            setGroupLeadersMap(gl);
          }
        }),
      ];
      if (table === "bookings") {
        // A failed sheets load mustn't hide the bookings.
        tasks.push(bookingSheets.list().then(updateSheets).catch((e) => toast.error(`Booking sheets: ${e instanceof Error ? e.message : "failed to load"}`)));
      }
      if (needsTripLookup && (force || !lookupCache.trip)) {
        tasks.push(adminApi.list<Row>("trips", { limit: 1000 }).then((ts) => {
          const m: Record<string, string> = {};
          const info: Record<string, TripInfo> = {};
          for (const t of ts) {
            m[String(t.id)] = String(t.code ?? t.name ?? t.id);
            info[String(t.id)] = { name: String(t.name ?? t.code ?? ""), code: String(t.code ?? ""), slug: String(t.slug ?? ""), days: Number(t.days) || 1 };
          }
          lookupCache.trip = m;
          lookupCache.tripInfo = info;
          setTripMap(m);
          setTripInfo(info);
        }));
      }
      if (needsDepartureLookup && (force || !lookupCache.departure)) {
        tasks.push(adminApi.list<Row>("departures", { limit: 2000 }).then((ds) => {
          const m: Record<string, string> = {};
          const dates: Record<string, string> = {};
          for (const d of ds) {
            m[String(d.id)] = String(d.departure_code ?? d.departure_date ?? d.id);
            if (d.departure_date) dates[String(d.id)] = String(d.departure_date).slice(0, 10);
          }
          lookupCache.departure = m;
          lookupCache.depDate = dates;
          setDepartureMap(m);
          setDepDates(dates);
        }));
      }
      if (needsDiscountLookup && (force || !lookupCache.discount)) {
        tasks.push(adminApi.list<Row>("discount_codes", { limit: 1000 }).then((ds) => {
          const m: Record<string, string> = {};
          for (const d of ds) m[String(d.id)] = String(d.code ?? d.id);
          lookupCache.discount = m;
          setDiscountMap(m);
        }));
      }
      await Promise.all(tasks);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }


  const ctx: LookupCtx = useMemo(
    () => ({ trip: tripMap, departure: departureMap, discount: discountMap, member: memberMap, groupMembers: groupMembersMap, groupLeaders: groupLeadersMap }),
    [tripMap, departureMap, discountMap, memberMap, groupMembersMap, groupLeadersMap],
  );

  useEffect(() => {
    // Show cached data instantly; only fetch if no cache yet for this table
    if (tableCache[table]) {
      setRows(tableCache[table]!);
      setLoading(false);
      // Still fetch lookups if missing (no spinner)
      if (
        (needsTripLookup && !lookupCache.trip) ||
        (needsDepartureLookup && !lookupCache.departure) ||
        (needsDiscountLookup && !lookupCache.discount)
      ) {
        reload(false);
      }
    } else {
      reload(true);
    }
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [table, refreshKey]);


  const filtered = useMemo(() => {
    if (!search) return rows;
    const s = search.toLowerCase();
    return rows.filter((r) => JSON.stringify(r).toLowerCase().includes(s));
  }, [rows, search]);

  // Bookings draw their own grouped view (BookingsList); every other table lists its rows as loaded.
  const displayRows = filtered;



  const bookingFilters: BookingFilters = { trip: bTrip, from: bFrom, to: bTo, status: bStatus, search };
  const allBookings = useMemo(
    () => (table === "bookings" ? buildBookings(rows, tripInfo, depDates, todayISO()) : []),
    [table, rows, tripInfo, depDates],
  );
  const shownBookings = useMemo(
    () => filterBookings(allBookings, bookingFilters),
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
    [allBookings, bTrip, bFrom, bTo, bStatus, search],
  );
  const statusCounts = useMemo(() => ({
    Confirmed: allBookings.filter((b) => !b.cancelled).length,
    Cancelled: allBookings.filter((b) => b.cancelled).length,
  }), [allBookings]);

  function setBookingEmail(b: Booking, email: string) {
    const ids = new Set(b.all.map((r) => String(r.id)));
    const next = rows.map((r) => (ids.has(String(r.id)) ? { ...r, lead_email: email } : r));
    tableCache[table] = next;
    setRows(next);
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this row?")) return;
    try {
      await adminApi.remove(table, id);
      toast.success("Deleted");
      reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Delete failed");
    }
  }

  function exportCsv() {
    const headers = csvCols.map((c) => c.label);
    const lines = [headers.join(",")];
    const csvRows = table === "bookings" ? shownBookings.flatMap((b) => b.all) : filtered;
    for (const r of csvRows) {
      lines.push(csvCols.map((c) => {

        let v: unknown = c.compute ? c.compute(r, ctx) : r[c.key];
        if (c.lookup === "trip" && v) v = tripMap[String(v)] ?? v;
        else if (c.lookup === "departure" && v) v = departureMap[String(v)] ?? v;
        else if (c.lookup === "discount" && v) v = discountMap[String(v)] ?? v;
        const s = renderCell(v, c);
        return `"${s.replace(/"/g, '""')}"`;
      }).join(","));
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${table}.csv`; a.click();
    URL.revokeObjectURL(url);
  }


  const canCreate = table !== "bookings";

  return (
    <div className="border-[2px] border-mm-black bg-mm-bone">
      <div className="flex flex-wrap items-center gap-2 border-b-[2px] border-mm-black p-3">
        <Input
          placeholder="Search…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-9 max-w-xs rounded-none border-[2px] border-mm-black bg-mm-paper"
        />
        {table === "bookings" ? (
          <span className="text-xs text-mm-black/60">
            {shownBookings.length} booking{shownBookings.length === 1 ? "" : "s"} · {shownBookings.reduce((n, b) => n + b.guests, 0)} guests
          </span>
        ) : (
          <span className="text-xs text-mm-black/60">{filtered.length} row{filtered.length === 1 ? "" : "s"}</span>
        )}
        <div className="ml-auto flex gap-2">
          <Button variant="outline" onClick={exportCsv} className="rounded-none border-[2px] border-mm-black">
            EXPORT CSV
          </Button>
          <Button variant="outline" onClick={() => reload(true)} className="rounded-none border-[2px] border-mm-black">
            REFRESH
          </Button>
          {table === "bookings" && (
            <>
              <Button
                variant="outline"
                onClick={() => setKlaviyoOpen(true)}
                className="rounded-none border-[2px] border-mm-black"
              >
                QUEUE REMINDER
              </Button>
              <Button
                onClick={() => setCompOpen(true)}
                className="rounded-none border-[2px] border-mm-black bg-mm-lime text-mm-black hover:bg-mm-lime"
              >
                + ADD COMP
              </Button>
            </>
          )}
          {table === "departures" && (
            <Button
              onClick={() => setRunDateOpen(true)}
              className="rounded-none border-[2px] border-mm-black bg-mm-lime text-mm-black hover:bg-mm-lime"
            >
              + ADD RUN DATE
            </Button>
          )}
          {canCreate && (
            <Button
              onClick={() => setCreating(true)}
              className="rounded-none border-[2px] border-mm-black bg-mm-pink text-mm-bone hover:bg-mm-pink"
            >
              + NEW
            </Button>
          )}
        </div>
      </div>


      {table === "bookings" ? (
        <>
          <div className="flex flex-wrap items-end gap-3 border-b-[2px] border-mm-black bg-mm-paper p-3">
            <label className="flex flex-col gap-1">
              <span className="font-sticker text-[10px] tracking-[0.1em]">TRIP</span>
              <select value={bTrip} onChange={(e) => setBTrip(e.target.value)} className="h-9 border-[2px] border-mm-black bg-mm-bone px-2 text-sm">
                <option value="">All trips</option>
                {Object.entries(tripInfo).sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([id, t]) => (
                  <option key={id} value={id}>{t.name}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-sticker text-[10px] tracking-[0.1em]">DEPARTS FROM</span>
              <input type="date" value={bFrom} onChange={(e) => setBFrom(e.target.value)} className="h-9 border-[2px] border-mm-black bg-mm-bone px-2 text-sm" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-sticker text-[10px] tracking-[0.1em]">TO</span>
              <input type="date" value={bTo} min={bFrom || undefined} onChange={(e) => setBTo(e.target.value)} className="h-9 border-[2px] border-mm-black bg-mm-bone px-2 text-sm" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-sticker text-[10px] tracking-[0.1em]">STATUS</span>
              <select value={bStatus} onChange={(e) => setBStatus(e.target.value as StatusFilter)} className="h-9 border-[2px] border-mm-black bg-mm-bone px-2 text-sm">
                <option value="Confirmed">Confirmed ({statusCounts.Confirmed})</option>
                <option value="Cancelled">Cancelled ({statusCounts.Cancelled})</option>
                <option value="all">All ({statusCounts.Confirmed + statusCounts.Cancelled})</option>
              </select>
            </label>
            {(bTrip || bFrom || bTo || bStatus !== "Confirmed") && (
              <button onClick={() => { setBTrip(""); setBFrom(""); setBTo(""); setBStatus("Confirmed"); }} className="h-9 text-xs font-bold underline">
                Clear filters
              </button>
            )}
          </div>
          <BookingsList
            loading={loading}
            bookings={shownBookings}
            ctx={ctx}
            discountMap={discountMap}
            departureMap={departureMap}
            sheetsByRef={sheetsByRef}
            onSheets={setSheetsFor}
            onItinerary={(r) => setItineraryFor(leadRowOf(r))}
            onJourney={(r) => setJourneyFor(leadRowOf(r))}
            onCancel={(r) => setCancelFor(leadRowOf(r))}
            onEmailSaved={setBookingEmail}
          />
        </>
      ) : (
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-mm-paper">
            <tr>
              {visibleCols.map((c) => (
                <th key={c.key} className="border-b border-mm-black/30 px-3 py-2 text-left font-sticker text-[10px] tracking-[0.1em]">
                  {c.tooltip ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="cursor-help underline decoration-mm-black/30 decoration-dotted underline-offset-2">
                          {c.label}
                        </span>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="max-w-xs bg-mm-black text-mm-bone border-mm-black">
                        <p className="text-xs">{c.tooltip}</p>
                      </TooltipContent>
                    </Tooltip>
                  ) : c.label}
                </th>
              ))}
              <th className="border-b border-mm-black/30 px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={visibleCols.length + 1} className="p-6 text-center text-mm-black/60">Loading…</td></tr>
            ) : displayRows.length === 0 ? (
              <tr><td colSpan={visibleCols.length + 1} className="p-6 text-center text-mm-black/60">No rows.</td></tr>
            ) : displayRows.map((r) => (
              <tr key={String(r.id)} className="border-b border-mm-black/10 hover:bg-mm-paper/50">
                {visibleCols.map((c) => {
                  const raw = c.compute ? c.compute(r, ctx) : r[c.key];
                  let val: unknown = raw;
                  if (c.lookup === "trip" && raw) val = tripMap[String(raw)] ?? raw;
                  else if (c.lookup === "departure" && raw) val = departureMap[String(raw)] ?? raw;
                  else if (c.lookup === "discount" && raw) val = discountMap[String(raw)] ?? raw;
                  const display = renderCell(val, c);
                  return (
                    <td key={c.key} className="max-w-[240px] truncate px-3 py-2 align-top" title={typeof val === "string" ? val : (display || undefined)}>
                      {display}
                    </td>
                  );
                })}
                <td className="px-3 py-2 text-right">
                  <button onClick={() => setEditing(r)} className="mr-3 underline">edit</button>
                  <button onClick={() => handleDelete(String(r.id))} className="text-red-600 underline">del</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}



      {(editing || creating) && (
        <RowEditor
          table={table}
          row={editing ?? {}}
          isNew={creating}
          siblings={editing && table === "bookings" && editing.booking_ref ? rows.filter((x) => x.booking_ref === editing.booking_ref && x.id !== editing.id) : []}
          onClose={() => { setEditing(null); setCreating(false); }}
          onSaved={() => { setEditing(null); setCreating(false); reload(); }}
        />
      )}

      {sheetsFor && (
        <BookingSheetsDialog
          booking={sheetsFor}
          sheets={sheetsByRef[String(sheetsFor.booking_ref)] ?? []}
          onAdded={(sh) => updateSheets([sh, ...sheets])}
          onRemoved={(id) => updateSheets(sheets.filter((x) => x.id !== id))}
          onClose={() => setSheetsFor(null)}
        />
      )}

      {itineraryFor && (
        <BookingItineraryDialog
          booking={itineraryFor}
          names={(() => {
            const gid = itineraryFor.group_id ? String(itineraryFor.group_id) : "";
            return (gid && groupMembersMap[gid]) || String(itineraryFor.lead_name ?? "");
          })()}
          onClose={() => setItineraryFor(null)}
        />
      )}

      {journeyFor && (
        <BookingJourney lead={journeyFor} allBookings={rows} onClose={() => setJourneyFor(null)} />
      )}

      {cancelFor && (
        <CancelBookingDialog row={cancelFor} onClose={() => setCancelFor(null)} onDone={() => { setCancelFor(null); reload(true); }} />
      )}

      {klaviyoOpen && (
        <TestKlaviyoDialog onClose={() => setKlaviyoOpen(false)} />
      )}
      {compOpen && (
        <CompBookingDialog
          onClose={() => setCompOpen(false)}
          onSaved={() => { setCompOpen(false); reload(true); }}
        />
      )}

      {runDateOpen && (
        <AddRunDateDialog
          onClose={() => setRunDateOpen(false)}
          onSaved={() => { setRunDateOpen(false); reload(true); }}
        />
      )}
    </div>
  );
}

/* Bookings (admin brief, 19 Dec 2026): one line per booking, grouped by how close the departure is.
   The detail columns sit behind "View more details", the money behind "View payment details". */
function BookingsList({ loading, bookings, ctx, discountMap, departureMap, sheetsByRef, onSheets, onItinerary, onJourney, onCancel, onEmailSaved }: {
  loading: boolean;
  bookings: Booking[];
  ctx: LookupCtx;
  discountMap: Record<string, string>;
  departureMap: Record<string, string>;
  sheetsByRef: Record<string, BookingSheet[]>;
  onSheets: (r: Row) => void;
  onItinerary: (r: Row) => void;
  onJourney: (r: Row) => void;
  onCancel: (r: Row) => void;
  onEmailSaved: (b: Booking, email: string) => void;
}) {
  const [open, setOpen] = useState<Record<string, "more" | "pay" | undefined>>({});
  const [closedSections, setClosedSections] = useState<Record<string, boolean>>({});
  const sections = useMemo(() => sectionBookings(bookings), [bookings]);
  const today = todayISO();

  if (loading && bookings.length === 0) return <p className="p-6 text-center text-sm text-mm-black/60">Loading…</p>;
  if (sections.length === 0) return <p className="p-6 text-center text-sm text-mm-black/60">No bookings match these filters.</p>;

  const toggle = (key: string, panel: "more" | "pay") => setOpen((s) => ({ ...s, [key]: s[key] === panel ? undefined : panel }));
  const th = "border-b border-mm-black/30 px-2 py-2 text-left font-sticker text-[10px] tracking-[0.1em]";

  return (
    <div>
      {sections.map((sec) => {
        const closed = closedSections[sec.phase] ?? !sec.startOpen;
        const guests = sec.items.reduce((n, b) => n + b.guests, 0);
        return (
          <section key={sec.phase} className="border-b-[2px] border-mm-black last:border-b-0">
            <button
              onClick={() => setClosedSections((s) => ({ ...s, [sec.phase]: !closed }))}
              aria-expanded={!closed}
              className="flex w-full items-center gap-2 bg-mm-black px-3 py-2 text-left text-mm-bone"
            >
              {closed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
              <span className="font-sticker text-[11px] tracking-[0.15em]">{sec.label.toUpperCase()}</span>
              <span className="text-xs text-mm-bone/70">{sec.items.length} booking{sec.items.length === 1 ? "" : "s"} · {guests} guest{guests === 1 ? "" : "s"}</span>
            </button>
            {!closed && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-mm-paper">
                    <tr>
                      <th className={th}>BOOKING</th>
                      <th className={th}>TRIP</th>
                      <th className={th}>DEPARTURE</th>
                      <th className={th}>BOOKING TYPE</th>
                      <th className={th}>GUEST EMAIL</th>
                      <th className={th} />
                    </tr>
                  </thead>
                  <tbody>
                    {sec.items.map((b) => (
                      <BookingLine
                        key={b.key}
                        b={b}
                        today={today}
                        panel={open[b.key]}
                        ctx={ctx}
                        discountMap={discountMap}
                        departureMap={departureMap}
                        sheets={sheetsByRef[String(b.lead.booking_ref ?? "")] ?? []}
                        onToggle={(p) => toggle(b.key, p)}
                        onSheets={onSheets}
                        onItinerary={onItinerary}
                        onJourney={onJourney}
                        onCancel={onCancel}
                        onEmailSaved={onEmailSaved}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function BookingLine({ b, today, panel, ctx, discountMap, departureMap, sheets, onToggle, onSheets, onItinerary, onJourney, onCancel, onEmailSaved }: {
  b: Booking;
  today: string;
  panel: "more" | "pay" | undefined;
  ctx: LookupCtx;
  discountMap: Record<string, string>;
  departureMap: Record<string, string>;
  sheets: BookingSheet[];
  onToggle: (p: "more" | "pay") => void;
  onSheets: (r: Row) => void;
  onItinerary: (r: Row) => void;
  onJourney: (r: Row) => void;
  onCancel: (r: Row) => void;
  onEmailSaved: (b: Booking, email: string) => void;
}) {
  const r = b.lead;
  const ref = String(r.booking_ref ?? r.group_id ?? String(r.id ?? "").slice(0, 8).toUpperCase());
  const days = b.trip?.days ?? 0;
  const btn = "whitespace-nowrap border-[2px] border-mm-black px-1.5 py-1 font-sticker text-[9px] tracking-[0.06em]";
  const sheetLabel = sheets.length ? `${sheets.length} booking sheet link${sheets.length === 1 ? "" : "s"} attached` : "Attach the booking sheet's Google Drive link";
  return (
    <>
      <tr className={`border-b border-mm-black/10 align-top hover:bg-mm-paper/50 ${b.cancelled ? "bg-mm-black/5 text-mm-black/60" : ""}`}>
        <td className="px-2 py-2">
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            {r.booking_ref ? (
              <button
                onClick={() => onSheets(r)}
                className={`inline-flex items-center gap-0.5 rounded-sm border-[1.5px] border-mm-black px-1 py-0.5 font-sticker text-[9px] leading-none ${sheets.length ? "bg-mm-lime" : "bg-mm-bone"} text-mm-black hover:bg-mm-pink hover:text-mm-bone`}
                title={sheetLabel}
                aria-label={sheetLabel}
              >
                <Paperclip size={12} className="shrink-0" />
                {sheets.length > 0 && <span>{sheets.length}</span>}
              </button>
            ) : null}
            <button
              onClick={() => onItinerary(r)}
              className="inline-flex items-center rounded-sm border-[1.5px] border-mm-black bg-mm-bone px-1 py-0.5 leading-none text-mm-black hover:bg-mm-pink hover:text-mm-bone"
              title="Day-by-day itinerary, to copy into the group chat"
              aria-label={`Day-by-day itinerary for ${ref}`}
            >
              <CalendarDays size={12} className="shrink-0" />
            </button>
            <span className="font-bold">{ref}</span>
            {b.cancelled && <span className="rounded-sm bg-red-600 px-1.5 py-0.5 font-sticker text-[9px] tracking-[0.1em] text-white">CANCELLED</span>}
          </div>
        </td>
        <td className="px-2 py-2">
          <div>{b.trip?.name ?? "Unknown trip"}</div>
          {days > 0 && <div className="text-xs text-mm-black/60">{days} days</div>}
        </td>
        <td className="whitespace-nowrap px-2 py-2">
          <div>{b.date ? niceDate(b.date) : "Not set"}</div>
          {b.date && <div className="text-xs text-mm-black/60">{whenLabel(b.date, days, today)}</div>}
        </td>
        <td className="px-2 py-2">
          <span className="whitespace-nowrap">{String(r.booking_type ?? "")}</span>
          {b.guests > 1 && <span className="ml-1.5 inline-block whitespace-nowrap rounded-sm bg-mm-pink px-1.5 py-0.5 font-sticker text-[9px] tracking-[0.1em] text-mm-bone">{b.guests} GUESTS</span>}
        </td>
        <td className="px-2 py-2"><GuestEmailCell b={b} onSaved={onEmailSaved} /></td>
        <td className="px-2 py-2">
          <div className="ml-auto grid w-[244px] grid-cols-2 gap-1">
            <button onClick={() => onToggle("more")} aria-expanded={panel === "more"} title="View more details" className={`${btn} ${panel === "more" ? "bg-mm-black text-mm-bone" : "bg-mm-bone"}`}>MORE DETAILS</button>
            <button onClick={() => onToggle("pay")} aria-expanded={panel === "pay"} title="View payment details" className={`${btn} ${panel === "pay" ? "bg-mm-black text-mm-bone" : "bg-mm-bone"}`}>PAYMENT DETAILS</button>
            <button onClick={() => onJourney(r)} className={`${btn} bg-mm-bone`}>JOURNEY</button>
            {!b.cancelled && <button onClick={() => onCancel(r)} className={`${btn} bg-mm-pink text-mm-bone hover:bg-mm-black`}>CANCEL BOOKING</button>}
          </div>
        </td>
      </tr>
      {panel && (
        <tr className="border-b border-mm-black/10 bg-mm-paper">
          <td colSpan={6} className="px-3 py-3">
            {panel === "more" ? <BookingMore b={b} ctx={ctx} departureMap={departureMap} /> : <BookingPayment b={b} discountMap={discountMap} />}
          </td>
        </tr>
      )}
    </>
  );
}

function Facts({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">
      {items.map(([k, v]) => (
        <div key={k}>
          <dt className="font-sticker text-[9px] tracking-[0.1em] text-mm-black/60">{k.toUpperCase()}</dt>
          <dd className="text-sm">{v === "" || v == null ? <span className="text-mm-black/40">None</span> : v}</dd>
        </div>
      ))}
    </dl>
  );
}

function colValue(key: string, r: Row, ctx: LookupCtx): unknown {
  const c = COLUMNS.bookings.find((x) => x.key === key);
  return c?.compute ? c.compute(r, ctx) : r[key];
}

function BookingMore({ b, ctx, departureMap }: { b: Booking; ctx: LookupCtx; departureMap: Record<string, string> }) {
  const r = b.lead;
  const members = String(colValue("group_members", r, ctx) ?? "");
  const purchased = r.created_at ? new Date(String(r.created_at)) : null;
  return (
    <Facts items={[
      ["Lead name", String(r.lead_name ?? "")],
      ["Travelling", String(colValue("traveller_mode", r, ctx) ?? "")],
      ["WhatsApp", r.whatsapp_opt_in ? "Yes, keep me posted" : "No"],
      ["Group size", String(b.guests)],
      ["Group members", members],
      ["Purchased", purchased && !isNaN(purchased.getTime()) ? purchased.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : ""],
      ["Phone", String(r.lead_phone ?? "")],
      ["Country", String(r.lead_country ?? "")],
      ["Age", r.lead_age == null ? "" : String(r.lead_age)],
      ["Source", String(r.lead_source ?? "")],
      ["Staff rec", String(r.staff_recommendation ?? "")],
      ["Departure code", departureMap[String(r.departure_id ?? "")] ?? ""],
    ]} />
  );
}

const BALANCE_STATUS: Record<string, string> = {
  scheduled: "Scheduled to charge the saved card",
  charged: "Charged",
  failed: "Failed",
  manual: "Guest pays by link",
  processing: "Charging now",
  cancelled: "Stopped",
};

function BookingPayment({ b, discountMap }: { b: Booking; discountMap: Record<string, string> }) {
  const r = b.lead;
  const m = bookingMoney(b);
  const code = r.discount_code_id ? discountMap[String(r.discount_code_id)] ?? "" : "";
  const st = String(r.balance_status ?? "");
  const charge = st === "failed"
    ? `Failed${r.balance_last_error ? `: ${String(r.balance_last_error)}` : ""}`
    : BALANCE_STATUS[st] ?? (st ? st.charAt(0).toUpperCase() + st.slice(1) : "");
  const cust = String(r.stripe_customer_id ?? "");
  const perSpot = b.all.length > 1 ? ` (${b.all.length} spots)` : "";
  return (
    <div>
      <Facts items={[
        ["Payment type", String(r.payment_type ?? "")],
        ["Price" + perSpot, m.original > m.price ? <><s className="text-mm-black/50">{money(m.original)}</s> {money(m.price)}</> : money(m.price)],
        ["Paid", money(m.paid)],
        ["Still to pay", m.due > 0 ? `${money(m.due)}${r.balance_due_date ? `, due ${niceDate(String(r.balance_due_date))}` : ""}` : "Nothing, paid in full"],
        ["Balance charge", m.due > 0 || st ? charge : ""],
        ["Discount code", code ? `${code}${m.discount > 0 ? ` (${money(m.discount)} off)` : ""}` : ""],
        ["Card on file", r.stripe_payment_method_id ? "Yes" : "No"],
        ["Stripe customer ID", cust ? (
          <button
            onClick={() => { navigator.clipboard.writeText(cust); toast.success("Copied customer ID"); }}
            className="inline-flex items-center gap-1.5 font-mono text-xs hover:text-mm-pink"
            title="Copy customer ID"
            aria-label="Copy Stripe customer ID"
          >
            <span>{cust}</span><Copy size={14} className="shrink-0" />
          </button>
        ) : ""],
      ]} />
      {b.cancelled && <RefundLine row={r} />}
    </div>
  );
}

/** The guest email, editable in place (admin brief, 19 Dec 2026). Saves on every row of the booking. */
function GuestEmailCell({ b, onSaved }: { b: Booking; onSaved: (b: Booking, email: string) => void }) {
  const current = String(b.lead.lead_email ?? "");
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(current);
  const [saving, setSaving] = useState(false);

  async function save() {
    const email = value.trim().toLowerCase();
    if (email === current) { setEditing(false); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { toast.error("That doesn't look like an email address"); return; }
    setSaving(true);
    try {
      const res = await adminApi.setBookingEmail(String(b.lead.id), email);
      onSaved(b, res.email);
      toast.success(`Guest email updated${res.rows > 1 ? ` on all ${res.rows} spots` : ""}`);
      setEditing(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the email");
    } finally {
      setSaving(false);
    }
  }

  if (!editing) {
    return (
      <div className="flex items-center gap-1.5">
        <span className="max-w-[170px] truncate" title={current}>{current || <span className="text-mm-black/40">No email</span>}</span>
        <button onClick={() => { setValue(current); setEditing(true); }} className="shrink-0 text-mm-black/60 hover:text-mm-pink" title="Edit guest email" aria-label={`Edit guest email for ${String(b.lead.booking_ref ?? "this booking")}`}>
          <Pencil size={13} />
        </button>
      </div>
    );
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} className="flex items-center gap-1.5">
      <Input
        type="email"
        value={value}
        autoFocus
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Escape") setEditing(false); }}
        className="h-8 w-56 rounded-none border-[2px] border-mm-black bg-mm-bone text-sm"
        aria-label="Guest email"
      />
      <Button type="submit" disabled={saving} className="h-8 rounded-none border-[2px] border-mm-black bg-mm-lime px-2 font-sticker text-[9px] text-mm-black hover:bg-mm-lime">{saving ? "SAVING…" : "SAVE"}</Button>
      <button type="button" onClick={() => setEditing(false)} className="text-xs underline">Cancel</button>
    </form>
  );
}

/* Departures (admin brief, 19 Dec 2026): a calendar. Clicking a departure edits, deletes or re-prices it. */
function DeparturesTab({ refreshKey }: { refreshKey: number }) {
  const [runDateOpen, setRunDateOpen] = useState(false);
  const [bump, setBump] = useState(0);
  return (
    <>
      <DeparturesCalendar
        refreshKey={refreshKey + bump}
        toolbar={(
          <Button onClick={() => setRunDateOpen(true)} className="rounded-none border-[2px] border-mm-black bg-mm-lime text-mm-black hover:bg-mm-lime">
            + ADD RUN DATE
          </Button>
        )}
      />
      {runDateOpen && (
        <AddRunDateDialog onClose={() => setRunDateOpen(false)} onSaved={() => { setRunDateOpen(false); delete tableCache.departures; setBump((n) => n + 1); }} />
      )}
    </>
  );
}

/* Trips (admin brief, 19 Dec 2026): a square per trip with its header photo. The photo opens the trip's
   page on the site; EDIT keeps the old row editor for price, active and the rest. */
function TripsGrid({ refreshKey }: { refreshKey: number }) {
  const [trips, setTrips] = useState<Row[]>(() => tableCache.trips ?? []);
  const [loading, setLoading] = useState(() => !tableCache.trips);
  const [editing, setEditing] = useState<Row | null>(null);
  const [creating, setCreating] = useState(false);

  async function load() {
    try {
      const rows = await adminApi.list<Row>("trips", { orderBy: "created_at", ascending: true, limit: 1000 });
      tableCache.trips = rows;
      setTrips(rows);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't load the trips");
    } finally {
      setLoading(false);
    }
  }
  /* eslint-disable-next-line react-hooks/exhaustive-deps */
  useEffect(() => { load(); }, [refreshKey]);

  const sorted = [...trips].sort((a, b) => (a.active === b.active ? String(a.name ?? "").localeCompare(String(b.name ?? "")) : a.active ? -1 : 1));
  return (
    <div className="border-[2px] border-mm-black bg-mm-bone">
      <div className="flex flex-wrap items-center gap-2 border-b-[2px] border-mm-black p-3">
        <span className="text-xs text-mm-black/60">{trips.length} trip{trips.length === 1 ? "" : "s"} · click a photo to open the trip page</span>
        <div className="ml-auto flex gap-2">
          <Button variant="outline" onClick={() => load()} className="rounded-none border-[2px] border-mm-black">REFRESH</Button>
          <Button onClick={() => setCreating(true)} className="rounded-none border-[2px] border-mm-black bg-mm-pink text-mm-bone hover:bg-mm-pink">+ NEW</Button>
        </div>
      </div>
      {loading && trips.length === 0 ? (
        <p className="p-6 text-center text-sm text-mm-black/60">Loading…</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 p-3 sm:grid-cols-3 lg:grid-cols-4">
          {sorted.map((t) => {
            const slug = String(t.slug ?? "");
            const hero = TRIP_HEROES[slug];
            const href = `${BASE_PATH}/${slug}`;
            return (
              <div key={String(t.id)} className={`flex flex-col border-[2px] border-mm-black bg-mm-paper ${t.active ? "" : "opacity-60"}`}>
                <a href={href} target="_blank" rel="noreferrer" className="group relative block aspect-square overflow-hidden bg-mm-black" title={`Open ${String(t.name ?? slug)} on the site`}>
                  {hero ? (
                    <img src={hero} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center font-display text-3xl text-mm-bone">{String(t.code ?? "")}</span>
                  )}
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-mm-black/85 to-transparent p-3 pt-10">
                    <span className="block font-display text-lg leading-tight text-mm-bone">{String(t.name ?? slug)}</span>
                    <span className="mt-1 flex items-center gap-1 font-sticker text-[9px] tracking-[0.1em] text-mm-bone/80">
                      {String(t.code ?? "")} · {Number(t.days) || "?"} DAYS <ExternalLink size={10} />
                    </span>
                  </span>
                  <span className={`absolute left-2 top-2 border-[1.5px] border-mm-black px-1.5 py-0.5 font-sticker text-[9px] tracking-[0.1em] ${t.active ? "bg-mm-lime text-mm-black" : "bg-mm-bone text-mm-black"}`}>
                    {t.active ? "LIVE" : "HIDDEN"}
                  </span>
                </a>
                <div className="flex items-center justify-between gap-2 p-2 text-xs">
                  <span>Default price {t.default_price != null ? money(Number(t.default_price)) : "not set"}</span>
                  <button onClick={() => setEditing(t)} className="font-sticker text-[9px] tracking-[0.1em] underline">EDIT</button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {(editing || creating) && (
        <RowEditor
          table="trips"
          row={editing ?? {}}
          isNew={creating}
          onClose={() => { setEditing(null); setCreating(false); }}
          onSaved={() => { setEditing(null); setCreating(false); load(); }}
        />
      )}
    </div>
  );
}

/* Discounts and Creators (admin brief, 19 Dec 2026): one panel. Creator revenue on top, a short form for a
   new code, and every code behind a dropdown. The trip and month JSON fields are gone: every code in use is
   "All" trips and no code limits months, so new codes are saved that way and old ones keep what they have. */
function DiscountsCreators({ refreshKey }: { refreshKey: number }) {
  const [codes, setCodes] = useState<Row[]>(() => tableCache.discount_codes ?? []);
  const [loading, setLoading] = useState(() => !tableCache.discount_codes);
  const [codesOpen, setCodesOpen] = useState(false);
  const [kind, setKind] = useState<"" | "creator" | "discount">("");
  const [search, setSearch] = useState("");
  const [form, setForm] = useState<{ row: Row | null } | null>(null);

  async function load() {
    try {
      const r = await adminApi.list<Row>("discount_codes", { orderBy: "created_at", ascending: false, limit: 2000 });
      tableCache.discount_codes = r;
      setCodes(r);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't load the codes");
    } finally {
      setLoading(false);
    }
  }
  /* eslint-disable-next-line react-hooks/exhaustive-deps */
  useEffect(() => { load(); }, [refreshKey]);

  const shown = useMemo(() => {
    const s = search.trim().toLowerCase();
    return codes.filter((c) => {
      if (kind === "creator" && !c.is_creator) return false;
      if (kind === "discount" && c.is_creator) return false;
      return !s || `${c.code} ${c.creator_name ?? ""}`.toLowerCase().includes(s);
    });
  }, [codes, kind, search]);
  const creators = codes.filter((c) => c.is_creator).length;

  async function remove(r: Row) {
    if (!confirm(`Delete the code ${String(r.code)}? Bookings that used it keep their discount.`)) return;
    try {
      await adminApi.remove("discount_codes", String(r.id));
      toast.success("Code deleted");
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Delete failed");
    }
  }

  const th = "border-b border-mm-black/30 px-3 py-2 text-left font-sticker text-[10px] tracking-[0.1em]";
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 border-[2px] border-mm-black bg-mm-bone p-3">
        <span className="font-sticker text-[11px] tracking-[0.15em]">DISCOUNTS + CREATORS</span>
        <span className="text-xs text-mm-black/60">{codes.length} codes · {creators} creator · {codes.length - creators} discount</span>
        <Button onClick={() => setForm({ row: null })} className="ml-auto rounded-none border-[2px] border-mm-black bg-mm-pink text-mm-bone hover:bg-mm-pink">+ NEW CODE</Button>
      </div>

      <div className="border-[2px] border-mm-black bg-mm-bone">
        <button onClick={() => setCodesOpen((o) => !o)} aria-expanded={codesOpen} className="flex w-full items-center gap-2 bg-mm-black px-3 py-2 text-left text-mm-bone">
          {codesOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          <span className="font-sticker text-[11px] tracking-[0.15em]">ALL CODES</span>
          <span className="text-xs text-mm-bone/70">{codes.length}</span>
        </button>
        {codesOpen && (
          <>
            <div className="flex flex-wrap items-center gap-2 border-b-[2px] border-mm-black p-3">
              <Input placeholder="Search code or creator…" value={search} onChange={(e) => setSearch(e.target.value)} className="h-9 max-w-xs rounded-none border-[2px] border-mm-black bg-mm-paper" />
              <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} aria-label="Kind of code" className="h-9 border-[2px] border-mm-black bg-mm-paper px-2 text-sm">
                <option value="">All codes</option>
                <option value="creator">Creator codes</option>
                <option value="discount">Discount codes</option>
              </select>
              <span className="text-xs text-mm-black/60">{shown.length} shown</span>
            </div>
            <div className="max-h-[480px] overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-mm-paper">
                  <tr>
                    <th className={th}>CODE</th><th className={th}>WHAT IT DOES</th><th className={th}>USED</th><th className={th}>EXPIRES</th><th className={th}>ACTIVE</th><th className={th} />
                  </tr>
                </thead>
                <tbody>
                  {loading && codes.length === 0 ? (
                    <tr><td colSpan={6} className="p-6 text-center text-mm-black/60">Loading…</td></tr>
                  ) : shown.slice(0, 300).map((c) => (
                    <tr key={String(c.id)} className="border-b border-mm-black/10 hover:bg-mm-paper/50">
                      <td className="px-3 py-2 font-bold">{String(c.code)}</td>
                      <td className="px-3 py-2">
                        {c.is_creator
                          ? `Creator: ${String(c.creator_name || "unnamed")} (${money(Number(c.commission_7day ?? 0))} per 7-day, ${money(Number(c.commission_12day ?? 0))} per 12+ day)`
                          : c.discount_type === "percent" ? `${Number(c.discount_amount)}% off${c.stackable ? ", stackable" : ""}` : `${money(Number(c.discount_amount ?? 0))} off${c.stackable ? ", stackable" : ""}`}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">{Number(c.used_count ?? 0)}{c.usage_limit != null ? ` / ${Number(c.usage_limit)}` : ""}</td>
                      <td className="whitespace-nowrap px-3 py-2">{c.expiry_date ? niceDate(String(c.expiry_date)) : ""}</td>
                      <td className="px-3 py-2">{c.active ? "Yes" : "No"}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-right">
                        <button onClick={() => setForm({ row: c })} className="mr-3 underline">edit</button>
                        <button onClick={() => remove(c)} className="text-red-600 underline">del</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {shown.length > 300 && <p className="p-3 text-xs text-mm-black/60">Showing the newest 300. Search to find the rest.</p>}
            </div>
          </>
        )}
      </div>

      <CreatorRevenue refreshKey={refreshKey} />

      {form && <CodeDialog row={form.row} onClose={() => setForm(null)} onSaved={() => { setForm(null); load(); }} />}
    </div>
  );
}

function CodeDialog({ row, onClose, onSaved }: { row: Row | null; onClose: () => void; onSaved: () => void }) {
  const isNew = !row;
  const [f, setF] = useState<CodeForm>(() => (row ? codeFormFrom(row) : EMPTY_CODE));
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof CodeForm>(k: K, v: CodeForm[K]) => setF((x) => ({ ...x, [k]: v }));

  async function save() {
    const { values, problem } = codeValues(f, isNew);
    if (problem || !values) { toast.error(problem ?? "Check the form"); return; }
    setSaving(true);
    try {
      if (isNew) await adminApi.create("discount_codes", values);
      else await adminApi.update("discount_codes", String(row!.id), values);
      toast.success(isNew ? `Code ${String(values.code)} created` : "Code saved");
      onSaved();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Save failed";
      toast.error(/duplicate|unique/i.test(msg) ? "That code already exists" : msg);
    } finally {
      setSaving(false);
    }
  }

  const field = "h-9 w-full rounded-none border-[2px] border-mm-black bg-mm-bone text-sm";
  const label = "font-sticker text-[10px] tracking-[0.1em]";
  const kinds: { id: CodeKind; title: string; text: string }[] = [
    { id: "fixed", title: "$ off", text: "Takes a dollar amount off each spot." },
    { id: "percent", title: "% off", text: "Takes a percentage off the price." },
    { id: "creator", title: "Creator code", text: "No discount. Tracks the creator's bookings for commission and the prize draw." },
  ];
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-mm-black/60 p-4">
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="code-title"
        onSubmit={(e) => { e.preventDefault(); save(); }}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto border-[3px] border-mm-black bg-mm-paper p-5 shadow-mm-lg"
      >
        <h2 id="code-title" className="font-display text-2xl">{isNew ? "NEW CODE" : `EDIT ${String(row!.code)}`}</h2>
        <div className="mt-4 space-y-4">
          <div className="space-y-1">
            <Label htmlFor="code-code" className={label}>CODE</Label>
            <Input id="code-code" value={f.code} onChange={(e) => set("code", e.target.value.toUpperCase())} placeholder="e.g. SUMMER50" className={field} autoFocus={isNew} />
          </div>
          <div role="radiogroup" aria-label="Kind of code" className="grid gap-2 sm:grid-cols-3">
            {kinds.map((k) => (
              <label key={k.id} className={`flex cursor-pointer flex-col gap-1 border-[2px] border-mm-black p-2 text-xs ${f.kind === k.id ? "bg-mm-lime" : "bg-mm-bone"}`}>
                <span className="flex items-center gap-2 font-bold"><input type="radio" name="kind" checked={f.kind === k.id} onChange={() => set("kind", k.id)} />{k.title}</span>
                {k.text}
              </label>
            ))}
          </div>
          {f.kind === "creator" ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1 sm:col-span-3">
                <Label htmlFor="code-creator" className={label}>CREATOR NAME</Label>
                <Input id="code-creator" value={f.creatorName} onChange={(e) => set("creatorName", e.target.value)} className={field} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="code-c7" className={label}>PER 7-DAY ($)</Label>
                <Input id="code-c7" type="number" min={0} value={f.c7} onChange={(e) => set("c7", e.target.value)} className={field} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="code-c12" className={label}>PER 12+ DAY ($)</Label>
                <Input id="code-c12" type="number" min={0} value={f.c12} onChange={(e) => set("c12", e.target.value)} className={field} />
              </div>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="code-amount" className={label}>{f.kind === "percent" ? "PERCENT OFF" : "DOLLARS OFF"}</Label>
                <Input id="code-amount" type="number" min={0} step="any" value={f.amount} onChange={(e) => set("amount", e.target.value)} className={field} />
              </div>
              <label className="flex items-end gap-2 pb-2 text-sm">
                <input type="checkbox" checked={f.stackable} onChange={(e) => set("stackable", e.target.checked)} />
                Stacks with one other code
              </label>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="code-limit" className={label}>USAGE LIMIT (OPTIONAL)</Label>
              <Input id="code-limit" type="number" min={1} value={f.usageLimit} onChange={(e) => set("usageLimit", e.target.value)} className={field} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="code-expiry" className={label}>EXPIRES (OPTIONAL)</Label>
              <Input id="code-expiry" type="date" value={f.expiry} onChange={(e) => set("expiry", e.target.value)} className={field} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={f.active} onChange={(e) => set("active", e.target.checked)} />
            Active (guests can use it now)
          </label>
          {isNew && <p className="text-xs text-mm-black/60">Works on every trip and every departure month.</p>}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving} className="rounded-none border-[2px] border-mm-black">CANCEL</Button>
          <Button type="submit" disabled={saving} className="rounded-none border-[2px] border-mm-black bg-mm-pink text-mm-bone hover:bg-mm-pink">{saving ? "SAVING…" : isNew ? "CREATE CODE" : "SAVE"}</Button>
        </div>
      </form>
    </div>
  );
}

/* Booking sheets (Charlie, 24 Nov 2026; Drive links since 26 Nov): revenue paste the
   Google Drive link to the booking endorsement once the booking is done, so every
   booking sheet is tracked with its booking. The sheet stays in Drive. */
function BookingSheetsDialog({ booking, sheets, onAdded, onRemoved, onClose }: {
  booking: Row;
  sheets: BookingSheet[];
  onAdded: (sheet: BookingSheet) => void;
  onRemoved: (id: string) => void;
  onClose: () => void;
}) {
  const ref = String(booking.booking_ref ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [link, setLink] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const why = driveLinkProblem(link);
    if (why) { setProblem(why); return; }
    const url = driveLink(link)!;
    if (sheets.some((sh) => sh.drive_url === url)) { setProblem("That link is already attached to this booking"); return; }
    setBusy("add");
    try {
      const sheet = await bookingSheets.addLink(ref, url);
      onAdded(sheet);
      setLink("");
      setProblem(null);
      toast.success(`Attached the ${sheet.file_name} link to ${ref}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't attach the link");
    } finally {
      setBusy(null);
    }
  }

  async function remove(sheet: BookingSheet) {
    if (!confirm(`Remove this ${sheet.file_name} link from ${ref}?\n\nThe sheet itself stays in Google Drive.`)) return;
    setBusy(sheet.id);
    try {
      await bookingSheets.remove(sheet.id);
      onRemoved(sheet.id);
      toast.success("Link removed");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't remove it");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-mm-black/60 p-4" onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto border-[3px] border-mm-black bg-mm-paper p-5 shadow-mm-lg" onClick={(e) => e.stopPropagation()}>
        <div className="mb-1 flex items-center justify-between">
          <h2 className="font-display text-2xl">BOOKING SHEET</h2>
          <button onClick={onClose} className="text-mm-black/60 hover:text-mm-black" aria-label="Close">✕</button>
        </div>
        <p className="mb-4 text-sm">
          <span className="font-mono font-bold">{ref}</span>
          {booking.lead_name ? <span className="text-mm-black/70"> · {String(booking.lead_name)}</span> : null}
        </p>

        <div className="border-[2px] border-mm-black">
          <div className="bg-mm-black px-3 py-1 font-sticker text-[10px] tracking-[0.15em] text-mm-bone">ATTACHED</div>
          {sheets.length === 0 ? (
            <p className="px-3 py-3 text-sm text-mm-black/60">No booking sheet link yet.</p>
          ) : sheets.map((sh) => {
            const href = driveLink(sh.drive_url);
            return (
              <div key={sh.id} className="flex items-center gap-2 border-t border-mm-black/20 px-3 py-2 first:border-t-0">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold">{sh.file_name}</div>
                  <div className="truncate text-xs text-mm-black/60" title={sh.drive_url}>
                    {new Date(sh.uploaded_at).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                    {" · "}{sh.drive_url.replace(/^https:\/\//, "")}
                  </div>
                </div>
                {href && (
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 border-[2px] border-mm-black bg-mm-bone px-2 py-1 font-sticker text-[10px] tracking-[0.1em] hover:bg-mm-lime"
                  >
                    <ExternalLink size={12} /> OPEN
                  </a>
                )}
                <button
                  onClick={() => remove(sh)}
                  disabled={!!busy}
                  className="inline-flex items-center border-[2px] border-mm-black bg-mm-bone p-1 text-red-600 hover:bg-red-600 hover:text-mm-bone disabled:opacity-50"
                  title="Remove this link"
                  aria-label={`Remove the ${sh.file_name} link`}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            );
          })}
        </div>

        <form onSubmit={add} className="mt-4 border-[2px] border-mm-black bg-mm-bone p-3">
          <label htmlFor="sheet-link" className="font-sticker text-xs tracking-[0.12em]">ADD THE GOOGLE DRIVE LINK</label>
          <div className="mt-2 flex gap-2">
            <Input
              id="sheet-link"
              type="text"
              inputMode="url"
              autoComplete="off"
              autoFocus
              placeholder="https://docs.google.com/spreadsheets/d/…"
              value={link}
              onChange={(e) => { setLink(e.target.value); setProblem(null); }}
              aria-invalid={!!problem}
              aria-describedby="sheet-link-help"
              className="min-w-0 flex-1 rounded-none border-[2px] border-mm-black bg-mm-paper"
            />
            <button
              type="submit"
              disabled={!!busy || !link.trim()}
              className="inline-flex shrink-0 items-center gap-1 border-[2px] border-mm-black bg-mm-lime px-3 font-sticker text-xs tracking-[0.1em] hover:bg-mm-pink hover:text-mm-bone disabled:opacity-50"
            >
              <Paperclip size={14} /> {busy === "add" ? "ADDING…" : "ATTACH"}
            </button>
          </div>
          {problem ? (
            <p id="sheet-link-help" role="alert" className="mt-2 text-xs font-bold text-red-600">{problem}</p>
          ) : (
            <p id="sheet-link-help" className="mt-2 text-xs text-mm-black/60">In Drive, open the booking endorsement, then Share &gt; Copy link and paste it here.</p>
          )}
        </form>
        <p className="mt-3 text-xs text-mm-black/60">Only the link is saved here. The sheet stays in Google Drive, so share it with the team there or they won't be able to open it.</p>
      </div>
    </div>
  );
}

/* Adds a public run date that's immediately bookable on the landing page.
   The date picker only accepts the trip's own start weekday. */
const RUN_WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function AddRunDateDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [trips, setTrips] = useState<Row[] | null>(null);
  const [tripId, setTripId] = useState("");
  const [date, setDate] = useState("");
  const [spots, setSpots] = useState("20");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    adminApi.list("trips", { limit: 100 })
      .then((t) => setTrips(t))
      .catch((e) => toast.error(e instanceof Error ? e.message : "Could not load trips"));
  }, []);

  const trip = trips?.find((t) => String(t.id) === tripId);
  const weekday = trip && trip.start_weekday != null ? Number(trip.start_weekday) : null;

  async function submit() {
    if (!tripId) return toast.error("Pick a trip");
    if (!date) return toast.error("Pick a date");
    const picked = new Date(date + "T00:00:00Z");
    if (weekday !== null && picked.getUTCDay() !== weekday) {
      return toast.error(`${String(trip?.name ?? "This trip")} departs on ${RUN_WEEKDAY_NAMES[weekday]}s.`);
    }
    const n = Math.max(1, Number(spots) || 20);
    setSaving(true);
    try {
      // Manual run dates always win: they're public, bookable, guaranteed to run
      // and ignore the normal booking cut-off.
      const overrides = {
        total_spots: n,
        bookable: true,
        status: "confirmed",
        visibility: "public",
        force_bookable: true,
        min_bookings_to_confirm: 1,
        owner_code: null,
      };
      // A row for this trip + date may already exist (private/cancelled/hidden) —
      // reuse it instead of hitting the unique constraint.
      const existingRows = await adminApi.list<Row>("departures", { limit: 1000 });
      const existing = existingRows.find(
        (d) => String(d.trip_id) === tripId && String(d.departure_date).slice(0, 10) === date,
      );
      if (existing) {
        const booked = Math.max(0, Number(existing.total_spots ?? n) - Number(existing.spots_remaining ?? n));
        await adminApi.update("departures", String(existing.id), {
          ...overrides,
          spots_remaining: Math.max(0, n - booked),
        });
        toast.success("That date already existed — it's now live and bookable");
      } else {
        await adminApi.create("departures", {
          trip_id: tripId,
          departure_code: `${String(trip?.code ?? "TRIP")}-${date}`,
          departure_date: date,
          spots_remaining: n,
          ...overrides,
        });
        toast.success("Run date added — it's live on the site now");
      }
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not add the run date");
    } finally {
      setSaving(false);
    }
  }


  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-mm-black/60 p-4 pt-16">
      <div className="w-full max-w-md border-[3px] border-mm-black bg-mm-paper p-5 shadow-mm">
        <h3 className="font-display text-xl">ADD A RUN DATE</h3>
        <p className="mt-1 text-sm text-mm-black/70">
          Creates a public departure that everyone can see and book straight away.
        </p>

        <div className="mt-4 space-y-3">
          <div>
            <Label className="font-sticker text-[10px] tracking-[0.15em]">TRIP</Label>
            <select
              value={tripId}
              onChange={(e) => { setTripId(e.target.value); setDate(""); }}
              className="mt-1 h-11 w-full rounded-none border-[2px] border-mm-black bg-mm-bone px-2 text-sm"
            >
              <option value="">{trips ? "Choose a trip" : "Loading…"}</option>
              {(trips ?? []).map((t) => (
                <option key={String(t.id)} value={String(t.id)}>
                  {String(t.name)} ({String(t.slug)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <Label className="font-sticker text-[10px] tracking-[0.15em]">
              DATE {weekday !== null && <span className="text-mm-black/60">· {RUN_WEEKDAY_NAMES[weekday].toUpperCase()}S ONLY</span>}
            </Label>
            <Input
              type="date"
              value={date}
              disabled={!tripId}
              onChange={(e) => {
                const v = e.target.value;
                if (v && weekday !== null && new Date(v + "T00:00:00Z").getUTCDay() !== weekday) {
                  toast.error(`Pick a ${RUN_WEEKDAY_NAMES[weekday]} — that's when this trip departs.`);
                  return;
                }
                setDate(v);
              }}
              className="mt-1 h-11 rounded-none border-[2px] border-mm-black bg-mm-bone"
            />
            {tripId && weekday === null && (
              <p className="mt-1 text-xs text-mm-black/60">
                No start weekday set for this trip — any date is accepted.
              </p>
            )}
          </div>

          <div>
            <Label className="font-sticker text-[10px] tracking-[0.15em]">SPOTS</Label>
            <Input
              type="number"
              value={spots}
              onChange={(e) => setSpots(e.target.value)}
              onWheel={(e) => (e.target as HTMLInputElement).blur()}
              className="mt-1 h-11 rounded-none border-[2px] border-mm-black bg-mm-bone"
            />
            <p className="mt-1 text-xs text-mm-black/60">
              Ignores the booking cut-off. (Every departure runs; there's no minimum.)
            </p>

          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} className="rounded-none border-[2px] border-mm-black">CANCEL</Button>
          <Button
            onClick={submit}
            disabled={saving}
            className="rounded-none border-[2px] border-mm-black bg-mm-lime text-mm-black hover:bg-mm-lime"
          >
            {saving ? "ADDING…" : "ADD RUN DATE"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function renderCell(v: unknown, c?: ColumnDef): string {
  if (v == null || v === "") return "";
  if (c?.format === "ref8" && v) return String(v).slice(0, 8).toUpperCase();
  if (c?.format === "date-only" && v) {
    const s = String(v);
    return s.length >= 10 ? s.slice(0, 10) : s;
  }
  if (c?.format === "travelers") {
    if (!Array.isArray(v)) return "";
    return v.map((t: Record<string, unknown>) => {
      const parts: string[] = [];
      if (t?.name) parts.push(String(t.name));
      if (t?.age != null && t?.age !== "") parts.push(`age ${t.age}`);
      if (t?.email) parts.push(String(t.email));
      if (t?.dietary) parts.push(`diet: ${t.dietary}`);
      return parts.join(" · ");
    }).join(" | ");
  }
  if (typeof v === "boolean") return v ? "✓" : "✗";
  if (Array.isArray(v)) {
    if (v.length === 0) return "";
    if (v.every((x) => typeof x === "string" || typeof x === "number")) return v.join(", ");
    return v.map((x) => {
      if (x && typeof x === "object") {
        const o = x as Record<string, unknown>;
        return Object.entries(o)
          .filter(([, val]) => val != null && val !== "")
          .map(([k, val]) => `${k}: ${val}`)
          .join(" · ");
      }
      return String(x);
    }).join(" | ");
  }
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    return Object.entries(o)
      .filter(([, val]) => val != null && val !== "")
      .map(([k, val]) => `${k}: ${typeof val === "object" ? JSON.stringify(val) : val}`)
      .join(" · ");
  }
  return String(v);
}

function RowEditor({ table, row, isNew, onClose, onSaved, siblings = [] }: {
  table: AdminTable; row: Row; isNew: boolean; onClose: () => void; onSaved: () => void;
  /** Bookings: the booking's other rows (same booking_ref), to keep lead contact details in step. */
  siblings?: Row[];
}) {
  // A lead row's contact details are editable (Cai, 15 Oct 2026: Rezdy imports
  // arrived without emails and nobody could add them). Member rows stay read-only.
  const isLeadRow = table === "bookings" && String(row.booking_type ?? "") !== "Group member" && Number(row.spot_number ?? 1) === 1;
  const cols = COLUMNS[table].filter((c) => !c.hidden).map((c) => (c.editableOnLead && isLeadRow && !isNew ? { ...c, readOnly: false, compute: undefined } : c));
  const [values, setValues] = useState<Row>(() => (
    // New records: start Active ticked — a code you create should work unless
    // you deliberately switch it off.
    isNew && row.active === undefined ? { active: true, ...row } : { ...row }
  ));
  const [saving, setSaving] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  function setVal(k: string, v: unknown) { setValues((s) => ({ ...s, [k]: v })); }

  async function save() {
    setSaving(true);
    try {
      // Clean up empty values + JSON parse
      const out: Row = {};
      for (const c of cols) {
        if (c.readOnly) continue;
        let v = values[c.key];
        // Unchecked checkboxes arrive as undefined — save false, not null, so
        // NOT NULL boolean columns (is_creator, stackable) accept the row.
        if (c.type === "boolean") { out[c.key] = v === true; continue; }
        // A dropdown always saves what it shows, so an untouched one saves its first option.
        if (c.type === "select" && (v === "" || v == null)) { out[c.key] = c.options?.[0]?.value ?? null; continue; }
        if (v === "" || v === undefined) { out[c.key] = null; continue; }
        if (c.type === "number") v = v === null ? null : Number(v);
        if (c.type === "json" && typeof v === "string") {
          try { v = JSON.parse(v); } catch { throw new Error(`${c.label}: invalid JSON`); }
        }
        out[c.key] = v;
      }
      if (table === "discount_codes") {
        if (typeof out.code === "string") out.code = out.code.trim().toUpperCase();
        if (out.applicable_to == null || (Array.isArray(out.applicable_to) && out.applicable_to.length === 0)) {
          out.applicable_to = ["All"];
        }
        if (out.discount_amount == null) out.discount_amount = 0;
        if (out.active == null) out.active = true;
        delete out.used_count;
      }
      if (table === "bookings" && typeof out.lead_email === "string") out.lead_email = out.lead_email.trim().toLowerCase() || null;
      if (isNew) await adminApi.create(table, out);
      else await adminApi.update(table, String(row.id), out);
      // Every row of a booking carries the lead's contact details; keep them in step.
      if (table === "bookings" && isLeadRow && !isNew) {
        const lead = { lead_name: out.lead_name ?? null, lead_email: out.lead_email ?? null, lead_phone: out.lead_phone ?? null };
        for (const sib of siblings) await adminApi.update(table, String(sib.id), lead);
      }
      toast.success("Saved");
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-mm-black/60 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto border-[3px] border-mm-black bg-mm-paper p-5 shadow-mm-lg">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-2xl">{isNew ? "NEW" : "EDIT"} · {table}</h2>
          <button onClick={onClose} className="text-mm-black/60 hover:text-mm-black">✕</button>
        </div>
        <div className="space-y-3">
          {cols.map((c) => {
            const v = values[c.key];
            const display = c.type === "json" && typeof v === "object" && v !== null
              ? JSON.stringify(v, null, 2)
              : v == null ? "" : String(v);
            return (
              <div key={c.key}>
                <Label className="font-sticker text-[10px] tracking-[0.15em]">
                  {c.label}{c.readOnly ? " (read-only)" : ""}
                </Label>
                {c.type === "boolean" ? (
                  <div className="mt-1">
                    <input
                      type="checkbox"
                      checked={!!v}
                      disabled={c.readOnly}
                      onChange={(e) => setVal(c.key, e.target.checked)}
                    />
                  </div>
                ) : c.type === "select" ? (
                  <select
                    value={display || c.options?.[0]?.value || ""}
                    onChange={(e) => setVal(c.key, e.target.value)}
                    disabled={c.readOnly}
                    className="mt-1 h-10 w-full rounded-none border-[2px] border-mm-black bg-mm-paper px-2 text-sm"
                  >
                    {c.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                ) : c.type === "json" ? (
                  <textarea
                    value={display}
                    onChange={(e) => setVal(c.key, e.target.value)}
                    readOnly={c.readOnly}
                    rows={4}
                    className="mt-1 w-full rounded-none border-[2px] border-mm-black bg-mm-paper p-2 font-mono text-xs"
                  />
                ) : (
                  <Input
                    type={c.type === "number" ? "number" : c.type === "date" ? "date" : "text"}
                    value={display}
                    onChange={(e) => setVal(c.key, e.target.value)}
                    readOnly={c.readOnly}
                    className="mt-1 h-10 rounded-none border-[2px] border-mm-black bg-mm-paper"
                  />
                )}
              </div>
            );
          })}
        </div>
        {table === "bookings" && !isNew && String(row.status ?? "") === "Cancelled" && <RefundLine row={row} />}
        {cancelling && <CancelBookingDialog row={row} onClose={() => setCancelling(false)} onDone={onSaved} />}
        <div className="mt-5 flex justify-end gap-2">
          {table === "bookings" && !isNew && String(row.status ?? "") !== "Cancelled" && (
            <Button
              variant="outline"
              onClick={() => setCancelling(true)}
              disabled={saving}
              className="mr-auto rounded-none border-[2px] border-mm-black text-mm-pink"
            >
              CANCEL BOOKING
            </Button>
          )}
          <Button variant="outline" onClick={onClose} className="rounded-none border-[2px] border-mm-black">CLOSE</Button>
          <Button
            onClick={save}
            disabled={saving}
            className="rounded-none border-[2px] border-mm-black bg-mm-pink text-mm-bone hover:bg-mm-pink"
          >
            {saving ? "SAVING…" : "SAVE"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function TestKlaviyoDialog({ onClose }: { onClose: () => void }) {
  const [saving, setSaving] = useState(false);
  const [jobs, setJobs] = useState<MmkQueueJob[]>([]);
  const [form, setForm] = useState({
    name: "ALL IN Test",
    email: "",
    departureDate: "",
  });

  useEffect(() => {
    listMmkReminderJobs()
      .then(setJobs)
      .catch(() => { /* secrets may not be set yet */ });
  }, []);

  async function submit() {
    if (!form.email.trim()) return toast.error("Email is required");
    setSaving(true);
    try {
      const res = await queueMmkReminder({
        email: form.email.trim(),
        name: form.name.trim() || undefined,
        departureDate: form.departureDate.trim() || undefined,
      });
      setJobs(res.jobs ?? []);
      const n = res.queued?.length ?? 0;
      if (n === 0) {
        toast.error("Queued 0 jobs. On MMK Check-in reminder, add an enabled timer and check “Send this timer to ALL IN trip bookers”.");
      } else {
        toast.success(`Queued ${n} reminder${n === 1 ? "" : "s"} for ${res.email}. Check the MMK Check-in reminder jobs.`);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Queue failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-mm-black/60 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto border-[3px] border-mm-black bg-mm-paper p-5 shadow-mm-lg">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-2xl">QUEUE REMINDER</h2>
          <button onClick={onClose} className="text-mm-black/60 hover:text-mm-black">✕</button>
        </div>
        <p className="mb-4 text-xs text-mm-black/70">
          Adds this profile to the MMK Check-in reminder queue (source <code>allin</code>).
          Only dashboard timers with “Send this timer to ALL IN trip bookers” checked apply. Does not create a booking or charge a card.
        </p>
        <div className="space-y-3">
          <div>
            <Label className="font-sticker text-[10px] tracking-[0.15em]">NAME</Label>
            <Input value={form.name} onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))} className="mt-1 h-10 rounded-none border-[2px] border-mm-black bg-mm-paper" />
          </div>
          <div>
            <Label className="font-sticker text-[10px] tracking-[0.15em]">EMAIL *</Label>
            <Input type="email" value={form.email} onChange={(e) => setForm((s) => ({ ...s, email: e.target.value }))} className="mt-1 h-10 rounded-none border-[2px] border-mm-black bg-mm-paper" />
          </div>
          <div>
            <Label className="font-sticker text-[10px] tracking-[0.15em]">DEPARTURE DATE (YYYY-MM-DD)</Label>
            <Input value={form.departureDate} onChange={(e) => setForm((s) => ({ ...s, departureDate: e.target.value }))} placeholder="defaults to +14 days" className="mt-1 h-10 rounded-none border-[2px] border-mm-black bg-mm-paper" />
          </div>
        </div>
        {jobs.length > 0 && (
          <div className="mt-4 border-[2px] border-mm-black">
            <div className="bg-mm-black px-3 py-1 font-sticker text-[10px] tracking-[0.15em] text-mm-bone">ALL IN QUEUE</div>
            <div className="max-h-48 overflow-auto text-xs">
              {jobs.map((j, i) => (
                <div key={`${j.id ?? i}-${j.sendAt}`} className="grid grid-cols-[1fr_auto] gap-2 border-t border-mm-black/20 px-3 py-1.5">
                  <span>{j.email} · {j.eventName} · {j.status}</span>
                  <span className="text-mm-black/60">{j.sendAt ? new Date(j.sendAt).toLocaleString() : ""}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onClose} className="rounded-none border-[2px] border-mm-black">CANCEL</Button>
          <Button
            variant="outline"
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              try {
                const res = await backfillMmkReminders(["upcoming", "ongoing"]);
                toast.success(`Backfill: scanned ${res.scanned}, queued ${res.queued}, skipped ${res.skipped} (past ${res.skippedPastSendAt}).`);
                const jobs = await listMmkReminderJobs().catch(() => []);
                setJobs(jobs);
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "Backfill failed");
              } finally {
                setSaving(false);
              }
            }}
            className="rounded-none border-[2px] border-mm-black"
          >
            {saving ? "WORKING…" : "BACKFILL EXISTING"}
          </Button>
          <Button
            onClick={submit}
            disabled={saving}
            className="rounded-none border-[2px] border-mm-black bg-mm-pink text-mm-bone hover:bg-mm-pink"
          >
            {saving ? "QUEUING…" : "QUEUE PROFILE"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function CompBookingDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [trips, setTrips] = useState<Row[]>([]);
  const [departures, setDepartures] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    trip_id: "",
    departure_id: "",
    lead_name: "",
    lead_email: "",
    lead_phone: "",
    lead_country: "",
    lead_age: "",
    notes: "",
  });

  useEffect(() => {
    (async () => {
      try {
        const [ts, ds] = await Promise.all([
          adminApi.list<Row>("trips", { limit: 1000 }),
          adminApi.list<Row>("departures", { limit: 1000 }),
        ]);
        setTrips(ts);
        setDepartures(ds);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Failed to load");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const today = new Date().toISOString().slice(0, 10);
  const tripDepartures = useMemo(() => {
    return departures
      .filter((d) => !form.trip_id || String(d.trip_id) === form.trip_id)
      .filter((d) => String(d.departure_date ?? "") >= today)
      .sort((a, b) => String(a.departure_date ?? "").localeCompare(String(b.departure_date ?? "")));
  }, [departures, form.trip_id, today]);

  function set<K extends keyof typeof form>(k: K, v: string) {
    setForm((s) => ({ ...s, [k]: v, ...(k === "trip_id" ? { departure_id: "" } : {}) }));
  }

  async function submit() {
    if (!form.trip_id || !form.departure_id || !form.lead_name.trim() || !form.lead_email.trim()) {
      toast.error("Trip, departure, name and email are required");
      return;
    }
    setSaving(true);
    try {
      await addCompBooking({
        trip_id: form.trip_id,
        departure_id: form.departure_id,
        lead_name: form.lead_name.trim(),
        lead_email: form.lead_email.trim(),
        lead_phone: form.lead_phone.trim() || undefined,
        lead_country: form.lead_country.trim() || undefined,
        lead_age: form.lead_age.trim() || null,
        notes: form.notes.trim() || undefined,
      });
      toast.success("Comp booking added");
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to add comp booking");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-mm-black/60 p-4">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto border-[3px] border-mm-black bg-mm-paper p-5 shadow-mm-lg">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-2xl">ADD COMP BOOKING</h2>
          <button onClick={onClose} className="text-mm-black/60 hover:text-mm-black">✕</button>
        </div>
        <p className="mb-4 text-xs text-mm-black/70">
          Adds a free, confirmed booking ($0). Skips Stripe entirely. Counts against the departure's spots remaining.
        </p>
        {loading ? (
          <div className="py-8 text-center text-mm-black/60">Loading…</div>
        ) : (
          <div className="space-y-3">
            <div>
              <Label className="font-sticker text-[10px] tracking-[0.15em]">TRIP</Label>
              <select
                value={form.trip_id}
                onChange={(e) => set("trip_id", e.target.value)}
                className="mt-1 h-10 w-full rounded-none border-[2px] border-mm-black bg-mm-paper px-2"
              >
                <option value="">— select trip —</option>
                {trips.map((t) => (
                  <option key={String(t.id)} value={String(t.id)}>
                    {String(t.name ?? t.code ?? t.id)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label className="font-sticker text-[10px] tracking-[0.15em]">DEPARTURE</Label>
              <select
                value={form.departure_id}
                onChange={(e) => set("departure_id", e.target.value)}
                disabled={!form.trip_id}
                className="mt-1 h-10 w-full rounded-none border-[2px] border-mm-black bg-mm-paper px-2 disabled:opacity-50"
              >
                <option value="">— select departure —</option>
                {tripDepartures.map((d) => (
                  <option key={String(d.id)} value={String(d.id)}>
                    {String(d.departure_date ?? "")} {d.departure_code ? `· ${String(d.departure_code)}` : ""} · {String(d.spots_remaining ?? "?")} spots left
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <Label className="font-sticker text-[10px] tracking-[0.15em]">NAME</Label>
                <Input value={form.lead_name} onChange={(e) => set("lead_name", e.target.value)} className="mt-1 h-10 rounded-none border-[2px] border-mm-black bg-mm-paper" />
              </div>
              <div className="col-span-2">
                <Label className="font-sticker text-[10px] tracking-[0.15em]">EMAIL</Label>
                <Input type="email" value={form.lead_email} onChange={(e) => set("lead_email", e.target.value)} className="mt-1 h-10 rounded-none border-[2px] border-mm-black bg-mm-paper" />
              </div>
              <div>
                <Label className="font-sticker text-[10px] tracking-[0.15em]">PHONE</Label>
                <Input value={form.lead_phone} onChange={(e) => set("lead_phone", e.target.value)} className="mt-1 h-10 rounded-none border-[2px] border-mm-black bg-mm-paper" />
              </div>
              <div>
                <Label className="font-sticker text-[10px] tracking-[0.15em]">COUNTRY</Label>
                <Input value={form.lead_country} onChange={(e) => set("lead_country", e.target.value)} className="mt-1 h-10 rounded-none border-[2px] border-mm-black bg-mm-paper" />
              </div>
              <div>
                <Label className="font-sticker text-[10px] tracking-[0.15em]">AGE</Label>
                <Input type="number" value={form.lead_age} onChange={(e) => set("lead_age", e.target.value)} className="mt-1 h-10 rounded-none border-[2px] border-mm-black bg-mm-paper" />
              </div>
              <div className="col-span-2">
                <Label className="font-sticker text-[10px] tracking-[0.15em]">NOTES (OPTIONAL)</Label>
                <Input value={form.notes} onChange={(e) => set("notes", e.target.value)} placeholder="e.g. influencer, giveaway winner" className="mt-1 h-10 rounded-none border-[2px] border-mm-black bg-mm-paper" />
              </div>
            </div>
          </div>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} className="rounded-none border-[2px] border-mm-black">CANCEL</Button>
          <Button
            onClick={submit}
            disabled={saving || loading}
            className="rounded-none border-[2px] border-mm-black bg-mm-lime text-mm-black hover:bg-mm-lime"
          >
            {saving ? "ADDING…" : "ADD COMP BOOKING"}
          </Button>
        </div>
      </div>
    </div>
  );
}

/* ============ STAFF RECOMMENDATION LEADERBOARD ============ */
/* Aggregates bookings.staff_recommendation (collected at checkout) so the
   on-ground teams' pitches are visible: one row per staff name, counting
   checkouts + travellers. Names are grouped case/space-insensitively so
   "josh", "Josh " and "JOSH" count as one person. Cancelled bookings excluded. */
function StaffLeaderboard({ refreshKey }: { refreshKey: number }) {
  const [rows, setRows] = useState<Record<string, unknown>[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [month, setMonth] = useState<string>("all");

  useEffect(() => {
    let cancelled = false;
    setRows(null);
    setError(null);
    adminApi
      .list("bookings", { limit: 2000 })
      .then((r) => { if (!cancelled) setRows(r); })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : "Could not load bookings"); });
    return () => { cancelled = true; };
  }, [refreshKey]);

  const mentions = useMemo(() => {
    if (!rows) return [];
    // One entry per checkout (dedupe by stripe session), staff name present, not cancelled.
    const seen = new Set<string>();
    const out: { name: string; groupSize: number; created: string }[] = [];
    for (const r of rows) {
      const name = String(r.staff_recommendation ?? "").trim();
      if (!name) continue;
      if (String(r.status ?? "") === "Cancelled") continue;
      const key = String(r.stripe_session_id || r.id);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        name,
        groupSize: Number(r.group_size ?? 1) || 1,
        created: String(r.created_at ?? ""),
      });
    }
    return out;
  }, [rows]);

  const months = useMemo(() => {
    const s = new Set<string>();
    for (const m of mentions) if (m.created) s.add(m.created.slice(0, 7));
    return Array.from(s).sort().reverse();
  }, [mentions]);

  const board = useMemo(() => {
    const filtered = month === "all" ? mentions : mentions.filter((m) => m.created.slice(0, 7) === month);
    const agg = new Map<string, { display: string; bookings: number; travellers: number; last: string }>();
    for (const m of filtered) {
      const norm = m.name.toLowerCase().replace(/\s+/g, " ");
      const cur = agg.get(norm) ?? { display: m.name.replace(/\s+/g, " "), bookings: 0, travellers: 0, last: "" };
      cur.bookings += 1;
      cur.travellers += m.groupSize;
      if (m.created > cur.last) cur.last = m.created;
      agg.set(norm, cur);
    }
    return Array.from(agg.values()).sort((a, b) => b.bookings - a.bookings || b.travellers - a.travellers);
  }, [mentions, month]);

  if (error) return <p className="border-[2px] border-mm-black bg-mm-bone p-4 text-sm">{error}</p>;
  if (!rows) return <p className="p-4 font-sticker text-[11px] tracking-[0.15em] text-mm-black/60">LOADING…</p>;

  const medal = (i: number) => (i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}`);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl">STAFF RECOMMENDATION LEADERBOARD</h2>
          <p className="mt-1 text-sm text-mm-black/70">
            Guests naming a Mad Monkey staff member at checkout. Bookings = checkouts; Travellers = people booked.
            Cancelled bookings excluded. Spelling variants are grouped, but "Josh" and "Josh W" count separately —
            eyeball the names before paying out incentives.
          </p>
        </div>
        <label className="flex items-center gap-2 font-sticker text-[10px] tracking-[0.15em]">
          PERIOD
          <select
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="h-10 rounded-none border-[2px] border-mm-black bg-mm-bone px-2 font-sans text-sm"
          >
            <option value="all">All time</option>
            {months.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </label>
      </div>

      {board.length === 0 ? (
        <div className="border-[2px] border-mm-black bg-mm-bone p-6 text-center">
          <p className="font-display text-lg">NO NAMES YET</p>
          <p className="mt-1 text-sm text-mm-black/70">
            The "Mad Monkey staff recommendation" question went live on 23 Jul 2026 — names appear here as new
            bookings come in{month !== "all" ? " (try All time)" : ""}.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto border-[2px] border-mm-black">
          <table className="w-full min-w-[520px] border-collapse bg-mm-bone text-sm">
            <thead>
              <tr className="border-b-[2px] border-mm-black bg-mm-black text-left text-mm-bone">
                <th className="px-3 py-2 font-sticker text-[10px] tracking-[0.15em]">RANK</th>
                <th className="px-3 py-2 font-sticker text-[10px] tracking-[0.15em]">STAFF MEMBER</th>
                <th className="px-3 py-2 text-right font-sticker text-[10px] tracking-[0.15em]">BOOKINGS</th>
                <th className="px-3 py-2 text-right font-sticker text-[10px] tracking-[0.15em]">TRAVELLERS</th>
                <th className="px-3 py-2 text-right font-sticker text-[10px] tracking-[0.15em]">LAST MENTIONED</th>
              </tr>
            </thead>
            <tbody>
              {board.map((r, i) => (
                <tr key={r.display + i} className={`border-b border-mm-black/20 ${i < 3 ? "bg-mm-lime/20" : ""}`}>
                  <td className="px-3 py-2 font-display">{medal(i)}</td>
                  <td className="px-3 py-2 font-medium">{r.display}</td>
                  <td className="px-3 py-2 text-right font-display text-base">{r.bookings}</td>
                  <td className="px-3 py-2 text-right">{r.travellers}</td>
                  <td className="px-3 py-2 text-right text-mm-black/70">{r.last ? r.last.slice(0, 10) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ============ CREATOR REVENUE / PRIZE DRAW ============ */
/* Bookings made with a creator tracking code (discount_codes.is_creator), split
   7-day vs 12+ day with commission per creator. Rates live on each code row
   (Discounts tab): commission_7day / commission_12day.

   No date window here — each code carries its own expiry_date, so the creator
   codes (no expiry) earn indefinitely while the three partner codes stop on
   15 Sep 2026 at checkout.

   Commission timing (Cai, 27 Jul): confirmed only once the trip is locked in —
   the guest has fully paid AND the departure is confirmed AND it's past the
   30-day cancellation checkpoint. Even a fully-paid booking stays pending
   before that, because it can still be cancelled. Cancellations earn nothing.

   Commission tiers (Cai, 27 Jul): trips over 10 days pay the higher rate
   (commission_12day); 10 days or under pay commission_7day. */

const LONG_TRIP_MIN_DAYS = 11; // >10 days = $50 tier
const CANCEL_WINDOW_DAYS = 30; // underfilled departures cancel at 30 days out

type CommissionState = "confirmed" | "pending" | "void";

function commissionState(
  b: Record<string, unknown>,
  dep?: { status: string; date: string },
): CommissionState {
  if (String(b.status ?? "") === "Cancelled") return "void";
  const bal = String(b.balance_status ?? "");
  if (bal === "cancelled" || bal === "failed_final") return "void";
  const fullyPaid =
    bal === "charged" || bal === "not_required" || String(b.payment_type ?? "") === "Full";
  if (!fullyPaid) return "pending";
  // Fully paid, but the trip itself must be locked in too.
  if (!dep || dep.status !== "confirmed" || !dep.date) return "pending";
  const cutoff = new Date(dep.date + "T00:00:00Z").getTime() - CANCEL_WINDOW_DAYS * 86400_000;
  return Date.now() >= cutoff ? "confirmed" : "pending";
}

function CreatorRevenue({ refreshKey }: { refreshKey: number }) {
  const [bookings, setBookings] = useState<Record<string, unknown>[] | null>(null);
  const [codes, setCodes] = useState<Record<string, unknown>[] | null>(null);
  const [trips, setTrips] = useState<Record<string, unknown>[] | null>(null);
  const [departures, setDepartures] = useState<Record<string, unknown>[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    Promise.all([
      adminApi.list("bookings", { limit: 2000 }),
      adminApi.list("discount_codes", { limit: 2000 }),
      adminApi.list("trips", { limit: 100 }),
      adminApi.list("departures", { limit: 2000 }),
    ])
      .then(([b, c, t, d]) => { if (!cancelled) { setBookings(b); setCodes(c); setTrips(t); setDepartures(d); } })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : "Could not load data"); });
    return () => { cancelled = true; };
  }, [refreshKey]);

  const board = useMemo(() => {
    if (!bookings || !codes || !trips || !departures) return null;
    const depById = new Map<string, { status: string; date: string }>();
    for (const d of departures) {
      depById.set(String(d.id), {
        status: String(d.status ?? ""),
        date: String(d.departure_date ?? ""),
      });
    }
    const tripDays = new Map<string, number>();
    for (const t of trips) tripDays.set(String(t.id), Number(t.days ?? 0));
    const creatorCodes = codes.filter((c) => c.is_creator === true);
    type Agg = {
      code: string; name: string; c7: number; c12: number;
      n7: number; n12: number; travellers: number;
      confirmed: number; pending: number;
    };
    const byCodeId = new Map<string, Agg>();
    for (const c of creatorCodes) {
      byCodeId.set(String(c.id), {
        code: String(c.code),
        name: String(c.creator_name || c.code),
        c7: Number(c.commission_7day ?? 25),
        c12: Number(c.commission_12day ?? 50),
        n7: 0, n12: 0, travellers: 0, confirmed: 0, pending: 0,
      });
    }
    const seen = new Set<string>();
    let entries7 = 0;
    let entries12 = 0;
    // One prize-draw entry per qualifying checkout — lead booker is the entrant.
    type Entrant = { key: string; ref: string; name: string; email: string; code: string; creator: string; days: number; booked: string };
    const entrantByKey = new Map<string, Entrant>();
    for (const b of bookings) {
      const codeId = b.discount_code_id ? String(b.discount_code_id) : "";
      if (!codeId || !byCodeId.has(codeId)) continue;
      const state = commissionState(b, depById.get(String(b.departure_id)));
      if (state === "void") continue;
      const key = String(b.stripe_session_id || b.id);
      const agg = byCodeId.get(codeId)!;
      const days = tripDays.get(String(b.trip_id)) ?? 0;
      if (seen.has(key)) {
        // Later rows of the same checkout: prefer the lead row's guest details.
        const e = entrantByKey.get(key);
        if (e && Number(b.spot_number ?? 0) === 1) {
          e.name = String(b.lead_name || e.name);
          e.email = String(b.lead_email || e.email);
          e.ref = String(b.booking_ref || e.ref);
        }
        continue;
      }
      seen.add(key);
      const isShort = days > 0 && days < LONG_TRIP_MIN_DAYS;
      const rate = isShort ? agg.c7 : agg.c12;
      if (isShort) { agg.n7 += 1; entries7 += 1; } else { agg.n12 += 1; entries12 += 1; }
      if (state === "confirmed") agg.confirmed += rate; else agg.pending += rate;
      agg.travellers += Number(b.group_size ?? 1) || 1;
      entrantByKey.set(key, {
        key,
        ref: String(b.booking_ref || key.slice(0, 10)),
        name: String(b.lead_name || "—"),
        email: String(b.lead_email || "—"),
        code: agg.code,
        creator: agg.name,
        days,
        booked: String(b.created_at ?? "").slice(0, 10),
      });
    }
    const entrants = Array.from(entrantByKey.values()).sort((a, b) => (a.booked < b.booked ? 1 : -1));
    const all = Array.from(byCodeId.values());
    // 320+ codes are live; only surface the ones that have actually sold.
    const rows = all
      .filter((r) => r.n7 + r.n12 > 0)
      .sort((a, b) => b.confirmed + b.pending - (a.confirmed + a.pending) || b.n7 + b.n12 - (a.n7 + a.n12));
    return { rows, entries7, entries12, totalCodes: all.length, idleCodes: all.length - rows.length, entrants };
  }, [bookings, codes, trips, departures]);

  if (error) return <p className="border-[2px] border-mm-black bg-mm-bone p-4 text-sm">{error}</p>;
  if (!board) return <p className="p-4 font-sticker text-[11px] tracking-[0.15em] text-mm-black/60">LOADING…</p>;

  return (
    <div>
      <div className="mb-4">
        <h2 className="font-display text-2xl">CREATOR CODES: BOOKINGS & COMMISSION</h2>
        <p className="mt-1 text-sm text-mm-black/70">
          Tracking-only codes ($0 discount): the guest pays full price and gets 2 free hostel nights plus a
          prize-draw entry. Commission: trips over 10 days pay rate12, 10 days or under pay rate7 (rates editable
          per code under ALL CODES above). <strong>Confirmed</strong> = trip locked in: fully paid + departure
          confirmed + past the 30-day cancellation window. <strong>Pending</strong> = everything else that isn't
          cancelled; even paid-in-full bookings stay pending until the trip can no longer be cancelled.
        </p>
        <p className="mt-2 inline-block border-[2px] border-mm-black bg-mm-lime px-3 py-1 font-sticker text-[11px] tracking-[0.15em]">
          🎟️ PRIZE DRAW ENTRIES: {board.entries7 + board.entries12} ({board.entries7} × 7-DAY, {board.entries12} × 12+ DAY)
        </p>
        <p className="mt-2 text-xs text-mm-black/60">
          {board.totalCodes} creator codes live · {board.idleCodes} with no bookings yet (hidden below)
        </p>
      </div>

      <div className="overflow-x-auto border-[2px] border-mm-black">
        <table className="w-full min-w-[640px] border-collapse bg-mm-bone text-sm">
          <thead>
            <tr className="border-b-[2px] border-mm-black bg-mm-black text-left text-mm-bone">
              <th className="px-3 py-2 font-sticker text-[10px] tracking-[0.15em]">CREATOR</th>
              <th className="px-3 py-2 font-sticker text-[10px] tracking-[0.15em]">CODE</th>
              <th className="px-3 py-2 text-right font-sticker text-[10px] tracking-[0.15em]">7-DAY BOOKINGS</th>
              <th className="px-3 py-2 text-right font-sticker text-[10px] tracking-[0.15em]">12+ DAY BOOKINGS</th>
              <th className="px-3 py-2 text-right font-sticker text-[10px] tracking-[0.15em]">TRAVELLERS</th>
              <th className="px-3 py-2 text-right font-sticker text-[10px] tracking-[0.15em]">CONFIRMED</th>
              <th className="px-3 py-2 text-right font-sticker text-[10px] tracking-[0.15em]">PENDING</th>
            </tr>
          </thead>
          <tbody>
            {board.rows.map((r) => (
              <tr key={r.code} className="border-b border-mm-black/20">
                <td className="px-3 py-2 font-medium">{r.name}</td>
                <td className="px-3 py-2 font-mono text-xs">{r.code}</td>
                <td className="px-3 py-2 text-right">{r.n7}</td>
                <td className="px-3 py-2 text-right">{r.n12}</td>
                <td className="px-3 py-2 text-right">{r.travellers}</td>
                <td className="px-3 py-2 text-right font-display text-base">${r.confirmed.toFixed(0)}</td>
                <td className="px-3 py-2 text-right text-mm-black/60">${r.pending.toFixed(0)}</td>
              </tr>
            ))}
            {board.rows.length === 0 && (
              <tr>
                <td className="px-3 py-6 text-center text-sm text-mm-black/60" colSpan={7}>
                  No bookings on a creator code yet.
                </td>
              </tr>
            )}
            <tr className="bg-mm-lime/30 font-medium">
              <td className="px-3 py-2 font-display" colSpan={2}>TOTAL</td>
              <td className="px-3 py-2 text-right">{board.rows.reduce((s, r) => s + r.n7, 0)}</td>
              <td className="px-3 py-2 text-right">{board.rows.reduce((s, r) => s + r.n12, 0)}</td>
              <td className="px-3 py-2 text-right">{board.rows.reduce((s, r) => s + r.travellers, 0)}</td>
              <td className="px-3 py-2 text-right font-display text-base">
                ${board.rows.reduce((s, r) => s + r.confirmed, 0).toFixed(0)}
              </td>
              <td className="px-3 py-2 text-right text-mm-black/60">
                ${board.rows.reduce((s, r) => s + r.pending, 0).toFixed(0)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <PrizeDraw entrants={board.entrants} />
    </div>
  );
}

/* Prize draw: every qualifying creator-code checkout = one entry. Winner is
   picked with crypto randomness in the browser; nothing is written to the DB —
   redraw freely until the team announces it. */
function PrizeDraw({ entrants }: { entrants: { key: string; ref: string; name: string; email: string; code: string; creator: string; days: number; booked: string }[] }) {
  const [winner, setWinner] = useState<typeof entrants[number] | null>(null);
  const [showEntries, setShowEntries] = useState(false);

  function draw() {
    if (entrants.length === 0) return;
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    setWinner(entrants[buf[0] % entrants.length]);
  }

  return (
    <div className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-display text-xl">🎟️ PRIZE DRAW — {entrants.length} ENTR{entrants.length === 1 ? "Y" : "IES"}</h3>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => setShowEntries((v) => !v)}
            className="rounded-none border-[2px] border-mm-black"
          >
            {showEntries ? "HIDE ENTRIES" : "SHOW ENTRIES"}
          </Button>
          <Button
            onClick={draw}
            disabled={entrants.length === 0}
            className="rounded-none border-[2px] border-mm-black bg-mm-lime font-display text-mm-black hover:bg-mm-lime"
          >
            {winner ? "DRAW AGAIN 🎲" : "DRAW A WINNER 🎲"}
          </Button>
        </div>
      </div>
      <p className="mt-1 text-sm text-mm-black/70">
        One entry per booking made with a creator code. Winner is picked randomly on this device and isn't saved —
        note it down before leaving the page.
      </p>

      {winner && (
        <div className="mt-4 border-[3px] border-mm-black bg-mm-lime p-5 shadow-mm">
          <p className="font-sticker text-[10px] tracking-[0.18em] text-mm-black/60">WINNER 🏆</p>
          <p className="mt-1 font-display text-2xl">{winner.name}</p>
          <p className="mt-1 text-sm font-medium">
            {winner.email} · Ref {winner.ref} · via {winner.creator} ({winner.code}) · {winner.days <= 7 ? "7-day" : "12+ day"} trip · booked {winner.booked}
          </p>
        </div>
      )}

      {showEntries && (
        entrants.length === 0 ? (
          <p className="mt-4 border-[2px] border-mm-black bg-mm-bone p-4 text-sm text-mm-black/70">
            No entries yet — they'll appear as soon as bookings come in with a creator code.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto border-[2px] border-mm-black">
            <table className="w-full min-w-[640px] border-collapse bg-mm-bone text-sm">
              <thead>
                <tr className="border-b-[2px] border-mm-black bg-mm-black text-left text-mm-bone">
                  <th className="px-3 py-2 font-sticker text-[10px] tracking-[0.15em]">GUEST</th>
                  <th className="px-3 py-2 font-sticker text-[10px] tracking-[0.15em]">EMAIL</th>
                  <th className="px-3 py-2 font-sticker text-[10px] tracking-[0.15em]">REF</th>
                  <th className="px-3 py-2 font-sticker text-[10px] tracking-[0.15em]">CREATOR</th>
                  <th className="px-3 py-2 font-sticker text-[10px] tracking-[0.15em]">TRIP</th>
                  <th className="px-3 py-2 text-right font-sticker text-[10px] tracking-[0.15em]">BOOKED</th>
                </tr>
              </thead>
              <tbody>
                {entrants.map((e) => (
                  <tr key={e.key} className={`border-b border-mm-black/20 ${winner?.key === e.key ? "bg-mm-lime/40" : ""}`}>
                    <td className="px-3 py-2 font-medium">{e.name}</td>
                    <td className="px-3 py-2">{e.email}</td>
                    <td className="px-3 py-2 font-mono text-xs">{e.ref}</td>
                    <td className="px-3 py-2">{e.creator}</td>
                    <td className="px-3 py-2">{e.days <= 7 ? "7-day" : "12+ day"}</td>
                    <td className="px-3 py-2 text-right">{e.booked}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </div>
  );
}

/* ============ ONE-CLICK BOOKING LINK GENERATOR ============ */
/* Mirrors Dhany's rooms URL builder, for ALL IN trips: pick a trip + a listed
   departure (+ optional spots and code) and it emits a direct link that lands
   on the trip page with everything preselected, scrolled to the booking form.
   Only lists real departures, so a link can never conjure an unsanctioned date. */
function BookingLinkGenerator({ refreshKey }: { refreshKey: number }) {
  const [trips, setTrips] = useState<Row[] | null>(null);
  const [departures, setDepartures] = useState<Row[] | null>(null);
  const [codes, setCodes] = useState<Row[] | null>(null);
  const [tripId, setTripId] = useState("");
  const [depDate, setDepDate] = useState("");
  const [spots, setSpots] = useState("1");
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    Promise.all([
      adminApi.list("trips", { limit: 100 }),
      adminApi.list("departures", { limit: 2000 }),
      adminApi.list("discount_codes", { limit: 2000 }),
    ])
      .then(([t, d, c]) => { setTrips(t); setDepartures(d); setCodes(c); })
      .catch((e) => toast.error(e instanceof Error ? e.message : "Could not load data"));
  }, [refreshKey]);

  const trip = trips?.find((t) => String(t.id) === tripId);
  const today = new Date().toISOString().slice(0, 10);
  const tripDepartures = useMemo(() => {
    if (!departures || !tripId) return [];
    return departures
      .filter((d) => String(d.trip_id) === tripId)
      .filter((d) => String(d.departure_date) >= today)
      .filter((d) => d.status !== "cancelled" && d.bookable === true)
      .filter((d) => (d.visibility ?? "public") === "public")
      .sort((a, b) => (String(a.departure_date) < String(b.departure_date) ? -1 : 1));
  }, [departures, tripId, today]);

  // Same origin + basename the admin itself is served from, so links work on
  // both madmonkeyhostels.com/all-in-trips and the lovable.app domain.
  const base = useMemo(() => {
    if (typeof window === "undefined") return "";
    const prefix = window.location.pathname.startsWith("/all-in-trips") ? "/all-in-trips" : "";
    return `${window.location.origin}${prefix}`;
  }, []);

  const url = useMemo(() => {
    if (!trip || !depDate) return "";
    const qs = new URLSearchParams();
    qs.set("date", depDate);
    if (Number(spots) > 1) qs.set("spots", String(Number(spots)));
    if (code.trim()) qs.set("code", code.trim().toUpperCase());
    return `${base}/${String(trip.slug)}?${qs.toString()}#booking`;
  }, [base, trip, depDate, spots, code]);

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Link copied");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy — select the link and copy manually");
    }
  }

  if (!trips || !departures) {
    return <p className="p-4 font-sticker text-[11px] tracking-[0.15em] text-mm-black/60">LOADING…</p>;
  }

  const creatorCodes = (codes ?? []).filter((c) => c.is_creator === true && c.active === true);
  const discountCodes = (codes ?? []).filter((c) => c.is_creator !== true && c.active === true);

  return (
    <div className="max-w-3xl">
      <h2 className="font-display text-2xl">ONE-CLICK BOOKING LINKS</h2>
      <p className="mt-1 text-sm text-mm-black/70">
        Pick a trip and a departure and you'll get a direct link that opens the booking form with that date
        already selected. Share it in DMs, emails or bios. Need a date that isn't listed?
        Add it first under <strong>Departures → + ADD RUN DATE</strong>.
      </p>

      <div className="mt-5 space-y-4 border-[2px] border-mm-black bg-mm-bone p-5">
        <div>
          <Label className="font-sticker text-[10px] tracking-[0.15em]">TRIP</Label>
          <select
            value={tripId}
            onChange={(e) => { setTripId(e.target.value); setDepDate(""); }}
            className="mt-1 h-11 w-full rounded-none border-[2px] border-mm-black bg-mm-paper px-2 text-sm"
          >
            <option value="">Choose a trip…</option>
            {trips.map((t) => (
              <option key={String(t.id)} value={String(t.id)}>
                {String(t.name)} ({String(t.slug)})
              </option>
            ))}
          </select>
        </div>

        <div>
          <Label className="font-sticker text-[10px] tracking-[0.15em]">DEPARTURE DATE</Label>
          <select
            value={depDate}
            onChange={(e) => setDepDate(e.target.value)}
            disabled={!tripId}
            className="mt-1 h-11 w-full rounded-none border-[2px] border-mm-black bg-mm-paper px-2 text-sm disabled:opacity-50"
          >
            <option value="">{tripId ? "Choose a departure…" : "Pick a trip first"}</option>
            {tripDepartures.map((d) => (
              <option key={String(d.id)} value={String(d.departure_date)}>
                {String(d.departure_date)} · {Number(d.spots_remaining ?? 0)} spots left
              </option>
            ))}
          </select>
          {tripId && tripDepartures.length === 0 && (
            <p className="mt-1 text-xs text-mm-black/60">
              No upcoming public departures for this trip — add one under Departures first.
            </p>
          )}
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <Label className="font-sticker text-[10px] tracking-[0.15em]">SPOTS PRESELECTED</Label>
            <select
              value={spots}
              onChange={(e) => setSpots(e.target.value)}
              className="mt-1 h-11 w-full rounded-none border-[2px] border-mm-black bg-mm-paper px-2 text-sm"
            >
              {[1, 2, 3, 4, 5].map((n) => <option key={n} value={String(n)}>{n}</option>)}
            </select>
          </div>
          <div>
            <Label className="font-sticker text-[10px] tracking-[0.15em]">CODE (OPTIONAL)</Label>
            <select
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="mt-1 h-11 w-full rounded-none border-[2px] border-mm-black bg-mm-paper px-2 text-sm"
            >
              <option value="">None</option>
              {creatorCodes.length > 0 && (
                <optgroup label="Creator tracking codes">
                  {creatorCodes.map((c) => (
                    <option key={String(c.id)} value={String(c.code)}>
                      {String(c.code)}{c.creator_name ? ` — ${String(c.creator_name)}` : ""}
                    </option>
                  ))}
                </optgroup>
              )}
              {discountCodes.length > 0 && (
                <optgroup label="Discount codes">
                  {discountCodes.map((c) => (
                    <option key={String(c.id)} value={String(c.code)}>{String(c.code)}</option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>
        </div>
      </div>

      {url && (
        <div className="mt-5 border-[3px] border-mm-black bg-mm-lime p-5 shadow-mm">
          <p className="font-sticker text-[10px] tracking-[0.18em] text-mm-black/60">GENERATED LINK</p>
          <p className="mt-2 break-all font-mono text-sm text-mm-black">{url}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={copy} className="rounded-none border-[2px] border-mm-black bg-mm-black font-display text-mm-bone hover:bg-mm-black">
              <Copy className="mr-2 h-4 w-4" /> {copied ? "COPIED ✓" : "COPY LINK"}
            </Button>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center border-[2px] border-mm-black bg-mm-paper px-4 py-2 font-display text-sm text-mm-black"
            >
              TEST IT →
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
