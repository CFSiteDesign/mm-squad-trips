
## Discount code rules
- Whether a `discount_codes` row is usable on a trip is decided only by `discountCodeProblem` in `supabase/functions/_shared/creator-codes.ts`; `validate-discount` and `create-checkout-session` both call it. Why: the on-screen checker and the checkout must never disagree.
- Creator/partner codes (`is_creator = true`) are limited by `trips.days`, never by trip name or country. Why: names change, the length is the business rule.


## Team emails
- The day-by-day itinerary HTML in team emails is built only in `supabase/functions/_shared/itinerary.ts` from `trip_itineraries`; emails take it as an optional `itineraryHtml` and must still send when it is empty. Why: a slow or failed itinerary read must never stop a booking or reminder email.
