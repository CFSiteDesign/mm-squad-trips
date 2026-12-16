// Who gets the property-team departure reminder (Kyle, 16 Dec 2026: "use the
// same standard gm list as you do for the creator hub automations, and
// reception emails").
//
// The Creator Hub keeps that list: its `properties` table holds each hostel's
// GM(s), synced from the "General Managers" tab of the master Google Sheet,
// and its emails also copy the hostel's own inbox (hostel name in lower case,
// letters and digits only, e.g. siemreap@). The table is public to read, so
// the reminder reads it live and a GM change in the sheet reaches ALL IN with
// no change here.
//
// A trip's team is the hostels it stays at (its stops). When the hub can't be
// read, or none of a trip's stops is a Mad Monkey hostel, the caller falls
// back to the old per-country list so the reminder still goes out.

const HUB_URL = "https://c--fd90b292-cf19-473f-bc93-5dfc65b19de9-prod.lovable.cloud";
const HUB_PUBLISHABLE_KEY = "sb_publishable_tsuBHkDD_28l-V8nqAYONQ_QQw9kJD7";
const HUB_TIMEOUT_MS = 6000;
const EMAIL_RE = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

export type HubProperty = { country: string | null; location: string | null; gm_email: string | null; is_active: boolean | null };

const words = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);

/** The hostel's own inbox, built the way the Creator Hub builds it. */
export const hostelInbox = (location: string) => `${location.toLowerCase().replace(/[^a-z0-9]/g, "")}@madmonkeyhostels.com`;

/** "Lombok (Kuta)" is Kuta Lombok and "Ha Giang Loop" is Ha Giang: every word of the hostel's name is in the stop's name. */
function stopIsHostel(stop: string, location: string): boolean {
  const stopWords = new Set(words(stop));
  const hostelWords = words(location);
  return hostelWords.length > 0 && hostelWords.every((w) => stopWords.has(w));
}

/**
 * GMs and hostel inboxes for the hostels a trip stays at, each address once,
 * in lower case. Empty when no stop is a hostel in that country.
 */
export function teamRecipientsForStops(stops: string[], country: string, properties: HubProperty[]): string[] {
  const out = new Set<string>();
  const wanted = country.trim().toLowerCase();
  for (const p of properties) {
    const location = (p.location ?? "").trim();
    if (!location || p.is_active === false) continue;
    if ((p.country ?? "").trim().toLowerCase() !== wanted) continue;
    if (!stops.some((s) => stopIsHostel(s, location))) continue;
    out.add(hostelInbox(location));
    for (const raw of (p.gm_email ?? "").split(/[,;]/)) {
      const email = raw.trim().toLowerCase();
      if (EMAIL_RE.test(email)) out.add(email);
    }
  }
  return [...out];
}

/** The Creator Hub's hostel list, or null when it can't be read. Never throws. */
export async function loadHubProperties(): Promise<HubProperty[] | null> {
  try {
    const res = await fetch(`${HUB_URL}/rest/v1/properties?select=country,location,gm_email,is_active`, {
      headers: { apikey: HUB_PUBLISHABLE_KEY },
      signal: AbortSignal.timeout(HUB_TIMEOUT_MS),
    });
    if (!res.ok) {
      console.warn(`Creator Hub GM list returned ${res.status}`);
      return null;
    }
    const rows = await res.json();
    return Array.isArray(rows) && rows.length ? (rows as HubProperty[]) : null;
  } catch (e) {
    console.warn("Creator Hub GM list unavailable:", e instanceof Error ? e.message : String(e));
    return null;
  }
}
