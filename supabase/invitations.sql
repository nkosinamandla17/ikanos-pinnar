-- Property codes, invitations for tenants, and separate sides for property owners and tenants.
-- Run after schema.sql, sales-and-accounts.sql and commission.sql, and before realtime.sql. Run it once.
--
-- Who can do what:
--   Owners     make a link for a tenant of their own, cancel it, and shut a tenant out again.
--   Tenants    get in only by opening a link while signed in with a confirmed email. Their email address alone,
--              typed by an owner, no longer lets anyone in.
--   Everyone   who has a link can see which home it is for, and only until it has been used.
--
-- A property's code only says which property is meant. Knowing it gives no access to anything.

begin;

-- ---------- A code for every property ----------

-- Three letters of the name, then four signs. No vowels, so it never spells a word, and no 0, 1 or L, which are easily misread.
create function private.new_code(p_name text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  signs constant text := '23456789BCDFGHJKMNPQRSTVWXYZ';
  c text;
begin
  loop
    select left(regexp_replace(upper(p_name), '[^A-Z]', '', 'g') || 'HOM', 3) || '-' || string_agg(substr(signs, 1 + floor(random() * length(signs))::int, 1), '')
      into c from generate_series(1, 4);
    exit when not exists (select 1 from public.units where code = c);
  end loop;
  return c;
end $$;

alter table public.units add column code text;

-- One by one, so that each new code is checked against the ones before it
do $$
declare u record;
begin
  for u in select id, name from public.units where code is null loop
    execute 'update public.units set code = private.new_code($1) where id = $2' using u.name, u.id;
  end loop;
end $$;

alter table public.units
  alter column code set not null,
  add constraint units_code_key unique (code),
  add constraint units_code_check check (code ~ '^[A-Z]{3}-[2-9BCDFGHJKMNPQRSTVWXYZ]{4}$');

-- The app suggests a code. If another property already has it, or it isn't a proper one, the home gets a new one.
-- Later changes are ignored: tenants use the code as their payment reference.
create function private.keep_code() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    new.code := old.code;
  elsif new.code is null or new.code !~ '^[A-Z]{3}-[2-9BCDFGHJKMNPQRSTVWXYZ]{4}$' or exists (select 1 from public.units where code = new.code) then
    new.code := private.new_code(new.name);
  end if;
  return new;
end $$;
create trigger keep_code before insert or update on public.units for each row execute function private.keep_code();

-- ---------- Who lives in a home ----------

alter table public.leases
  add column phone text not null default '' check (length(phone) <= 30),
  add column tenant_id uuid references auth.users (id) on delete set null,
  add column joined date,
  drop constraint leases_email_check,
  add constraint leases_email_check check (email = '' or length(email) between 3 and 120);
create index on public.leases (tenant_id);

-- Tenants who already had access by their confirmed email keep it
update public.leases l set tenant_id = u.id, joined = current_date
  from auth.users u where lower(u.email) = lower(trim(l.email)) and u.email_confirmed_at is not null;

-- If the tenant's account is deleted, or they are shut out, they haven't joined any more
create function private.keep_joined() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.tenant_id is null then new.joined := null; end if;
  return new;
end $$;
create trigger keep_joined before update on public.leases for each row execute function private.keep_joined();

-- Owners fill in and change a lease, but can't put someone else's account on it
revoke insert, update on public.leases from authenticated;
grant insert (id, unit_id, tenant, email, phone, terms, offer), update (tenant, email, phone, terms, offer) on public.leases to authenticated;

-- ---------- Invitations ----------

create table public.invites (
  id text primary key default 'i-' || gen_random_uuid(),
  owner uuid not null,
  lease_id text not null,
  -- 122 random bits: nobody can guess one
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  created date not null default current_date,
  expires date not null default current_date + 14, -- the same number as in src/lib/invites.ts
  status text not null default 'sent' check (status in ('sent', 'accepted', 'cancelled')),
  foreign key (lease_id, owner) references public.leases (id, owner) on delete cascade
);
create index on public.invites (owner);
create unique index one_open_invite on public.invites (lease_id) where status = 'sent';

-- Owners read their own. They change them only through the functions below.
alter table public.invites enable row level security;
revoke all on public.invites from anon, authenticated;
grant select on public.invites to authenticated;
create policy "owner only" on public.invites for select to authenticated using (owner = (select auth.uid()));

create function private.own_lease(p_lease text) returns public.leases
language plpgsql security definer set search_path = '' as $$
declare l public.leases;
begin
  select * into l from public.leases where id = p_lease and owner = auth.uid() for update;
  if l.id is null then raise exception 'That isn''t one of your tenants' using errcode = 'P0001'; end if;
  return l;
end $$;

create function public.invite_tenant(p_lease text) returns void
language plpgsql security definer set search_path = '' as $$
declare l public.leases := private.own_lease(p_lease);
begin
  if l.tenant_id is not null then raise exception '% has already joined', l.tenant using errcode = 'P0001'; end if;
  if private.lease_end(l.terms) < current_date then raise exception 'This lease has ended' using errcode = 'P0001'; end if;
  update public.invites set status = 'cancelled' where lease_id = l.id and status = 'sent';
  insert into public.invites (owner, lease_id) values (l.owner, l.id);
end $$;

-- Takes back a link, and the access of whoever joined with it
create function public.uninvite_tenant(p_lease text) returns void
language plpgsql security definer set search_path = '' as $$
declare l public.leases := private.own_lease(p_lease);
begin
  update public.invites set status = 'cancelled' where lease_id = l.id and status <> 'cancelled';
  update public.leases set tenant_id = null where id = l.id;
end $$;

-- What a link is for, before anyone signs in. Names only while it still works.
create function public.invite_details(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case
    when i.status = 'accepted' then '{"state": "used"}'::jsonb
    when i.status = 'cancelled' then '{"state": "cancelled"}'
    when i.expires < current_date or private.lease_end(l.terms) < current_date then '{"state": "expired"}'
    else jsonb_build_object('state', 'open', 'home', u.name, 'code', u.code, 'tenant', l.tenant, 'expires', i.expires) end
  from public.invites i join public.leases l on l.id = i.lease_id join public.units u on u.id = l.unit_id
  where i.token = p_token
$$;

-- Answers with the lease that was joined
create function public.accept_invite(p_token text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  my text := private.my_email();
  i public.invites;
  l public.leases;
begin
  if my is null then raise exception 'Confirm your email address first' using errcode = 'P0001'; end if;
  -- The lease first and the invitation second, as in the functions above, so two people at once can't block each other
  select x.* into l from public.leases x join public.invites y on y.lease_id = x.id where y.token = p_token for update of x;
  select * into i from public.invites where token = p_token for update;
  if i.id is null then raise exception 'This link doesn''t work. Ask your property owner for a new one' using errcode = 'P0001'; end if;
  if i.status = 'accepted' and l.tenant_id = me then return l.id; end if; -- a double tap
  if i.owner = me then raise exception 'This is your own property. Send the link to your tenant' using errcode = 'P0001'; end if;
  if i.status = 'accepted' then raise exception 'This invitation has already been used' using errcode = 'P0001'; end if;
  if i.status = 'cancelled' then raise exception 'This invitation was cancelled. Ask your property owner for a new link' using errcode = 'P0001'; end if;
  if i.expires < current_date or private.lease_end(l.terms) < current_date then
    raise exception 'This invitation has run out. Ask your property owner for a new link' using errcode = 'P0001';
  end if;
  -- The email shows the owner which account joined
  update public.leases set tenant_id = me, joined = current_date, email = my where id = l.id;
  update public.invites set status = 'accepted' where id = i.id;
  return l.id;
end $$;

-- ---------- Tenants are now known by their account, not by an email address ----------

create or replace function private.my_lease(p_lease text) returns public.leases
language plpgsql stable security definer set search_path = '' as $$
declare l public.leases;
begin
  select * into l from public.leases where id = p_lease and tenant_id = auth.uid() and private.lease_end(terms) >= current_date;
  if l.id is null then raise exception 'No current lease for this account' using errcode = '42501'; end if;
  return l;
end $$;

create or replace function public.charge_rent() returns void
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
  where auth.uid() in (l.owner, l.tenant_id) and d.due <= current_date
  on conflict (id) do nothing
$$;

create or replace function public.tenant_home() returns jsonb
language sql stable security definer set search_path = '' as $$
  with mine as (
    select * from public.leases where tenant_id = auth.uid() and private.lease_end(terms) >= current_date
  )
  select jsonb_build_object(
    'units', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'code', u.code, 'name', u.name, 'address', u.address, 'beds', u.beds, 'baths', u.baths, 'sqft', u.sqft, 'rent', u.rent, 'room', u.room))
      from public.units u where u.id in (select unit_id from mine)), '[]'),
    'leases', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'unit_id', unit_id, 'tenant', tenant, 'email', email, 'terms', terms, 'offer', offer, 'joined', joined)) from mine), '[]'),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'lease_id', p.lease_id, 'due', p.due, 'amount', p.amount, 'paid_on', p.paid_on, 'reminded_on', null, 'reported_on', p.reported_on))
      from public.payments p where p.lease_id in (select id from mine)), '[]'),
    'tickets', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'unit_id', t.unit_id, 'title', t.title, 'category', t.category, 'priority', t.priority, 'status', t.status,
        'source', t.source, 'created', t.created, 'vendor', t.vendor, 'visit', t.visit, 'closed', t.closed, 'cost', 0, 'photo', null))
      from public.tickets t join mine on mine.unit_id = t.unit_id and t.created >= private.lease_start(mine.terms)), '[]'),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'lease_id', g.lease_id, 'sender', g.sender, 'body', g.body, 'sent', g.sent) order by g.sent)
      from public.messages g where g.lease_id in (select id from mine)), '[]'))
$$;

-- ---------- Who may call what ----------

revoke execute on function private.new_code(text), private.keep_code(), private.keep_joined(), private.own_lease(text), public.invite_tenant(text), public.uninvite_tenant(text), public.invite_details(text), public.accept_invite(text) from public, anon, authenticated;
grant execute on function public.invite_tenant(text), public.uninvite_tenant(text), public.accept_invite(text) to authenticated;
grant execute on function public.invite_details(text) to anon, authenticated;

commit;
