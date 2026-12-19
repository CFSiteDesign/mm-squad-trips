-- Admin updates (19 Dec 2026).
-- 1. A price for one departure only, set from the departures calendar ("change price").
--    Empty = the trip's month price, as before. Checkout and the trip page read it.
alter table public.departures add column if not exists price numeric;
alter table public.departures drop constraint if exists departures_price_positive;
alter table public.departures add constraint departures_price_positive check (price is null or price > 0);

-- 2. The email as it was sent, so every row in the admin Emails tab opens to show it.
alter table public.email_send_log add column if not exists html text;
