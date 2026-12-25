-- Homes and stands for sale, offers to buy, money held for clients, and news posts.
-- Run schema.sql first, then paste this whole file into the Supabase SQL editor and run it once.
--
-- Who can do what:
--   Staff      sell property, record checks and keep client accounts. You add staff by hand (see README).
--              Signing up never makes anyone staff, so strangers can't list "verified" stands or hold money.
--   Clients    use the client_* functions, matched by confirmed email. Only they can approve spending.
--   Everyone   can see advertised property and make an offer. Nothing else.

begin;

create table private.staff (user_id uuid primary key references auth.users (id) on delete cascade);

create function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.staff where user_id = auth.uid())
$$;

-- Each check is {"on": "2026-12-25", "ref": "private note"}
create function public.valid_checks(checks jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare c record;
begin
  if jsonb_typeof(checks) is distinct from 'object' or length(checks::text) > 4000 then return false; end if;
  for c in select * from jsonb_each(checks) loop
    if c.key not in ('owner', 'seller', 'council', 'rates', 'visit', 'services', 'plans') then return false; end if;
    if coalesce(c.value->>'on', '') !~ '^\d{4}-\d{2}-\d{2}$' then return false; end if;
    perform (c.value->>'on')::date;
  end loop;
  return true;
exception when others then return false;
end $$;

-- ---------- Tables ----------
-- owner is the member of staff who added the row. Staff share all of them.

create table public.sales (
  id text primary key check (length(id) between 1 and 80),
  owner uuid default auth.uid() references auth.users (id) on delete set null,
  kind text not null check (kind in ('house', 'stand')),
  name text not null check (length(name) between 1 and 80),
  address text not null check (length(address) between 1 and 120),
  price numeric not null check (price between 1 and 100000000),
  beds numeric not null default 0 check (beds between 0 and 30),
  baths numeric not null default 0 check (baths between 0 and 30),
  area numeric not null default 0 check (area between 0 and 100000),
  land numeric not null default 0 check (land between 0 and 100000000),
  tenure text not null check (tenure in ('title', 'cession', 'sectional')),
  about text not null default '' check (length(about) <= 1000),
  checks jsonb not null default '{}' check (public.valid_checks(checks)),
  status text not null default 'available' check (status in ('available', 'offer', 'sold')),
  listed boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.purchases (
  id text primary key check (length(id) between 1 and 80),
  sale_id text not null references public.sales (id) on delete restrict,
  name text not null check (length(name) between 1 and 80),
  email text not null check (length(email) between 3 and 120),
  phone text not null check (length(phone) between 5 and 40),
  amount numeric not null check (amount between 1 and 100000000),
  funding text not null check (funding in ('cash', 'mortgage', 'instalments')),
  message text not null default '' check (length(message) <= 1000),
  created date not null default current_date,
  status text not null default 'new' check (status in ('new', 'accepted', 'declined')),
  done jsonb not null default '[]' check (jsonb_typeof(done) = 'array')
);
-- A property can't be promised to two people
create unique index one_accepted_offer on public.purchases (sale_id) where status = 'accepted';
create index on public.purchases (lower(email));

create table public.accounts (
  id text primary key check (length(id) between 1 and 80),
  owner uuid default auth.uid() references auth.users (id) on delete set null,
  client text not null check (length(client) between 1 and 80),
  email text not null check (length(email) between 3 and 120),
  country text not null check (length(country) between 1 and 60),
  purpose text not null check (purpose in ('build', 'manage', 'transfer')),
  title text not null check (length(title) between 1 and 80),
  place text not null check (length(place) between 1 and 120),
  budget numeric not null default 0 check (budget between 0 and 100000000),
  stage int not null default 0 check (stage between 0 and 5),
  status text not null default 'requested' check (status in ('requested', 'open')),
  created date not null default current_date
);
create index on public.accounts (lower(email));

create table public.entries (
  id text primary key check (length(id) between 1 and 80),
  owner uuid default auth.uid() references auth.users (id) on delete set null,
  account_id text not null references public.accounts (id) on delete restrict,
  kind text not null check (kind in ('in', 'out')),
  label text not null check (length(label) between 1 and 100),
  detail text not null default '' check (length(detail) <= 120),
  amount numeric(12, 2) not null check (amount > 0),
  date date not null default current_date,
  status text not null,
  settled date,
  photo jsonb check (public.valid_photo(photo)),
  created_at timestamptz not null default now(),
  check ((kind = 'in' and status in ('reported', 'confirmed')) or (kind = 'out' and status in ('requested', 'approved', 'declined', 'paid'))),
  check ((status in ('confirmed', 'paid')) = (settled is not null))
);
create index on public.entries (account_id);

create table public.posts (
  id text primary key check (length(id) between 1 and 80),
  owner uuid default auth.uid() references auth.users (id) on delete set null,
  kind text not null check (kind in ('news', 'video', 'tweet')),
  title text not null check (length(title) between 1 and 140),
  body text not null default '' check (length(body) <= 5000),
  link text not null default '' check (length(link) <= 500 and (link = '' or link ~ '^https://')),
  source text not null default '' check (length(source) <= 80),
  date date not null default current_date,
  published boolean not null default false,
  check (kind = 'news' or link <> '')
);

-- ---------- Staff only ----------

do $$
declare t text;
begin
  foreach t in array array['sales', 'purchases', 'accounts', 'entries', 'posts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "staff only" on public.%I for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()))', t);
  end loop;
end $$;

grant insert, update on public.sales, public.posts to authenticated;
grant update (status, done) on public.purchases to authenticated;
-- The email decides who may approve spending, so it can't be changed once the account exists.
grant insert on public.accounts to authenticated;
grant update (stage, status) on public.accounts to authenticated;
-- Lines are never deleted or edited. Only their status moves on, by the rules below.
grant insert on public.entries to authenticated;
grant update (status, settled) on public.entries to authenticated;

-- Runs as whoever makes the change: "authenticated" is staff working in the app, anything else is a client_* function.
create function public.check_entry() returns trigger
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
    select coalesce(sum(case when status = 'confirmed' then amount when status = 'paid' then -amount end), 0) into held
    from public.entries where account_id = new.account_id;
    if held < new.amount then raise exception 'There isn''t enough money in this account' using errcode = 'P0001'; end if;
  end if;
  return new;
end $$;
create trigger check_entry before insert or update on public.entries for each row execute function public.check_entry();

-- ---------- Clients and buyers, signed in ----------

create function private.my_account(p_account text) returns public.accounts
language plpgsql stable security definer set search_path = '' as $$
declare a public.accounts;
begin
  select * into a from public.accounts where id = p_account and lower(trim(email)) = private.my_email();
  if a.id is null then raise exception 'No such account' using errcode = '42501'; end if;
  return a;
end $$;

-- A buyer's own offers and a client's own accounts
create function public.client_home() returns jsonb
language sql stable security definer set search_path = '' as $$
  with offers as (select * from public.purchases where lower(trim(email)) = private.my_email()),
    mine as (select * from public.accounts where lower(trim(email)) = private.my_email())
  select jsonb_build_object(
    'purchases', coalesce((select jsonb_agg(to_jsonb(o)) from offers o), '[]'),
    'sales', coalesce((select jsonb_agg((to_jsonb(s) - 'owner' - 'created_at') || jsonb_build_object('checks', '{}'::jsonb)) from public.sales s where s.id in (select sale_id from offers)), '[]'),
    'accounts', coalesce((select jsonb_agg(to_jsonb(m) - 'owner') from mine m), '[]'),
    'entries', coalesce((select jsonb_agg(to_jsonb(e) - 'owner' - 'created_at') from public.entries e where e.account_id in (select id from mine)), '[]'))
$$;

create function public.client_request_account(p_client text, p_country text, p_purpose text, p_title text, p_place text, p_budget numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare my text := private.my_email();
begin
  if my is null then raise exception 'Confirm your email address first' using errcode = 'P0001'; end if;
  if (select count(*) from public.accounts where lower(trim(email)) = my and status = 'requested') >= 3 then
    raise exception 'You already have requests waiting for an answer' using errcode = 'P0001';
  end if;
  insert into public.accounts (id, owner, client, email, country, purpose, title, place, budget)
  values ('c-' || gen_random_uuid(), null, trim(p_client), my, trim(p_country), p_purpose, trim(p_title), trim(p_place), p_budget);
end $$;

-- "I've sent it" is a claim. Only staff can confirm that money arrived.
create function public.client_report_deposit(p_account text, p_amount numeric, p_date date, p_detail text) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.accounts := private.my_account(p_account);
begin
  if (select count(*) from public.entries where account_id = a.id and status = 'reported') >= 10 then
    raise exception 'You already have deposits waiting to be confirmed' using errcode = 'P0001';
  end if;
  insert into public.entries (id, account_id, kind, label, detail, amount, date, status)
  values ('n-' || gen_random_uuid(), a.id, 'in', 'Deposit', trim(p_detail), p_amount, p_date, 'reported');
end $$;

create function public.client_answer_spending(p_entry text, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.entries;
begin
  select * into e from public.entries where id = p_entry for update;
  if e.id is null then raise exception 'No such request' using errcode = '42501'; end if;
  perform private.my_account(e.account_id);
  if e.status <> 'requested' then raise exception 'This request has already been answered' using errcode = 'P0001'; end if;
  update public.entries set status = case when p_accept then 'approved' else 'declined' end where id = e.id;
end $$;

-- ---------- Everyone ----------

-- Dates of the checks are public. The notes on where the proof is stay private.
create function public.sale_listings() returns table (id text, kind text, name text, address text, price numeric, beds numeric, baths numeric, area numeric, land numeric, tenure text, about text, checks jsonb, status text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.kind, s.name, s.address, s.price, s.beds, s.baths, s.area, s.land, s.tenure, s.about,
    coalesce((select jsonb_object_agg(c.key, jsonb_build_object('on', c.value->'on')) from jsonb_each(s.checks) c), '{}'), s.status
  from public.sales s where s.listed and s.status <> 'sold' order by s.created_at desc limit 200
$$;

create function public.news_posts() returns table (id text, kind text, title text, body text, link text, source text, date date)
language sql stable security definer set search_path = '' as $$
  select p.id, p.kind, p.title, p.body, p.link, p.source, p.date from public.posts p where p.published order by p.date desc limit 200
$$;

create function public.make_offer(p_sale text, p_name text, p_email text, p_phone text, p_amount numeric, p_funding text, p_message text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.sales where id = p_sale and listed and status = 'available') then
    raise exception 'This property is no longer available' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.purchases where sale_id = p_sale and lower(email) = lower(trim(p_email)) and status in ('new', 'accepted')) then
    raise exception 'You have already made an offer on this property' using errcode = 'P0001';
  end if;
  if (select count(*) from public.purchases where sale_id = p_sale and created = current_date) >= 50 then
    raise exception 'This property has had too many offers today' using errcode = 'P0001';
  end if;
  insert into public.purchases (id, sale_id, name, email, phone, amount, funding, message)
  values ('p-' || gen_random_uuid(), p_sale, trim(p_name), trim(p_email), trim(p_phone), p_amount, p_funding, trim(p_message));
end $$;

-- ---------- Who may call what ----------

revoke execute on function public.is_staff(), public.valid_checks(jsonb), public.check_entry(), private.my_account(text), public.client_home(),
  public.client_request_account(text, text, text, text, text, numeric), public.client_report_deposit(text, numeric, date, text), public.client_answer_spending(text, boolean),
  public.sale_listings(), public.news_posts(), public.make_offer(text, text, text, text, numeric, text, text) from public, anon, authenticated;
grant execute on function public.is_staff(), public.valid_checks(jsonb), public.client_home(),
  public.client_request_account(text, text, text, text, text, numeric), public.client_report_deposit(text, numeric, date, text), public.client_answer_spending(text, boolean) to authenticated;
grant execute on function public.sale_listings(), public.news_posts(), public.make_offer(text, text, text, text, numeric, text, text) to anon, authenticated;

commit;
