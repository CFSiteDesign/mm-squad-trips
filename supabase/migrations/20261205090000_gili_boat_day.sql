-- The Gili T boat party on the Indonesia trips is now the "boat day" (Kyle, 5 Dec 2026).
-- Only Indonesia Essentials' stops carry it: the activity name and its Gili Trawangan description.
-- Scoped to the Indonesia trips so the Koh Rong and Lan Ha Bay boat parties keep their names.
update public.trips
set stops = replace(replace(stops::text, 'Mad Monkey Boat Party', 'Mad Monkey Boat Day'), 'the boat party the whole island talks about', 'the boat day the whole island talks about')::jsonb
where slug in ('indonesia', 'indonesia-7') and stops::text ilike '%boat party%';
