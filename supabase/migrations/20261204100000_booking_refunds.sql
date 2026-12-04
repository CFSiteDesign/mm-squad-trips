-- Cancel with a refund (Charlie, 4 Dec 2026). One row per cancelled booking: what was chosen, what is owed, and what
-- Stripe has sent. Written before any money moves. Only the admin function (service role) reads or writes it.
create table if not exists public.booking_refunds (
  id uuid primary key default gen_random_uuid(),
  booking_ref text,
  stripe_session_id text not null unique,
  departure_date date,
  days_to_go integer,
  choice text not null check (choice in ('none', 'policy', 'full')),
  amount_cents integer not null default 0 check (amount_cents >= 0),
  plan jsonb not null default '[]'::jsonb,
  status text not null check (status in ('none', 'waiting', 'sending', 'sent', 'failed')),
  key_seq integer not null default 0,
  refunded_cents integer not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.booking_refunds enable row level security;
revoke all on public.booking_refunds from anon, authenticated;
grant all on public.booking_refunds to service_role;
