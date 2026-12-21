
## Discount code rules
- Whether a `discount_codes` row is usable on a trip is decided only by `discountCodeProblem` in `supabase/functions/_shared/creator-codes.ts`; `validate-discount` and `create-checkout-session` both call it. Why: the on-screen checker and the checkout must never disagree.
- Creator/partner codes (`is_creator = true`) work on every trip length; only the commission tier changes with `trips.days`, in `push-creator-commission`. Why: a code refused on some trips loses the booking and the creator credit.


## Team emails
- The day-by-day itinerary HTML in team emails is built only in `supabase/functions/_shared/itinerary.ts` from `trip_itineraries`; emails take it as an optional `itineraryHtml` and must still send when it is empty. Why: a slow or failed itinerary read must never stop a booking or reminder email.
- Who gets the departure team reminder is decided only by `supabase/functions/_shared/team-recipients.ts`, which reads the Creator Hub's public `properties` table at send time and matches hostels to `trips.stops`; `TRIP_OPS_CC` is only the fallback. Why: the hub's GM list is synced from the master sheet, a copy here goes stale.

## Smaller-crew heads-up
- Whether a departure and a booking get the smaller-crew heads-up is decided only by `supabase/functions/_shared/crew-notice.ts`, never by `departures.min_bookings_to_confirm`. Why: the threshold is a promise on the trip pages, the minimum to run a trip is a separate setting.
