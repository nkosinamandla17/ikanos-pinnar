-- Commission: the company's share of property sales, rent, work sent to builders, suppliers and agents,
-- and payments made for clients.
-- Run after schema.sql and sales-and-accounts.sql, once. Then run realtime.sql (again, if you already have).
--
--   Commission lines are added by the database itself when money is recorded, at the rate of that day.
--   Nobody can add, change or delete one from the website. Staff can only mark it received or not charged.
--   Staff see every line. Other managers see the lines on their own rent. Nobody else sees any.
--   Money recorded before you run this file earns no commission.
--
-- Lawyers are left out on purpose. A Zimbabwean lawyer may not share fees with anyone who isn't one
-- (Legal Practitioners (Code of Conduct) By-laws, Statutory Instrument 37 of 2018, section 3(12) and (13)).

begin;

create table public.rates (
  id text primary key check (id in ('sale', 'rent', 'service', 'account')),
  percent numeric(5, 2) not null check (percent between 0 and 50)
);
-- Starting rates. Staff change them on the Commission page.
insert into public.rates values ('sale', 5), ('rent', 10), ('service', 5), ('account', 5);

-- Companies that have agreed in writing to pay. The id is the one in src/data/providers.ts.
create table public.partners (
  id text primary key check (id ~ '^[a-z0-9-]{1,40}$'),
  name text not null check (length(name) between 1 and 80),
  category text not null check (category in ('builder', 'supplier', 'agent')),
  percent numeric(5, 2) not null check (percent > 0 and percent <= 50),
  since date not null default current_date,
  active boolean not null default true
);

-- People who asked for a company through the site
create table public.jobs (
  id text primary key check (length(id) between 1 and 80),
  provider_id text not null check (provider_id ~ '^[a-z0-9-]{1,40}$'),
  name text not null check (length(name) between 1 and 80),
  email text not null check (length(email) between 3 and 120),
  phone text not null check (length(phone) between 5 and 40),
  place text not null check (length(place) between 1 and 120),
  need text not null check (length(need) between 1 and 1000),
  created date not null default current_date,
  status text not null default 'new' check (status in ('new', 'passed', 'hired', 'closed')),
  price numeric(12, 2) check (price between 1 and 100000000),
  check ((status = 'hired') = (price is not null))
);

create table public.commissions (
  id text primary key,
  source text not null references public.rates (id),
  payer text not null,
  -- The manager whose rent it is, so they can see what they owe
  payer_id uuid references auth.users (id) on delete set null,
  detail text not null,
  base numeric(14, 2) not null,
  percent numeric(5, 2) not null,
  amount numeric(14, 2) not null check (amount > 0),
  date date not null default current_date,
  status text not null default 'due' check (status in ('due', 'received', 'waived')),
  settled date,
  check ((status = 'received') = (settled is not null))
);
create index on public.commissions (payer_id);

-- What was agreed with this seller. Empty means the usual rate.
alter table public.sales add column commission numeric(5, 2) check (commission between 0 and 50);
-- The company's fee, on top of the amount. The client approves both together.
alter table public.entries add column fee numeric(12, 2) not null default 0 check (fee >= 0 and fee <= amount and (kind = 'out' or fee = 0));

do $$
declare t text;
begin
  foreach t in array array['rates', 'partners', 'jobs', 'commissions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "staff" on public.%I for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()))', t);
  end loop;
end $$;
create policy "rates are open" on public.rates for select to authenticated using (true);
create policy "own rent" on public.commissions for select to authenticated using (payer_id = (select auth.uid()));
grant update (percent) on public.rates to authenticated;
grant insert, update on public.partners to authenticated;
grant update (status, price) on public.jobs to authenticated;
grant update (status, settled) on public.commissions to authenticated;

-- ---------- Adding commission ----------

create function private.earn(p_id text, p_source text, p_payer text, p_payer_id uuid, p_detail text, p_base numeric, p_percent numeric, p_date date) returns void
language sql security definer set search_path = '' as $$
  insert into public.commissions (id, source, payer, payer_id, detail, base, percent, amount, date)
  select p_id, p_source, p_payer, p_payer_id, p_detail, p_base, p_percent, round(p_base * p_percent / 100, 2), p_date
  where round(p_base * p_percent / 100, 2) > 0
  on conflict (id) do nothing
$$;

-- Something was recorded by mistake. That can be undone until the commission on it has been received.
create function private.unearn(p_id text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.commissions where id = p_id and status = 'received') then
    raise exception 'The commission on this has already been received, so it can''t be undone' using errcode = 'P0001';
  end if;
  delete from public.commissions where id = p_id;
end $$;

create function private.usual(p_source text) returns numeric
language sql stable security definer set search_path = '' as $$ select percent from public.rates where id = p_source $$;

create function private.sale_commission() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  steps constant jsonb := '["agreement", "paid", "rates", "tax", "registered", "keys"]';
  was boolean := old.status = 'accepted' and old.done @> steps;
  is_sold boolean := new.status = 'accepted' and new.done @> steps;
  s public.sales;
begin
  if is_sold and not was then
    select * into s from public.sales where id = new.sale_id;
    perform private.earn('sale-' || new.id, 'sale', 'The seller', null, 'Sale of ' || s.name, new.amount, coalesce(s.commission, private.usual('sale')), current_date);
  elsif was and not is_sold then
    perform private.unearn('sale-' || new.id);
  end if;
  return null;
end $$;
create trigger commission after update on public.purchases for each row execute function private.sale_commission();

create function private.rent_commission() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  was boolean := tg_op = 'UPDATE' and old.paid_on is not null;
  unit_name text;
  by_staff boolean := exists (select 1 from private.staff where user_id = new.owner);
begin
  if new.paid_on is not null and not was then
    select u.name into unit_name from public.units u join public.leases l on l.unit_id = u.id where l.id = new.lease_id;
    -- Homes the company looks after: the landlord pays. Anyone else's: that manager pays.
    perform private.earn('rent-' || new.id, 'rent', case when by_staff then 'The landlord' else (select email from auth.users where id = new.owner) end, new.owner,
      unit_name || ', rent for ' || to_char(new.due, 'FMMonth YYYY'), new.amount, private.usual('rent'), new.paid_on);
  elsif new.paid_on is null and was then
    perform private.unearn('rent-' || new.id);
  end if;
  return null;
end $$;
create trigger commission after insert or update on public.payments for each row execute function private.rent_commission();

create function private.job_commission() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c public.partners;
begin
  if new.status = 'hired' and old.status <> 'hired' then
    select * into c from public.partners where id = new.provider_id and active;
    if c.id is null then raise exception 'Record this company''s commission agreement first' using errcode = 'P0001'; end if;
    perform private.earn('service-' || new.id, 'service', c.name, null, 'Work for ' || new.name || ', ' || new.place, new.price, c.percent, current_date);
  elsif new.status = 'hired' and new.price is distinct from old.price then
    raise exception 'The price is already recorded' using errcode = 'P0001';
  elsif old.status = 'hired' and new.status <> 'hired' then
    perform private.unearn('service-' || new.id);
  end if;
  return null;
end $$;
create trigger commission after update on public.jobs for each row execute function private.job_commission();

-- The fee leaves the client's money together with the payment, so it counts as received that day
create function private.account_commission() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'paid' and old.status <> 'paid' and new.fee > 0 then
    insert into public.commissions (id, source, payer, detail, base, percent, amount, date, status, settled)
    select 'account-' || new.id, 'account', a.client, a.title || ': ' || new.label, new.amount, round(new.fee / new.amount * 100, 2), new.fee, new.settled, 'received', new.settled
    from public.accounts a where a.id = new.account_id;
  end if;
  return null;
end $$;
create trigger commission after update on public.entries for each row execute function private.account_commission();

-- ---------- Existing rules that now count the fee ----------

create or replace function public.check_entry() returns trigger
language plpgsql set search_path = '' as $$
declare
  by_staff boolean := current_user = 'authenticated';
  held numeric;
  account_status text;
begin
  -- One change at a time per account, so two payments can't both use the same money
  select status into account_status from public.accounts where id = new.account_id for update;
  if account_status is distinct from 'open' then raise exception 'Open this account first' using errcode = 'P0001'; end if;

  if tg_op = 'INSERT' then
    if by_staff and new.status not in ('confirmed', 'requested') then
      raise exception 'Only the client can report a deposit or approve spending' using errcode = 'P0001';
    end if;
    return new;
  end if;

  if by_staff and not ((old.status = 'reported' and new.status = 'confirmed') or (old.status = 'approved' and new.status = 'paid')) then
    raise exception 'That step isn''t allowed. Spending needs the client''s approval first' using errcode = 'P0001';
  end if;
  if new.status = 'paid' then
    select coalesce(sum(case when status = 'confirmed' then amount when status = 'paid' then -amount - fee end), 0) into held
    from public.entries where account_id = new.account_id;
    if held < new.amount + new.fee then raise exception 'There isn''t enough money in this account' using errcode = 'P0001'; end if;
  end if;
  return new;
end $$;

-- As before, but what was agreed with the seller stays private
create or replace function public.client_home() returns jsonb
language sql stable security definer set search_path = '' as $$
  with offers as (select * from public.purchases where lower(trim(email)) = private.my_email()),
    mine as (select * from public.accounts where lower(trim(email)) = private.my_email())
  select jsonb_build_object(
    'purchases', coalesce((select jsonb_agg(to_jsonb(o)) from offers o), '[]'),
    'sales', coalesce((select jsonb_agg((to_jsonb(s) - 'owner' - 'created_at' - 'commission') || jsonb_build_object('checks', '{}'::jsonb)) from public.sales s where s.id in (select sale_id from offers)), '[]'),
    'accounts', coalesce((select jsonb_agg(to_jsonb(m) - 'owner') from mine m), '[]'),
    'entries', coalesce((select jsonb_agg(to_jsonb(e) - 'owner' - 'created_at') from public.entries e where e.account_id in (select id from mine)), '[]'))
$$;

-- ---------- Everyone ----------

-- Visitors are told which companies pay us, but not how much
create function public.partner_list() returns table (id text)
language sql stable security definer set search_path = '' as $$ select p.id from public.partners p where p.active $$;

create function public.request_service(p_provider text, p_name text, p_email text, p_phone text, p_place text, p_need text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.jobs where provider_id = p_provider and lower(email) = lower(trim(p_email)) and status in ('new', 'passed')) then
    raise exception 'You have already asked for this company' using errcode = 'P0001';
  end if;
  if (select count(*) from public.jobs where created = current_date) >= 200 then
    raise exception 'We''ve had too many requests today. Please try again tomorrow' using errcode = 'P0001';
  end if;
  insert into public.jobs (id, provider_id, name, email, phone, place, need)
  values ('j-' || gen_random_uuid(), p_provider, trim(p_name), trim(p_email), trim(p_phone), trim(p_place), trim(p_need));
end $$;

revoke execute on function private.earn(text, text, text, uuid, text, numeric, numeric, date), private.unearn(text), private.usual(text),
  private.sale_commission(), private.rent_commission(), private.job_commission(), private.account_commission(),
  public.partner_list(), public.request_service(text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.partner_list(), public.request_service(text, text, text, text, text, text) to anon, authenticated;

commit;
