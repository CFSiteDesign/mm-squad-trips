-- Guest itinerary emails (Kyle, 28 Dec 2026).
-- 1. Whether an email was opened. The token is in the email's 1x1 picture (function email-open); opened_at is filled in once.
alter table public.email_send_log add column if not exists open_token uuid;
alter table public.email_send_log add column if not exists opened_at timestamptz;
create unique index if not exists email_send_log_open_token_idx on public.email_send_log (open_token) where open_token is not null;

-- 2. When the day-by-day on its own went out, 14 to 8 days before the trip (send-departure-reminders).
alter table public.bookings add column if not exists day_by_day_sent_at timestamptz;
