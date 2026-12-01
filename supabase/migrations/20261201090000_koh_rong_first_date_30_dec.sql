-- Koh Rong Ultimate Party Package: the first date is Wednesday 30 Dec 2026
-- (task "limit december dates", 1 Dec 2026). The 2, 9, 16 and 23 Dec
-- departures had no bookings. They are closed (bookable false), not deleted:
-- the package page, the home page card and checkout all skip a date that
-- isn't bookable, and the admin can reopen one if plans change.
update public.departures d
set bookable = false
from public.trips t
where t.id = d.trip_id
  and t.slug = 'cambodia-post-festival'
  and d.departure_date between date '2026-12-02' and date '2026-12-23'
  and not exists (select 1 from public.bookings b where b.departure_id = d.id);
