-- Day-by-day itineraries for the new-booking email to the team (Charlie, 4 Dec 2026).
-- The days themselves are loaded straight into the database, not from this repo: the repo is public
-- and the sheets hold supplier details and notes for the team.
--
-- One row per version of a trip. edition '' is the route on sale. An older route keeps its own row with
-- booked_before, and bookings made before that moment get it.
--
-- No policies on purpose: only edge functions (service role) read it.

create table if not exists public.trip_itineraries (
  trip_slug text not null,
  edition text not null default '',
  booked_before timestamptz,
  source text not null,
  start_weekday smallint not null check (start_weekday between 0 and 6),
  days jsonb not null check (jsonb_typeof(days) = 'array'),
  updated_at timestamptz not null default now(),
  primary key (trip_slug, edition),
  check ((edition = '') = (booked_before is null))
);

alter table public.trip_itineraries enable row level security;
revoke all on public.trip_itineraries from anon, authenticated;
grant select, insert, update, delete on public.trip_itineraries to service_role;
