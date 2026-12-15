-- LearnFS payments. Supersedes 20260207_payments.sql.
-- This Supabase project is shared by study-ai, study-python and learnfs, so
-- LearnFS tables are prefixed. user_premium belongs to study-ai.

create table public.learnfs_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  payment_request_id text not null unique,
  payment_id text,
  plan_type text not null check (plan_type in ('monthly', 'yearly')),
  amount numeric(10, 2) not null,
  status text not null default 'pending' check (status in ('pending', 'completed', 'failed')),
  instamojo_response jsonb,
  webhook_data jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  subscription_start timestamptz,
  subscription_end timestamptz
);
create index learnfs_payments_user_id_idx on public.learnfs_payments (user_id);

create table public.learnfs_user_premium (
  user_id uuid primary key references auth.users(id) on delete cascade,
  is_active boolean not null default true,
  plan_type text,
  subscription_end timestamptz, -- null = no expiry (admin grant)
  created_at timestamptz not null default now()
);

alter table public.learnfs_payments enable row level security;
alter table public.learnfs_user_premium enable row level security;

-- Payments are server-only. Premium status is readable by its owner only.
revoke all on public.learnfs_payments from anon, authenticated;
revoke all on public.learnfs_user_premium from anon, authenticated;
grant select on public.learnfs_user_premium to authenticated;
grant all on public.learnfs_payments, public.learnfs_user_premium to service_role;

create policy "Users can view own LearnFS premium" on public.learnfs_user_premium
  for select to authenticated using ((select auth.uid()) = user_id);

-- Keep access for everyone who had it through the shared table.
insert into public.learnfs_user_premium (user_id, is_active, created_at)
select user_id, true, coalesce(purchased_at, now())
from public.user_premium where is_active
on conflict (user_id) do nothing;

-- Marks a payment completed and activates premium in one transaction. The row
-- lock makes it safe for the webhook and the success page to both call it.
-- Returns the subscription end, or null if the payment is unknown.
create function public.learnfs_activate_payment(
  p_payment_request_id text,
  p_payment_id text default null,
  p_webhook_data jsonb default null
) returns timestamptz
language plpgsql security invoker set search_path = ''
as $$
declare
  pay public.learnfs_payments;
  prem public.learnfs_user_premium;
  sub_start timestamptz := now();
  sub_end timestamptz;
begin
  select * into pay from public.learnfs_payments
    where payment_request_id = p_payment_request_id for update;
  if not found then return null; end if;
  if pay.status = 'completed' then return pay.subscription_end; end if;

  insert into public.learnfs_user_premium (user_id, is_active)
    values (pay.user_id, false) on conflict (user_id) do nothing;
  select * into prem from public.learnfs_user_premium
    where user_id = pay.user_id for update;

  -- Early renewals extend the current period.
  if prem.is_active and prem.subscription_end > now() then
    sub_start := prem.subscription_end;
  end if;
  sub_end := sub_start + case pay.plan_type
    when 'yearly' then interval '365 days' else interval '30 days' end;

  update public.learnfs_payments set
    status = 'completed', payment_id = p_payment_id, webhook_data = p_webhook_data,
    completed_at = now(), subscription_start = sub_start, subscription_end = sub_end
    where id = pay.id;

  -- An active grant with no expiry stays unlimited.
  update public.learnfs_user_premium set
    is_active = true, plan_type = pay.plan_type,
    subscription_end = case when prem.is_active and prem.subscription_end is null
      then null else sub_end end
    where user_id = pay.user_id;

  return sub_end;
end;
$$;

revoke execute on function public.learnfs_activate_payment(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.learnfs_activate_payment(text, text, jsonb) to service_role;

notify pgrst, 'reload schema';
