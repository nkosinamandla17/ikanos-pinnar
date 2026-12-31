-- Ikanós Pinnâh database. Paste this whole file into the Supabase SQL editor and run it once.
--
-- Who can do what:
--   Owners     read and change only the rows they own (row level security on every table).
--   Tenants    have no access to any table. They use the tenant_* functions. invitations.sql, which has to be run
--              as well, matches them by the invitation they accepted instead of by their email address.
--   Everyone   can list advertised empty homes and apply for one. Nothing else.

begin;

-- ---------- Checks used by the tables ----------

create function public.valid_terms(terms jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare t jsonb;
begin
  if jsonb_typeof(terms) is distinct from 'array' or jsonb_array_length(terms) not between 1 and 50 then return false; end if;
  for t in select * from jsonb_array_elements(terms) loop
    if coalesce(t->>'start', '') !~ '^\d{4}-\d{2}-\d{2}$' or coalesce(t->>'end', '') !~ '^\d{4}-\d{2}-\d{2}$' then return false; end if;
    if (t->>'end')::date < (t->>'start')::date then return false; end if;
    if jsonb_typeof(t->'rent') is distinct from 'number' or (t->>'rent')::numeric not between 1 and 1000000 then return false; end if;
  end loop;
  return true;
exception when others then return false;
end $$;

-- The main room, with the home's other rooms in "more". Sizes are in feet.
create function public.valid_room(room jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(
    case when not room ? 'more' then true
      when jsonb_typeof(room->'more') <> 'array' or jsonb_array_length(room->'more') > 40 then false
      else not exists (
        select 1 from jsonb_array_elements(room->'more') r where not coalesce(
          r->>'kind' in ('living', 'kitchen', 'bedroom', 'bathroom') and jsonb_typeof(r->'w') = 'number' and jsonb_typeof(r->'d') = 'number'
          and (r->>'w')::numeric between 5.9 and 60 and (r->>'d')::numeric between 5.9 and 60, false))
    end and
    jsonb_typeof(room->'w') = 'number' and jsonb_typeof(room->'d') = 'number' and jsonb_typeof(room->'h') = 'number'
    and (room->>'w')::numeric between 8 and 60 and (room->>'d')::numeric between 8 and 60 and (room->>'h')::numeric between 7 and 20, false)
$$;

create function public.valid_photo(photo jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select photo is null or coalesce(photo->>'src' ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$' and length(photo::text) < 700000, false)
$$;

-- ---------- Tables ----------

create table public.units (
  id text primary key check (length(id) between 1 and 80),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(name) between 1 and 60),
  address text not null check (length(address) <= 120),
  beds numeric not null check (beds between 0 and 20),
  baths numeric not null check (baths between 0 and 20),
  sqft numeric not null check (sqft between 1 and 20000),
  rent numeric not null check (rent between 1 and 1000000),
  room jsonb not null check (public.valid_room(room)),
  listed boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, owner)
);

-- The (id, owner) pairs below stop anyone attaching a row to someone else's unit or lease.
create table public.leases (
  id text primary key check (length(id) between 1 and 80),
  owner uuid not null default auth.uid(),
  unit_id text not null,
  tenant text not null check (length(tenant) between 1 and 80),
  email text not null check (length(email) between 3 and 120),
  terms jsonb not null check (public.valid_terms(terms)),
  offer jsonb,
  created_at timestamptz not null default now(),
  unique (id, owner),
  foreign key (unit_id, owner) references public.units (id, owner) on delete cascade
);

create table public.payments (
  id text primary key check (length(id) between 1 and 100),
  owner uuid not null default auth.uid(),
  lease_id text not null,
  due date not null,
  amount numeric not null check (amount > 0),
  paid_on date,
  reminded_on date,
  reported_on date,
  foreign key (lease_id, owner) references public.leases (id, owner) on delete cascade
);

create table public.tickets (
  id text primary key check (length(id) between 1 and 80),
  owner uuid not null default auth.uid(),
  unit_id text not null,
  title text not null check (length(title) between 1 and 200),
  category text not null check (category in ('plumbing', 'electrical', 'heating', 'appliance', 'general')),
  priority text not null check (priority in ('urgent', 'high', 'normal')),
  status text not null default 'new' check (status in ('new', 'scheduled', 'done')),
  source text not null check (source in ('tenant', 'manager', 'sensor')),
  created date not null default current_date,
  vendor text not null default '' check (length(vendor) <= 80),
  visit date,
  closed date,
  cost numeric not null default 0 check (cost >= 0),
  photo jsonb check (public.valid_photo(photo)),
  foreign key (unit_id, owner) references public.units (id, owner) on delete cascade
);

create table public.applications (
  id text primary key check (length(id) between 1 and 80),
  owner uuid not null default auth.uid(),
  unit_id text not null,
  name text not null check (length(name) between 1 and 80),
  email text not null check (length(email) between 3 and 120),
  income numeric not null check (income between 0 and 100000000),
  credit numeric not null check (credit between 300 and 850),
  late numeric not null check (late between 0 and 12),
  created date not null default current_date,
  status text not null default 'new' check (status in ('new', 'approved', 'declined', 'moved-in')),
  done jsonb not null default '[]' check (jsonb_typeof(done) = 'array'),
  signature jsonb,
  foreign key (unit_id, owner) references public.units (id, owner) on delete cascade
);

create table public.sensors (
  id text primary key check (length(id) between 1 and 80),
  owner uuid not null default auth.uid(),
  unit_id text not null,
  device text not null,
  metric text not null,
  suffix text not null,
  category text not null,
  readings jsonb not null check (jsonb_typeof(readings) = 'array' and jsonb_array_length(readings) >= 4),
  foreign key (unit_id, owner) references public.units (id, owner) on delete cascade
);

create table public.expenses (
  id text primary key check (length(id) between 1 and 80),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  label text not null check (length(label) between 1 and 100),
  amount numeric not null check (amount > 0)
);

create table public.messages (
  id text primary key check (length(id) between 1 and 80),
  owner uuid not null default auth.uid(),
  lease_id text not null,
  sender text not null check (sender in ('manager', 'tenant')),
  body text not null check (length(body) between 1 and 2000),
  sent timestamptz not null default now(),
  foreign key (lease_id, owner) references public.leases (id, owner) on delete cascade
);

create index on public.units (owner);
create index on public.leases (owner);
create index on public.leases (unit_id);
create index on public.leases (lower(email));
create index on public.payments (owner);
create index on public.payments (lease_id);
create index on public.tickets (owner);
create index on public.tickets (unit_id);
create index on public.applications (owner);
create index on public.applications (unit_id);
create index on public.sensors (owner);
create index on public.expenses (owner);
create index on public.messages (owner);
create index on public.messages (lease_id);

-- ---------- Property owners: only their own rows. Their messages are marked "manager". ----------

do $$
declare t text;
begin
  foreach t in array array['units', 'leases', 'payments', 'tickets', 'applications', 'sensors', 'expenses', 'messages'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "owner only" on public.%I for all to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()))', t);
  end loop;
end $$;

-- A manager can't write a message in the tenant's name, or rewrite a sent one.
create policy "managers write as managers" on public.messages as restrictive for insert to authenticated with check (sender = 'manager');
revoke update on public.messages from authenticated;

-- ---------- Private helpers, not reachable from the website ----------

create schema private;
revoke all on schema private from public;

-- Only a confirmed address counts, so nobody can sign up as someone else's tenant.
create function private.my_email() returns text
language sql stable security definer set search_path = '' as $$
  select lower(email) from auth.users where id = auth.uid() and email_confirmed_at is not null
$$;

create function private.lease_start(terms jsonb) returns date language sql stable set search_path = '' as $$ select (terms->0->>'start')::date $$;
create function private.lease_end(terms jsonb) returns date language sql stable set search_path = '' as $$ select (terms->-1->>'end')::date $$;

create function private.my_lease(p_lease text) returns public.leases
language plpgsql stable security definer set search_path = '' as $$
declare l public.leases;
begin
  select * into l from public.leases where id = p_lease and lower(trim(email)) = private.my_email() and private.lease_end(terms) >= current_date;
  if l.id is null then raise exception 'No current lease for this account' using errcode = '42501'; end if;
  return l;
end $$;

-- ---------- Signed-in functions ----------

-- Adds missing rent charges up to this month. Never charges for months before the lease was entered here.
create function public.charge_rent() returns void
language sql security definer set search_path = '' as $$
  insert into public.payments (id, owner, lease_id, due, amount)
  select l.id || '-' || to_char(m, 'YYYY-MM'), l.owner, l.id, d.due, t.rent
  from public.leases l
  cross join lateral generate_series(
    greatest(date_trunc('month', current_date::timestamp) - interval '5 months', date_trunc('month', greatest(private.lease_start(l.terms), l.created_at::date)::timestamp)),
    date_trunc('month', current_date::timestamp), interval '1 month') m
  cross join lateral (select greatest(m::date, private.lease_start(l.terms)) as due) d
  join lateral (
    select (e->>'rent')::numeric as rent from jsonb_array_elements(l.terms) e
    where d.due between (e->>'start')::date and (e->>'end')::date limit 1) t on true
  where (l.owner = auth.uid() or lower(trim(l.email)) = private.my_email()) and d.due <= current_date
  on conflict (id) do nothing
$$;

-- Everything a tenant may see about their own home. Costs, scores and earlier tenants stay private.
create function public.tenant_home() returns jsonb
language sql stable security definer set search_path = '' as $$
  with mine as (
    select * from public.leases where lower(trim(email)) = private.my_email() and private.lease_end(terms) >= current_date
  )
  select jsonb_build_object(
    'units', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'name', u.name, 'address', u.address, 'beds', u.beds, 'baths', u.baths, 'sqft', u.sqft, 'rent', u.rent, 'room', u.room))
      from public.units u where u.id in (select unit_id from mine)), '[]'),
    'leases', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'unit_id', unit_id, 'tenant', tenant, 'email', email, 'terms', terms, 'offer', offer)) from mine), '[]'),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'lease_id', p.lease_id, 'due', p.due, 'amount', p.amount, 'paid_on', p.paid_on, 'reminded_on', null, 'reported_on', p.reported_on))
      from public.payments p where p.lease_id in (select id from mine)), '[]'),
    'tickets', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'unit_id', t.unit_id, 'title', t.title, 'category', t.category, 'priority', t.priority, 'status', t.status,
        'source', t.source, 'created', t.created, 'vendor', t.vendor, 'visit', t.visit, 'closed', t.closed, 'cost', 0, 'photo', null))
      from public.tickets t join mine on mine.unit_id = t.unit_id and t.created >= private.lease_start(mine.terms)), '[]'),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'lease_id', g.lease_id, 'sender', g.sender, 'body', g.body, 'sent', g.sent) order by g.sent)
      from public.messages g where g.lease_id in (select id from mine)), '[]'))
$$;

-- "I've paid" is a claim. Only the manager can record the money as received.
create function public.tenant_report_payment(p_lease text) returns void
language plpgsql security definer set search_path = '' as $$
declare l public.leases := private.my_lease(p_lease);
begin
  update public.payments set reported_on = current_date where lease_id = l.id and paid_on is null and reported_on is null;
end $$;

create function public.tenant_report_ticket(p_lease text, p_title text, p_category text, p_priority text, p_photo jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare l public.leases := private.my_lease(p_lease);
begin
  if (select count(*) from public.tickets where unit_id = l.unit_id and source = 'tenant' and created = current_date) >= 20 then
    raise exception 'Too many reports today' using errcode = 'P0001';
  end if;
  insert into public.tickets (id, owner, unit_id, title, category, priority, source, photo)
  values ('t-' || gen_random_uuid(), l.owner, l.unit_id, trim(p_title), p_category, p_priority, 'tenant', nullif(p_photo, 'null'::jsonb));
end $$;

create function public.tenant_answer_offer(p_lease text, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  l public.leases := private.my_lease(p_lease);
  first_day date;
begin
  select * into l from public.leases where id = l.id for update; -- a double tap must not add two terms
  if l.offer->>'status' is distinct from 'sent' then raise exception 'There is no offer to answer' using errcode = 'P0001'; end if;
  if p_accept then
    first_day := private.lease_end(l.terms) + 1;
    update public.leases set offer = null, terms = l.terms || jsonb_build_array(jsonb_build_object(
      'start', first_day::text,
      'end', ((first_day + make_interval(months => (l.offer->>'months')::int))::date - 1)::text,
      'rent', (l.offer->>'rent')::numeric)) where id = l.id;
  else
    update public.leases set offer = l.offer || '{"status": "declined"}' where id = l.id;
  end if;
end $$;

create function public.tenant_send_message(p_lease text, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare l public.leases := private.my_lease(p_lease);
begin
  if (select count(*) from public.messages where lease_id = l.id and sender = 'tenant' and sent > now() - interval '1 hour') >= 60 then
    raise exception 'Too many messages' using errcode = 'P0001';
  end if;
  insert into public.messages (id, owner, lease_id, sender, body) values ('m-' || gen_random_uuid(), l.owner, l.id, 'tenant', trim(p_body));
end $$;

-- ---------- Public functions ----------

create function public.listings() returns table (id text, name text, address text, beds numeric, baths numeric, sqft numeric, rent numeric, room jsonb)
language sql stable security definer set search_path = '' as $$
  select u.id, u.name, u.address, u.beds, u.baths, u.sqft, u.rent, u.room from public.units u
  where u.listed and not exists (select 1 from public.leases l where l.unit_id = u.id and private.lease_end(l.terms) >= current_date)
  order by u.created_at desc limit 200
$$;

create function public.apply_for_unit(p_unit text, p_name text, p_email text, p_income numeric, p_credit numeric, p_late numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare unit_owner uuid;
begin
  select u.owner into unit_owner from public.units u join public.listings() v on v.id = u.id where u.id = p_unit;
  if unit_owner is null then raise exception 'This home is no longer available' using errcode = 'P0001'; end if;
  if exists (select 1 from public.applications a where a.unit_id = p_unit and lower(a.email) = lower(trim(p_email)) and a.status in ('new', 'approved')) then
    raise exception 'You have already applied for this home' using errcode = 'P0001';
  end if;
  if (select count(*) from public.applications a where a.unit_id = p_unit and a.created = current_date) >= 50 then
    raise exception 'This home has had too many applications today' using errcode = 'P0001';
  end if;
  insert into public.applications (id, owner, unit_id, name, email, income, credit, late)
  values ('a-' || gen_random_uuid(), unit_owner, p_unit, trim(p_name), trim(p_email), p_income, p_credit, p_late);
end $$;

-- ---------- Who may call what ----------

revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function public.valid_terms(jsonb), public.valid_room(jsonb), public.valid_photo(jsonb) to authenticated;
grant execute on function public.charge_rent(), public.tenant_home(), public.tenant_report_payment(text), public.tenant_report_ticket(text, text, text, text, jsonb),
  public.tenant_answer_offer(text, boolean), public.tenant_send_message(text, text) to authenticated;
grant execute on function public.listings(), public.apply_for_unit(text, text, text, numeric, numeric, numeric) to anon, authenticated;

commit;
