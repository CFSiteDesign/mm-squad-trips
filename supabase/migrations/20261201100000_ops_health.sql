-- Morning health check (1 Dec 2026). The Experience Database asks ALL IN once a day
-- "is anything stuck?" through the ops-health function (signed like allin-sync, no
-- shared password), and emails a person only when something needs one.
--
-- 1. webhook_errors: stripe-webhook answered 200 and only wrote console.error when a
--    balance payment, a trip builder payment or a step after a booking save failed.
--    Those now leave a row here too, so the morning check can name them.
-- 2. ops_health_report(): every check in one read-only query. Booking refs only,
--    never guest names or emails. Service role only. It also says when the last
--    creator-code booking was made, so the morning check can tell whether the
--    Revenue Hub has heard about it.
-- 3. push-creator-commission every night. Its own comments promised a "nightly
--    resync", but none was ever scheduled, so a push that failed once was never
--    retried: no creator commission reached the Revenue Hub after 16 Sep 2026
--    (14 creator-code bookings since).

create table if not exists public.webhook_errors (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  event_id text,
  event_type text,
  kind text,
  session_id text,
  stage text not null,            -- 'handler' (nothing saved) or 'after_save' (booking saved, a later step failed)
  message text not null,
  resolved_at timestamptz
);
create index if not exists webhook_errors_created_at_idx on public.webhook_errors (created_at desc);
alter table public.webhook_errors enable row level security;
revoke all on public.webhook_errors from anon, authenticated;

create or replace function public.ops_health_report()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with
  -- Payments that ops were told didn't save, and still have no booking.
  lost as (
    select distinct l.metadata->>'session_id' as session_id, min(l.created_at) as at
    from email_send_log l
    where l.template_name = 'booking_not_saved_ops'
      and l.created_at > now() - interval '14 days'
      and not exists (select 1 from bookings b where b.stripe_session_id = l.metadata->>'session_id')
    group by 1
  ),
  live as (
    select b.*, d.departure_date
    from bookings b
    left join departures d on d.id = b.departure_id
    where coalesce(b.status, '') <> 'Cancelled'
  ),
  -- One row per checkout (lead + crew share a session).
  per_booking as (
    select distinct on (coalesce(stripe_session_id, booking_ref, id::text))
      booking_ref, payment_type, balance_status, balance_amount, balance_due_date,
      balance_next_attempt_at, departure_date
    from live
    order by coalesce(stripe_session_id, booking_ref, id::text), created_at
  ),
  no_schedule as (
    select booking_ref from per_booking
    where payment_type = 'Deposit' and balance_status is null
      and (departure_date is null or departure_date >= current_date)
  ),
  overdue_charge as (
    select booking_ref from per_booking
    where balance_status = 'scheduled' and balance_next_attempt_at < now() - interval '1 day'
  ),
  failed_balance as (
    select booking_ref from per_booking
    where balance_status in ('failed', 'failed_final')
      and coalesce(balance_amount, 0) > 0
      and (departure_date is null or departure_date >= current_date - 60)
  ),
  manual_due as (
    select booking_ref from per_booking
    where balance_status = 'manual' and balance_due_date < current_date
      and (departure_date is null or departure_date >= current_date - 30)
  ),
  hooks as (
    select coalesce(kind, event_type, 'unknown') as what, stage, count(*) as n, max(created_at) as last
    from webhook_errors
    where resolved_at is null and created_at > now() - interval '7 days'
    group by 1, 2
  ),
  cron_failed as (
    select j.jobname, count(*) as n, max(r.start_time) as last, max(left(r.return_message, 160)) as msg
    from cron.job_run_details r join cron.job j using (jobid)
    where r.status = 'failed' and r.start_time > now() - interval '2 days'
    group by 1
  )
  select jsonb_build_object(
    'system', 'ALL IN',
    'checked_at', now(),
    'facts', jsonb_build_object(
      'last_creator_booking_at', (select max(b.created_at) from bookings b join discount_codes d on d.id = b.discount_code_id where d.is_creator)
    ),
    'checks', jsonb_build_array(
      jsonb_build_object('id', 'lost_payments', 'level', 'alert',
        'label', 'Paid in Stripe but no booking (ops were emailed, still not saved)',
        'count', (select count(*) from lost),
        'items', coalesce((select jsonb_agg(session_id order by at) from lost), '[]'::jsonb)),
      jsonb_build_object('id', 'webhook_errors', 'level', 'alert',
        'label', 'Stripe webhook steps that failed in the last 7 days (balance payments, trip builder, steps after a save)',
        'count', coalesce((select sum(n) from hooks), 0),
        'items', coalesce((select jsonb_agg(what || ' (' || stage || ') x' || n order by last desc) from hooks), '[]'::jsonb)),
      jsonb_build_object('id', 'no_balance_schedule', 'level', 'alert',
        'label', 'Deposit bookings with no balance scheduled (the balance would never be charged)',
        'count', (select count(*) from no_schedule),
        'items', coalesce((select jsonb_agg(booking_ref order by booking_ref) from no_schedule), '[]'::jsonb)),
      jsonb_build_object('id', 'balance_charge_overdue', 'level', 'alert',
        'label', 'Balances due more than a day ago that were never attempted (is charge-trip-balances running?)',
        'count', (select count(*) from overdue_charge),
        'items', coalesce((select jsonb_agg(booking_ref order by booking_ref) from overdue_charge), '[]'::jsonb)),
      jsonb_build_object('id', 'balance_failed', 'level', 'warn',
        'label', 'Balances that failed to charge (customer service chase)',
        'count', (select count(*) from failed_balance),
        'items', coalesce((select jsonb_agg(booking_ref order by booking_ref) from failed_balance), '[]'::jsonb)),
      jsonb_build_object('id', 'manual_balance_due', 'level', 'warn',
        'label', 'Manual balances past their due date',
        'count', (select count(*) from manual_due),
        'items', coalesce((select jsonb_agg(booking_ref order by booking_ref) from manual_due), '[]'::jsonb)),
      jsonb_build_object('id', 'klaviyo_failed', 'level', 'warn',
        'label', 'Klaviyo updates that failed in the last 7 days',
        'count', (select count(*) from klaviyo_outbox where status = 'failed' and created_at > now() - interval '7 days'),
        'items', '[]'::jsonb),
      jsonb_build_object('id', 'emails_failed', 'level', 'warn',
        'label', 'Emails that failed to send in the last 2 days',
        'count', (select count(*) from email_send_log where status <> 'sent' and created_at > now() - interval '2 days'),
        'items', coalesce((select jsonb_agg(t || ' x' || n) from (
          select template_name as t, count(*) as n from email_send_log
          where status <> 'sent' and created_at > now() - interval '2 days' group by 1) e), '[]'::jsonb)),
      jsonb_build_object('id', 'cron_failed', 'level', 'alert',
        'label', 'Scheduled jobs that failed in the last 2 days',
        'count', coalesce((select sum(n) from cron_failed), 0),
        'items', coalesce((select jsonb_agg(jobname || ' x' || n || coalesce(': ' || msg, '')) from cron_failed), '[]'::jsonb))
    )
  );
$$;

revoke all on function public.ops_health_report() from public, anon, authenticated;
grant execute on function public.ops_health_report() to service_role;

-- Nightly commission resync to the Revenue Hub, 02:30 Brisbane.
select cron.unschedule('push-creator-commission-nightly') where exists (select 1 from cron.job where jobname = 'push-creator-commission-nightly');
select cron.schedule(
  'push-creator-commission-nightly',
  '30 16 * * *',
  $$
  select net.http_post(
    url := 'https://bilhhkzcmicygufsdfxi.supabase.co/functions/v1/push-creator-commission',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', public.get_cron_secret()),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);
