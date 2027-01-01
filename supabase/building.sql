-- Building work: stages the client agrees to, inspections by someone who isn't the builder, objections,
-- the site diary, and the checks done on builders.
-- Run after sales-and-accounts.sql and commission.sql, once. Then run realtime.sql (again, if you already have).
--
-- What the database makes sure of, whatever the website sends:
--   Only the client can agree to a stage. Changing its terms, or the builder, asks them again.
--   Only a stage that was agreed to, finished and inspected can have its money asked for, approved or paid,
--   and never more than its budget.
--   The client has 7 days to object to an inspection. While an objection is open, that stage's money stays put.
--   Only the client can close an objection. A second inspection needs a different inspector.
--   Inspections and diary lines can't be changed once they are recorded. The time comes from the database.

begin;

-- ---------- Shapes ----------

-- A list of short texts, such as photo ids
create function public.valid_texts(list jsonb, most int, longest int) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(list) = 'array' and jsonb_array_length(list) <= most
    and not exists (select 1 from jsonb_array_elements(list) x where jsonb_typeof(x) <> 'string' or length(x #>> '{}') not between 1 and longest)
$$;

-- Each check is {"on": "2026-12-25", "ref": "private note"}
create function public.valid_builder_checks(checks jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare c record;
begin
  if jsonb_typeof(checks) is distinct from 'object' or length(checks::text) > 4000 then return false; end if;
  for c in select * from jsonb_each(checks) loop
    if c.key not in ('identity', 'company', 'references', 'work', 'body') then return false; end if;
    if coalesce(c.value->>'on', '') !~ '^\d{4}-\d{2}-\d{2}$' then return false; end if;
    perform (c.value->>'on')::date;
  end loop;
  return true;
exception when others then return false;
end $$;

create function public.valid_compared(compared jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(compared) = 'object'
    and not exists (select 1 from jsonb_each_text(compared) c where c.key not in ('walls', 'openings', 'levels') or c.value is null or c.value not in ('yes', 'no', 'skipped'))
$$;

create function public.valid_spot(spot jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select spot is null or case when jsonb_typeof(spot->'lat') = 'number' and jsonb_typeof(spot->'lng') = 'number' and jsonb_typeof(spot->'within') = 'number'
    then (spot->>'lat')::numeric between -90 and 90 and (spot->>'lng')::numeric between -180 and 180 and (spot->>'within')::numeric between 0 and 100000 and length(spot::text) < 200 else false end
$$;

-- "Today" for people in Zimbabwe, where the day starts two hours before the database's own
create function public.zim_day(t timestamptz default now()) returns date
language sql stable set search_path = '' as $$ select (t at time zone 'Africa/Harare')::date $$;

-- ---------- Tables ----------

create table public.builders (
  -- The one in src/data/providers.ts when the company is listed there
  id text primary key check (id ~ '^[a-z0-9-]{1,40}$'),
  name text not null check (length(name) between 1 and 80),
  town text not null check (length(town) between 1 and 60),
  about text not null default '' check (length(about) <= 500),
  phone text not null default '' check (length(phone) <= 40),
  works jsonb not null default '[]' check (public.valid_texts(works, 12, 200)),
  checks jsonb not null default '{}' check (public.valid_builder_checks(checks)),
  listed boolean not null default false
);

alter table public.accounts
  add column builder text references public.builders (id) on delete restrict,
  -- The house as it is written in its link for the stand
  add column house text not null default '' check (length(house) <= 8000 and house ~ '^[A-Za-z0-9._-]*$');

create table public.milestones (
  id text primary key check (length(id) between 1 and 80),
  owner uuid default auth.uid() references auth.users (id) on delete set null,
  account_id text not null references public.accounts (id) on delete restrict,
  step int not null default 1 check (step between 1 and 1000),
  name text not null check (length(name) between 1 and 80),
  deliverable text not null check (length(deliverable) between 1 and 500),
  evidence text not null check (length(evidence) between 1 and 500),
  due date not null,
  budget numeric(12, 2) not null check (budget > 0),
  agreed date,
  ready date
);
create index on public.milestones (account_id);

create table public.inspections (
  id text primary key check (length(id) between 1 and 80),
  owner uuid default auth.uid() references auth.users (id) on delete set null,
  milestone_id text not null references public.milestones (id) on delete restrict,
  inspector text not null check (length(inspector) between 1 and 80),
  papers text not null default '' check (length(papers) <= 120),
  day date not null,
  second boolean not null default false,
  result text check (result in ('pass', 'conditional', 'fail')),
  recorded timestamptz,
  compared jsonb not null default '{}' check (public.valid_compared(compared)),
  measured text not null default '' check (length(measured) <= 1000),
  notes text not null default '' check (length(notes) <= 2000),
  photos jsonb not null default '[]' check (public.valid_texts(photos, 12, 80)),
  check ((result is null) = (recorded is null))
);
create index on public.inspections (milestone_id);
create unique index one_booking on public.inspections (milestone_id) where result is null;

create table public.objections (
  id text primary key,
  milestone_id text not null references public.milestones (id) on delete restrict,
  -- One objection for each inspection
  inspection_id text not null unique references public.inspections (id) on delete restrict,
  reason text not null check (length(reason) between 1 and 1000),
  day date not null default public.zim_day(),
  status text not null default 'open' check (status in ('open', 'mediation', 'settled')),
  settled date,
  outcome text not null default '',
  check ((status = 'settled') = (settled is not null))
);
create unique index one_open_objection on public.objections (milestone_id) where status <> 'settled';

create table public.updates (
  id text primary key check (length(id) between 1 and 80),
  owner uuid default auth.uid() references auth.users (id) on delete set null,
  account_id text not null references public.accounts (id) on delete restrict,
  at timestamptz not null default now(),
  note text not null check (length(note) between 1 and 1000),
  workers int not null default 0 check (workers between 0 and 500),
  materials text not null default '' check (length(materials) <= 500),
  video text not null default '' check (length(video) <= 500 and (video = '' or video ~ '^https://')),
  photos jsonb not null default '[]' check (public.valid_texts(photos, 12, 80)),
  spot jsonb check (public.valid_spot(spot))
);
create index on public.updates (account_id);

-- Photos are kept apart, so that a page can load its text first and each photo when it is looked at
create table public.pictures (
  id text primary key check (length(id) between 1 and 80),
  owner uuid default auth.uid() references auth.users (id) on delete set null,
  account_id text not null references public.accounts (id) on delete restrict,
  src text not null check (length(src) < 700000 and src ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$'),
  created_at timestamptz not null default now()
);

-- The finished stage a payment is for. Empty for anything else, such as materials bought before the work.
alter table public.entries add column milestone_id text references public.milestones (id) on delete restrict;
create index on public.entries (milestone_id);

do $$
declare t text;
begin
  foreach t in array array['builders', 'milestones', 'inspections', 'objections', 'updates', 'pictures'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "staff only" on public.%I for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()))', t);
  end loop;
end $$;

grant insert, update on public.builders to authenticated;
grant update (builder, house) on public.accounts to authenticated;
-- "agreed" is missing on purpose: only client_agree() sets it
grant insert, delete on public.milestones to authenticated;
grant update (step, name, deliverable, evidence, due, budget, ready) on public.milestones to authenticated;
grant insert, delete on public.inspections to authenticated;
grant update (day, result, compared, measured, notes, photos) on public.inspections to authenticated;
grant insert on public.updates, public.pictures to authenticated;
-- Staff can read objections, but only the client can write or close one

-- ---------- Where a stage stands ----------

-- Agreed to, finished, and its last inspection was passed
create function public.stage_passed(p_milestone text) returns boolean
language sql stable set search_path = '' as $$
  select coalesce((
    select m.agreed is not null and m.ready is not null
      and (select i.result <> 'fail' from public.inspections i where i.milestone_id = m.id and i.result is not null order by i.recorded desc limit 1)
    from public.milestones m where m.id = p_milestone), false)
$$;

create function public.stage_on_hold(p_milestone text) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.objections where milestone_id = p_milestone and status <> 'settled')
$$;

-- As in check_entry: "authenticated" is staff working in the app, anything else is one of the functions below
create function public.check_milestone() returns trigger
language plpgsql set search_path = '' as $$
declare by_staff boolean := current_user = 'authenticated';
begin
  if tg_op = 'DELETE' then
    if old.agreed is not null then raise exception 'The client has agreed to this stage, so it can''t be removed' using errcode = 'P0001'; end if;
    return old;
  end if;
  if not by_staff then return new; end if;

  if tg_op = 'INSERT' then
    if new.agreed is not null or new.ready is not null then raise exception 'Only the client can agree to a stage' using errcode = 'P0001'; end if;
    if not exists (select 1 from public.accounts where id = new.account_id and status = 'open' and purpose = 'build') then
      raise exception 'Open a building account first' using errcode = 'P0001';
    end if;
    return new;
  end if;

  if (new.name, new.deliverable, new.evidence, new.due, new.budget) is distinct from (old.name, old.deliverable, old.evidence, old.due, old.budget) then
    if exists (select 1 from public.inspections where milestone_id = old.id and result <> 'fail') then
      raise exception 'This stage has passed its inspection, so it can''t be changed' using errcode = 'P0001';
    end if;
    new.agreed := null;
  end if;
  if new.ready is distinct from old.ready then
    if new.agreed is null then raise exception 'The client has to agree to this stage first' using errcode = 'P0001'; end if;
    if new.ready is null and public.stage_passed(old.id) then raise exception 'This stage has passed its inspection, so it can''t be changed' using errcode = 'P0001'; end if;
  end if;
  return new;
end $$;
create trigger check_milestone before insert or update or delete on public.milestones for each row execute function public.check_milestone();

create function public.check_inspection() returns trigger
language plpgsql set search_path = '' as $$
declare
  m public.milestones;
  builder_name text;
  before text;
begin
  if tg_op = 'DELETE' then
    if old.result is not null then raise exception 'This inspection is recorded, so it can''t be removed' using errcode = 'P0001'; end if;
    return old;
  end if;
  select * into m from public.milestones where id = new.milestone_id for update;
  if m.agreed is null then raise exception 'The client has to agree to this stage first' using errcode = 'P0001'; end if;

  if tg_op = 'INSERT' then
    if new.result is not null then raise exception 'Book the inspection first' using errcode = 'P0001'; end if;
    if m.ready is null then raise exception 'Mark the stage as finished first' using errcode = 'P0001'; end if;
    select b.name into builder_name from public.accounts a join public.builders b on b.id = a.builder where a.id = m.account_id;
    if lower(trim(new.inspector)) = lower(trim(builder_name)) then raise exception 'The builder can''t inspect their own work' using errcode = 'P0001'; end if;
    new.second := public.stage_on_hold(m.id);
    if new.second then
      select i.inspector into before from public.inspections i where i.milestone_id = m.id and i.result is not null order by i.recorded desc limit 1;
      if lower(trim(new.inspector)) = lower(trim(before)) then raise exception 'A second inspection needs a different inspector' using errcode = 'P0001'; end if;
    elsif public.stage_passed(m.id) then
      raise exception 'This stage has already passed its inspection' using errcode = 'P0001';
    end if;
    return new;
  end if;

  if old.result is not null then raise exception 'This inspection is recorded, so it can''t be changed' using errcode = 'P0001'; end if;
  if new.result is not null then
    if new.day > public.zim_day() then raise exception 'The day of this inspection hasn''t come yet' using errcode = 'P0001'; end if;
    if trim(new.measured) = '' or jsonb_array_length(new.photos) = 0 then raise exception 'Add what was measured and at least one photo' using errcode = 'P0001'; end if;
    if new.result <> 'pass' and trim(new.notes) = '' then raise exception 'Write what has to be put right' using errcode = 'P0001'; end if;
    new.recorded := now();
  end if;
  return new;
end $$;
create trigger check_inspection before insert or update or delete on public.inspections for each row execute function public.check_inspection();

-- Work that didn't pass goes back to the builder. If the client had objected, they were right.
create function private.after_inspection() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.result = 'fail' and old.result is null then
    update public.milestones set ready = null where id = new.milestone_id;
    update public.objections set status = 'settled', settled = public.zim_day(), outcome = 'The second inspection found work to put right.'
    where milestone_id = new.milestone_id and status <> 'settled';
  end if;
  return null;
end $$;
create trigger after_inspection after update on public.inspections for each row execute function private.after_inspection();

-- The client agreed to have it built by someone. A different builder needs their yes again.
create function private.after_builder() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.milestones m set agreed = null where m.account_id = new.id and m.agreed is not null
    and not exists (select 1 from public.inspections i where i.milestone_id = m.id and i.result <> 'fail');
  return null;
end $$;
create trigger after_builder after update on public.accounts for each row when (new.builder is distinct from old.builder) execute function private.after_builder();

create function public.check_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.accounts where id = new.account_id and status = 'open') then raise exception 'Open this account first' using errcode = 'P0001'; end if;
  new.at := now();
  return new;
end $$;
create trigger check_update before insert on public.updates for each row execute function public.check_update();

-- ---------- Money for a stage ----------

-- As in commission.sql, and now a stage's money waits for its inspection
create or replace function public.check_entry() returns trigger
language plpgsql set search_path = '' as $$
declare
  by_staff boolean := current_user = 'authenticated';
  held numeric;
  asked numeric;
  account_status text;
  m public.milestones;
begin
  -- One change at a time per account, so two payments can't both use the same money
  select status into account_status from public.accounts where id = new.account_id for update;
  if account_status is distinct from 'open' then raise exception 'Open this account first' using errcode = 'P0001'; end if;

  if new.milestone_id is not null and new.status in ('requested', 'approved', 'paid') then
    if public.stage_on_hold(new.milestone_id) then raise exception 'The client has objected to this stage, so its money is on hold' using errcode = 'P0001'; end if;
    if not public.stage_passed(new.milestone_id) then raise exception 'This stage hasn''t passed its inspection yet' using errcode = 'P0001'; end if;
  end if;

  if tg_op = 'INSERT' then
    if by_staff and new.status not in ('confirmed', 'requested') then
      raise exception 'Only the client can report a deposit or approve spending' using errcode = 'P0001';
    end if;
    if new.milestone_id is not null then
      select * into m from public.milestones where id = new.milestone_id;
      if new.kind <> 'out' or m.account_id is distinct from new.account_id then raise exception 'That stage belongs to another account' using errcode = 'P0001'; end if;
      select coalesce(sum(amount), 0) into asked from public.entries where milestone_id = m.id and status <> 'declined';
      if asked + new.amount > m.budget then raise exception 'That is more than what is left of the budget for this stage' using errcode = 'P0001'; end if;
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

-- ---------- Clients ----------

-- p_seen is what was on their screen. If staff changed the stage meanwhile, they have to read it again.
create function public.client_agree(p_milestone text, p_seen jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.milestones;
begin
  select * into m from public.milestones where id = p_milestone for update;
  if m.id is null then raise exception 'No such stage' using errcode = '42501'; end if;
  perform private.my_account(m.account_id);
  if m.agreed is not null then return; end if;
  if (p_seen->>'name', p_seen->>'deliverable', p_seen->>'evidence', (p_seen->>'due')::date, (p_seen->>'budget')::numeric)
    is distinct from (m.name, m.deliverable, m.evidence, m.due, m.budget::numeric) then
    raise exception 'This stage has just been changed. Read it again before you agree' using errcode = 'P0001';
  end if;
  update public.milestones set agreed = public.zim_day() where id = m.id;
end $$;

create function public.client_object(p_milestone text, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.milestones;
  i public.inspections;
begin
  select * into m from public.milestones where id = p_milestone;
  if m.id is null then raise exception 'No such stage' using errcode = '42501'; end if;
  perform private.my_account(m.account_id);
  -- A payment and an objection can't pass each other
  perform 1 from public.accounts where id = m.account_id for update;
  select * into i from public.inspections where milestone_id = m.id and result is not null order by recorded desc limit 1;
  if not public.stage_passed(m.id) then raise exception 'There is no finished inspection to object to' using errcode = 'P0001'; end if;
  if i.second or exists (select 1 from public.objections where inspection_id = i.id) then raise exception 'You have already objected to this inspection' using errcode = 'P0001'; end if;
  if public.zim_day(i.recorded) + 7 < public.zim_day() then raise exception 'The 7 days to object are over' using errcode = 'P0001'; end if;
  if (select coalesce(sum(amount), 0) from public.entries where milestone_id = m.id and status = 'paid') >= m.budget then raise exception 'This stage has already been paid' using errcode = 'P0001'; end if;
  insert into public.objections (id, milestone_id, inspection_id, reason) values ('o-' || gen_random_uuid(), m.id, i.id, trim(p_reason));
end $$;

create function public.client_answer_objection(p_objection text, p_next text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  o public.objections;
  m public.milestones;
begin
  select * into o from public.objections where id = p_objection for update;
  if o.id is null then raise exception 'No such objection' using errcode = '42501'; end if;
  select * into m from public.milestones where id = o.milestone_id;
  perform private.my_account(m.account_id);
  if o.status = 'settled' then raise exception 'This objection is already closed' using errcode = 'P0001'; end if;
  if p_next = 'settled' then
    update public.objections set status = 'settled', settled = public.zim_day(), outcome = 'Closed by the client.' where id = o.id;
  elsif p_next = 'mediation' and o.status = 'open' then
    if not (select i.second from public.inspections i where i.milestone_id = m.id and i.result is not null order by i.recorded desc limit 1) then
      raise exception 'Wait for the second inspection first' using errcode = 'P0001';
    end if;
    update public.objections set status = 'mediation' where id = o.id;
  else
    raise exception 'That step isn''t allowed' using errcode = 'P0001';
  end if;
end $$;

-- One photo, for staff and for the client whose building work it shows
create function public.picture(p_id text) returns text
language sql stable security definer set search_path = '' as $$
  select p.src from public.pictures p where p.id = p_id and (public.is_staff()
    or exists (select 1 from public.accounts a where a.id = p.account_id and lower(trim(a.email)) = private.my_email()))
$$;

-- The days of the checks are public. The notes on where the proof is stay private.
create function private.shown_checks(checks jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(c.key, jsonb_build_object('on', c.value->'on')), '{}') from jsonb_each(checks) c
$$;

-- As in commission.sql, with the building work of the client's own accounts
create or replace function public.client_home() returns jsonb
language sql stable security definer set search_path = '' as $$
  with offers as (select * from public.purchases where lower(trim(email)) = private.my_email()),
    mine as (select * from public.accounts where lower(trim(email)) = private.my_email()),
    stages as (select * from public.milestones where account_id in (select id from mine))
  select jsonb_build_object(
    'purchases', coalesce((select jsonb_agg(to_jsonb(o)) from offers o), '[]'),
    'sales', coalesce((select jsonb_agg((to_jsonb(s) - 'owner' - 'created_at' - 'commission') || jsonb_build_object('checks', '{}'::jsonb)) from public.sales s where s.id in (select sale_id from offers)), '[]'),
    'accounts', coalesce((select jsonb_agg(to_jsonb(m) - 'owner') from mine m), '[]'),
    'entries', coalesce((select jsonb_agg(to_jsonb(e) - 'owner' - 'created_at') from public.entries e where e.account_id in (select id from mine)), '[]'),
    'milestones', coalesce((select jsonb_agg(to_jsonb(s) - 'owner') from stages s), '[]'),
    'inspections', coalesce((select jsonb_agg(to_jsonb(i) - 'owner') from public.inspections i where i.milestone_id in (select id from stages)), '[]'),
    'objections', coalesce((select jsonb_agg(to_jsonb(o)) from public.objections o where o.milestone_id in (select id from stages)), '[]'),
    'updates', coalesce((select jsonb_agg(to_jsonb(u) - 'owner') from public.updates u where u.account_id in (select id from mine)), '[]'),
    'builders', coalesce((select jsonb_agg(to_jsonb(b) || jsonb_build_object('checks', private.shown_checks(b.checks))) from public.builders b where b.id in (select builder from mine)), '[]'))
$$;

-- ---------- Everyone ----------

create function public.builder_list() returns table (id text, name text, town text, about text, phone text, works jsonb, checks jsonb)
language sql stable security definer set search_path = '' as $$
  select b.id, b.name, b.town, b.about, b.phone, b.works, private.shown_checks(b.checks) from public.builders b where b.listed order by b.name limit 500
$$;

-- ---------- Who may call what ----------

revoke execute on function public.valid_texts(jsonb, int, int), public.valid_builder_checks(jsonb), public.valid_compared(jsonb), public.valid_spot(jsonb), public.zim_day(timestamptz),
  public.stage_passed(text), public.stage_on_hold(text), public.check_milestone(), public.check_inspection(), public.check_update(),
  private.after_inspection(), private.after_builder(), private.shown_checks(jsonb),
  public.client_agree(text, jsonb), public.client_object(text, text), public.client_answer_objection(text, text), public.picture(text), public.builder_list() from public, anon, authenticated;
-- The checks on rows run as whoever writes them, so staff need the functions they use
grant execute on function public.valid_texts(jsonb, int, int), public.valid_builder_checks(jsonb), public.valid_compared(jsonb), public.valid_spot(jsonb), public.zim_day(timestamptz),
  public.stage_passed(text), public.stage_on_hold(text),
  public.client_agree(text, jsonb), public.client_object(text, text), public.client_answer_objection(text, text), public.picture(text) to authenticated;
grant execute on function public.builder_list() to anon, authenticated;

commit;
