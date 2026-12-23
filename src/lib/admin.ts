// Thin client for the admin-api edge function. Token-gated.
import { supabase } from "@/integrations/supabase/client";
import type { RefundChoice, RefundQuote } from "../../supabase/functions/_shared/refund-policy";
import type { TripItinerary } from "../../supabase/functions/_shared/itinerary-days";

const TOKEN_KEY = "mm_admin_token";

// Preview mode (/adminpreview): serve fake rows so the layout can be reviewed
// without a login. Never writes to the real database.
export function setAdminPreview(_on: boolean) {
  // no-op: preview mode is derived from the URL so it survives module reloads
}
export function isAdminPreview() {
  try {
    return typeof window !== "undefined" && window.location.pathname.replace(/\/+$/, "").endsWith("/adminpreview");
  } catch {
    return false;
  }
}


export function getAdminToken(): string | null {
  if (isAdminPreview()) return "preview";
  try { return sessionStorage.getItem(TOKEN_KEY); } catch { return null; }
}
export function setAdminToken(token: string | null) {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch {}
}

export async function adminLogin(password: string, variant?: "student"): Promise<string> {
  const { data, error } = await supabase.functions.invoke("admin-verify", {
    body: { password, variant },
  });
  if (error) throw new Error(error.message);
  if (!data?.token) throw new Error(data?.error ?? "Login failed");
  setAdminToken(data.token);
  return data.token as string;
}

async function call<T = unknown>(body: Record<string, unknown>): Promise<T> {
  if (isAdminPreview()) {
    const { previewTables } = await import("@/lib/adminPreviewData");
    const table = body.table as AdminTable;
    if (body.op === "list") return { rows: previewTables[table] ?? [] } as T;
    throw new Error("Preview mode is read-only — log in at /admin to make changes.");
  }
  const token = getAdminToken();
  if (!token) throw new Error("Not authenticated");

  const { data, error } = await supabase.functions.invoke("admin-api", {
    body,
    headers: { Authorization: `Bearer ${token}` },
  });
  if (error) {
    const ctx = (error as Error & { context?: Response | string }).context;
    let detail: string | undefined;
    if (ctx && typeof (ctx as Response).text === "function") {
      try {
        const text = await (ctx as Response).text();
        try { detail = (JSON.parse(text) as { error?: string }).error; }
        catch { detail = text; }
      } catch { /* ignore */ }
    } else if (typeof ctx === "string") {
      try { detail = (JSON.parse(ctx) as { error?: string }).error ?? ctx; }
      catch { detail = ctx; }
    }
    throw new Error(detail || error.message);
  }
  if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
  return data as T;
}

export type AdminTable = "trips" | "departures" | "pricing_calendar" | "discount_codes" | "bookings" | "email_send_log";

export type { RefundChoice };
export type CancelQuote = { departureDate: string | null; quote: RefundQuote | null; blocked: string | null };
export type RefundResult = { status: "sent" | "failed" | "busy"; cents: number; error: string | null };
export type CancelEmails = { guest: boolean; ops: boolean };
/** The guest's day-by-day: the version they bought, undated (the page dates it from departure_date). */
export type BookingItinerary = { trip_name: string | null; departure_date: string | null; itinerary: TripItinerary | null };
export type BookingRefund = { choice: RefundChoice; amount_cents: number; refunded_cents: number; status: "none" | "waiting" | "sending" | "sent" | "failed"; last_error: string | null };

export const adminApi = {
  list: <T = Record<string, unknown>>(table: AdminTable, opts: { orderBy?: string; ascending?: boolean; limit?: number } = {}) =>
    call<{ rows: T[] }>({ table, op: "list", ...opts }).then((r) => r.rows),
  create: <T = Record<string, unknown>>(table: AdminTable, values: Record<string, unknown>) =>
    call<{ row: T }>({ table, op: "create", values }).then((r) => r.row),
  update: <T = Record<string, unknown>>(table: AdminTable, id: string, values: Record<string, unknown>) =>
    call<{ row: T }>({ table, op: "update", id, values }).then((r) => r.row),
  remove: (table: AdminTable, id: string) =>
    call<{ ok: true }>({ table, op: "delete", id }),
  /** What cancelling would give back, read live from Stripe. Changes nothing. */
  cancelQuote: async (id: string): Promise<CancelQuote> => {
    if (isAdminPreview()) {
      const { previewCancelQuote } = await import("@/lib/adminPreviewData");
      return previewCancelQuote(id);
    }
    return call<CancelQuote>({ table: "bookings", op: "cancel-quote", id });
  },
  /** Cancels every row of the booking: stops any remaining charge, frees the spots, and sends the refund if one was chosen.
   *  Then emails the guest (unless emailGuest is false) and Reden, Adel + Mark to cancel it in Cloudbeds and Rezdy (19 Dec 2026). */
  cancelBooking: (id: string, refund: RefundChoice = "none", expectedCents = 0, emailGuest = true) =>
    call<{ ok: true; spots?: number; trip?: string; refund?: RefundResult; emails?: CancelEmails }>({ table: "bookings", op: "cancel-booking", id, refund, expected_cents: expectedCents, email_guest: emailGuest }),
  /** Change the guest's email on every row of the booking (19 Dec 2026). */
  setBookingEmail: (id: string, email: string) =>
    call<{ ok: true; email: string; rows: number }>({ table: "bookings", op: "booking-email", id, email }),
  /** The email as it was sent: saved since 19 Dec 2026, older ones from Resend while it keeps them. */
  emailBody: async (id: string): Promise<{ html: string | null; source: "saved" | "resend" | null }> => {
    if (isAdminPreview()) {
      const { previewEmailBody } = await import("@/lib/adminPreviewData");
      return previewEmailBody(id);
    }
    return call<{ html: string | null; source: "saved" | "resend" | null }>({ table: "email_send_log", op: "email-get", id });
  },
  /** The refund on a cancelled booking, if there is one. */
  refundFor: async (id: string): Promise<BookingRefund | null> => {
    if (isAdminPreview()) return null;
    return call<{ refund: BookingRefund | null }>({ table: "bookings", op: "refund-get", id }).then((r) => r.refund);
  },
  retryRefund: (id: string) =>
    call<{ ok: true; refund: RefundResult }>({ table: "bookings", op: "refund-retry", id }),
  /** The guest's day-by-day, the same version the team's new-booking email shows (Reden, 6 Dec 2026). Read only. */
  itinerary: async (id: string): Promise<BookingItinerary> => {
    if (isAdminPreview()) {
      const { previewItinerary } = await import("@/lib/adminPreviewData");
      return previewItinerary(id);
    }
    return call<BookingItinerary>({ table: "bookings", op: "itinerary", id });
  },
};

// Booking sheets (Charlie, 24 Nov 2026; Drive links since 26 Nov): revenue attach the
// Google Drive link to each booking's endorsement. Only the link is stored.
export type BookingSheet = {
  id: string;
  booking_ref: string;
  /** What the link points at, e.g. "Google Sheet". */
  file_name: string;
  drive_url: string;
  uploaded_at: string;
};
// Same rules as the server, so a wrong link fails before it's sent.
export { driveLink, driveLinkProblem } from "../../supabase/functions/_shared/booking-sheets";

export const bookingSheets = {
  list: async (): Promise<BookingSheet[]> => {
    if (isAdminPreview()) {
      const { previewBookingSheets } = await import("@/lib/adminPreviewData");
      return previewBookingSheets;
    }
    return call<{ sheets: BookingSheet[] }>({ table: "bookings", op: "sheets-list" }).then((r) => r.sheets ?? []);
  },
  addLink: (bookingRef: string, url: string): Promise<BookingSheet> =>
    call<{ sheet: BookingSheet }>({ table: "bookings", op: "sheet-link-save", booking_ref: bookingRef, url }).then((r) => r.sheet),
  remove: (id: string) =>
    call<{ ok: true }>({ table: "bookings", op: "sheet-delete", id }),
};

export async function addCompBooking(values: {
  trip_id: string;
  departure_id: string;
  lead_name: string;
  lead_email: string;
  lead_phone?: string;
  lead_country?: string;
  lead_age?: string | number | null;
  notes?: string;
}) {
  const token = getAdminToken();
  if (!token) throw new Error("Not authenticated");
  const { data, error } = await supabase.functions.invoke("admin-add-comp-booking", {
    body: values,
    headers: { Authorization: `Bearer ${token}` },
  });
  if (error) {
    const ctx = (error as Error & { context?: Response | string }).context;
    let detail: string | undefined;
    if (ctx && typeof (ctx as Response).text === "function") {
      try {
        const text = await (ctx as Response).text();
        try { detail = (JSON.parse(text) as { error?: string }).error; }
        catch { detail = text; }
      } catch { /* ignore */ }
    }
    throw new Error(detail || error.message);
  }
  if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
  return (data as { row: Record<string, unknown> }).row;
}

export type MmkQueueJob = {
  id?: number;
  bookingRef?: string;
  email?: string;
  eventName?: string;
  sendAt?: string;
  status?: string;
  ruleId?: number;
  error?: string | null;
};

export async function queueMmkReminder(values: {
  email: string;
  name?: string;
  tripSlug?: string;
  tripName?: string;
  departureDate?: string;
}) {
  const token = getAdminToken();
  if (!token) throw new Error("Not authenticated");
  const { data, error } = await supabase.functions.invoke("send-test-klaviyo", {
    body: values,
    headers: { Authorization: `Bearer ${token}` },
  });
  if (error) {
    const ctx = (error as Error & { context?: Response | string }).context;
    let detail: string | undefined;
    if (ctx && typeof (ctx as Response).text === "function") {
      try {
        const text = await (ctx as Response).text();
        try { detail = (JSON.parse(text) as { error?: string }).error; }
        catch { detail = text; }
      } catch { /* ignore */ }
    }
    throw new Error(detail || error.message);
  }
  if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
  return data as {
    ok: true;
    email: string;
    bookingRef: string;
    departureDate: string;
    queued: MmkQueueJob[];
    rules: Array<{ id: number; name: string; eventName: string; offsetMinutes: number }>;
    jobs: MmkQueueJob[];
  };
}

export async function backfillMmkReminders(scopes: Array<"previous" | "ongoing" | "upcoming"> = ["upcoming"]) {
  const token = getAdminToken();
  if (!token) throw new Error("Not authenticated");
  const { data, error } = await supabase.functions.invoke("send-test-klaviyo", {
    body: { op: "backfill", scopes },
    headers: { Authorization: `Bearer ${token}` },
  });
  if (error) {
    const ctx = (error as Error & { context?: Response | string }).context;
    let detail: string | undefined;
    if (ctx && typeof (ctx as Response).text === "function") {
      try {
        const text = await (ctx as Response).text();
        try { detail = (JSON.parse(text) as { error?: string }).error; }
        catch { detail = text; }
      } catch { /* ignore */ }
    }
    throw new Error(detail || error.message);
  }
  if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
  return data as {
    ok: true;
    scanned: number;
    queued: number;
    skipped: number;
    skippedPastSendAt: number;
    skippedNoEmail: number;
    skippedAllowlist: number;
    errors: number;
  };
}

export async function listMmkReminderJobs() {
  const token = getAdminToken();
  if (!token) throw new Error("Not authenticated");
  const { data, error } = await supabase.functions.invoke("send-test-klaviyo", {
    body: { op: "jobs" },
    headers: { Authorization: `Bearer ${token}` },
  });
  if (error) {
    const ctx = (error as Error & { context?: Response | string }).context;
    let detail: string | undefined;
    if (ctx && typeof (ctx as Response).text === "function") {
      try {
        const text = await (ctx as Response).text();
        try { detail = (JSON.parse(text) as { error?: string }).error; }
        catch { detail = text; }
      } catch { /* ignore */ }
    }
    throw new Error(detail || error.message);
  }
  if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
  return (data as { jobs: MmkQueueJob[] }).jobs ?? [];
}


