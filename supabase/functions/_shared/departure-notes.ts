// A one-off change to a single departure, in the words the guest sees (Koh Rong package New Year's Eve, brief
// 17 Dec 2026). The package page shows it as a pop-up when the date is picked, and the guest's confirmation email
// carries it, so both say the same thing. The team's day-by-day for the date lives in trip_itineraries (edition =
// the date). No imports: the page imports this file too.

export type DepartureHeadsUp = { title: string; body: string };

const NOTES: Record<string, DepartureHeadsUp> = {
  "cambodia-post-festival@2026-12-30": {
    title: "HEADS UP!",
    body: "The itinerary will be slightly different on this departure date. New Year's Eve will be Koh Rong Boat Party with the after party at Mad Monkey instead of Soundgarden, and your beach day will be Day 3. It's gonna be epic!",
  },
};

/** The heads-up for this trip on this departure date, or null. */
export function departureHeadsUp(slug: string | null | undefined, departureDate: string | null | undefined): DepartureHeadsUp | null {
  if (!slug || !departureDate) return null;
  return NOTES[`${slug.toLowerCase()}@${departureDate.slice(0, 10)}`] ?? null;
}
