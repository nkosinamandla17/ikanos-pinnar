-- Service providers: electricians, plumbers, builders and others, and the portfolios they make with our help.
-- Run after building.sql, once. Then run realtime.sql (again, if you already have).
--
-- What the database makes sure of, whatever the website sends:
--   People can change only their own portfolio, which is the one with their confirmed email address.
--   Visitors see only what staff have read and put on the website. Later changes wait until staff have read them too.
--   Only staff can record a check.
--   Nobody can send a portfolio without agreeing to the commission of that day.
--   Phone numbers, email addresses, people to call and messages never reach visitors.
--   A provider sees who asked for them, and the customer's contact details once staff pass the request on.

begin;

-- ---------- Shapes ----------

create function public.valid_trade_jobs(jobs jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare j jsonb;
begin
  if jsonb_typeof(jobs) is distinct from 'array' or jsonb_array_length(jobs) > 8 then return false; end if;
  for j in select * from jsonb_array_elements(jobs) loop
    if not coalesce(length(j->>'id') between 1 and 80 and length(j->>'title') between 1 and 80 and length(j->>'place') <= 80 and length(j->>'about') <= 500
      and j->>'who' in ('customer', 'team', 'family', 'training') and (j->>'year')::int between 1950 and 2100 and public.valid_texts(j->'photos', 4, 80), false) then return false; end if;
  end loop;
  return true;
exception when others then return false;
end $$;

create function public.valid_people(people jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(people) = 'array' and jsonb_array_length(people) <= 3
    then not exists (select 1 from jsonb_array_elements(people) p where not coalesce(length(p->>'name') between 1 and 80 and length(p->>'phone') between 5 and 40, false)) else false end
$$;

-- Each check is {"on": "2026-12-25", "ref": "private note"}
create function public.valid_trade_checks(checks jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare c record;
begin
  if jsonb_typeof(checks) is distinct from 'object' or length(checks::text) > 4000 then return false; end if;
  for c in select * from jsonb_each(checks) loop
    if c.key not in ('identity', 'training', 'references', 'work') then return false; end if;
    if coalesce(c.value->>'on', '') !~ '^\d{4}-\d{2}-\d{2}$' then return false; end if;
    perform (c.value->>'on')::date;
  end loop;
  return true;
exception when others then return false;
end $$;

-- ---------- Tables ----------

create table public.trades (
  id text primary key check (id ~ '^[a-z0-9-]{1,40}$'),
  -- Whoever confirms this address can change the portfolio. Empty when staff look after it for them.
  email text not null default '' check (length(email) <= 120),
  name text not null check (length(name) between 1 and 80),
  trade text not null check (trade in ('electrician', 'plumber', 'builder', 'contractor', 'carpenter', 'roofer', 'tiler', 'painter', 'welder', 'solar')),
  town text not null check (length(town) between 1 and 60),
  travel text not null default '' check (length(travel) <= 120),
  about text not null default '' check (length(about) <= 800),
  since int check (since between 1950 and 2100),
  skills jsonb not null default '[]' check (public.valid_texts(skills, 16, 60)),
  training jsonb not null default '[]' check (public.valid_texts(training, 8, 160)),
  jobs jsonb not null default '[]' check (public.valid_trade_jobs(jobs)),
  phone text not null default '' check (length(phone) <= 40),
  people jsonb not null default '[]' check (public.valid_people(people)),
  -- [{"from": "us" or "them", "body": ..., "at": ...}]. Only trade_write() adds to it.
  notes jsonb not null default '[]' check (jsonb_typeof(notes) = 'array'),
  -- The day they asked us to read it
  sent date,
  -- {"percent": 5, "on": "2027-01-02"}: the commission they agreed to when they first sent it
  agreed jsonb check (agreed is null or coalesce((agreed->>'percent')::numeric between 0 and 50 and length(agreed->>'on') = 10, false)),
  -- What visitors see: a copy of the version staff read
  shown jsonb check (shown is null or coalesce(jsonb_typeof(shown) = 'object' and length(shown::text) < 20000 and public.valid_trade_jobs(shown->'jobs'), false)),
  checks jsonb not null default '{}' check (public.valid_trade_checks(checks)),
  created date not null default public.zim_day()
);
create unique index one_portfolio on public.trades (lower(trim(email))) where trim(email) <> '';

-- A photo belongs to a client's building work or to a portfolio
alter table public.pictures alter column account_id drop not null;
alter table public.pictures add column trade_id text references public.trades (id) on delete cascade;
alter table public.pictures add check ((account_id is null) <> (trade_id is null));
create index on public.pictures (trade_id);

alter table public.trades enable row level security;
revoke all on public.trades from anon, authenticated;
create policy "staff only" on public.trades for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));
-- "notes" is missing from the second line on purpose: a message must not be changed afterwards
grant select, insert, delete on public.trades to authenticated;
grant update (email, name, trade, town, travel, about, since, skills, training, jobs, phone, people, sent, shown, checks) on public.trades to authenticated;

-- Photos nobody uses any more are thrown away, a day later so that one being saved right now stays
create function private.tidy_trade_pictures() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.pictures p where p.trade_id = new.id and p.created_at < now() - interval '1 day'
    and not exists (select 1 from jsonb_array_elements(new.jobs || coalesce(new.shown->'jobs', '[]')) j where j->'photos' ? p.id);
  return null;
end $$;
create trigger tidy after update of jobs, shown on public.trades for each row execute function private.tidy_trade_pictures();

-- ---------- The provider's own portfolio ----------

create function private.my_trade() returns public.trades
language plpgsql security definer set search_path = '' as $$
declare t public.trades;
begin
  select * into t from public.trades where lower(trim(email)) = private.my_email() for update;
  if t.id is null then raise exception 'Start your portfolio first' using errcode = 'P0001'; end if;
  return t;
end $$;

create function public.save_portfolio(p_id text, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me text := private.my_email();
  old public.trades;
  n public.trades;
begin
  if me is null then raise exception 'Confirm your email address first' using errcode = 'P0001'; end if;
  select * into old from public.trades where lower(trim(email)) = me for update;
  n := old;
  n.name := trim(p->>'name'); n.trade := p->>'trade'; n.town := trim(p->>'town'); n.travel := trim(coalesce(p->>'travel', '')); n.about := trim(coalesce(p->>'about', ''));
  n.since := (p->>'since')::int; n.skills := p->'skills'; n.training := p->'training'; n.jobs := p->'jobs'; n.phone := trim(coalesce(p->>'phone', '')); n.people := p->'people';
  if old.id is null then
    if (select count(*) from public.trades where created = public.zim_day()) >= 200 then
      raise exception 'Too many people started a portfolio today. Please try again tomorrow' using errcode = 'P0001';
    end if;
    insert into public.trades (id, email, name, trade, town, travel, about, since, skills, training, jobs, phone, people)
    values (p_id, me, n.name, n.trade, n.town, n.travel, n.about, n.since, n.skills, n.training, n.jobs, n.phone, n.people);
  else
    -- Something new to read means it has to be sent again
    if (n.name, n.trade, n.town, n.travel, n.about, n.since, n.skills, n.training, n.jobs) is distinct from (old.name, old.trade, old.town, old.travel, old.about, old.since, old.skills, old.training, old.jobs) then
      n.sent := null;
    end if;
    update public.trades set name = n.name, trade = n.trade, town = n.town, travel = n.travel, about = n.about, since = n.since, skills = n.skills, training = n.training, jobs = n.jobs, phone = n.phone, people = n.people, sent = n.sent
    where id = old.id;
  end if;
end $$;

create function public.send_portfolio(p_percent numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.trades := private.my_trade();
begin
  if t.agreed is null and p_percent is distinct from private.usual('service') then
    raise exception 'The commission has changed since you opened this page. Read it again, then send' using errcode = 'P0001';
  end if;
  if t.phone = '' or jsonb_array_length(t.skills) = 0 or not exists (select 1 from jsonb_array_elements(t.jobs) j where jsonb_array_length(j->'photos') > 0) then
    raise exception 'Finish the first three steps before you send it' using errcode = 'P0001';
  end if;
  update public.trades set sent = public.zim_day(), agreed = coalesce(t.agreed, jsonb_build_object('percent', p_percent, 'on', public.zim_day())) where id = t.id;
end $$;

-- Always theirs to take down, without asking
create function public.hide_portfolio() returns void
language plpgsql security definer set search_path = '' as $$
declare t public.trades := private.my_trade();
begin
  update public.trades set shown = null, sent = null where id = t.id;
end $$;

-- A message between a provider and us. Staff say so when they write as staff.
create function public.trade_write(p_trade text, p_body text, p_staff boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.trades;
begin
  if p_staff then
    if not public.is_staff() then raise exception 'Only for staff' using errcode = '42501'; end if;
    select * into t from public.trades where id = p_trade for update;
    if t.id is null then raise exception 'This portfolio is gone' using errcode = 'P0001'; end if;
  else
    t := private.my_trade();
  end if;
  if length(trim(p_body)) not between 1 and 2000 then raise exception 'Write something first' using errcode = 'P0001'; end if;
  if jsonb_array_length(t.notes) >= 500 then raise exception 'This conversation is full. Please call us' using errcode = 'P0001'; end if;
  update public.trades set notes = t.notes || jsonb_build_object('from', case when p_staff then 'us' else 'them' end, 'body', trim(p_body), 'at', now()) where id = t.id;
end $$;

-- Photos for a portfolio, from its owner or from staff who help
create function public.add_trade_picture(p_id text, p_trade text, p_src text) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.trades;
begin
  if public.is_staff() then select * into t from public.trades where id = p_trade for update; else t := private.my_trade(); end if;
  if t.id is distinct from p_trade then raise exception 'This portfolio is gone' using errcode = 'P0001'; end if;
  if (select count(*) from public.pictures where trade_id = t.id) >= 80 then
    raise exception 'That''s the most photos for one day. Please try again tomorrow' using errcode = 'P0001';
  end if;
  insert into public.pictures (id, trade_id, src) values (p_id, t.id, p_src);
end $$;

-- What a provider sees: their portfolio, and who asked for them
create function public.trade_home() returns jsonb
language sql stable security definer set search_path = '' as $$
  with mine as (select * from public.trades where lower(trim(email)) = private.my_email())
  select jsonb_build_object(
    'trades', coalesce((select jsonb_agg(to_jsonb(t) || jsonb_build_object('checks', private.shown_checks(t.checks))) from mine t), '[]'),
    -- Before we pass a request on, they see what is needed and where, but not who asks
    'jobs', coalesce((select jsonb_agg(to_jsonb(j) || case when j.status = 'new' then '{"name": "", "email": "", "phone": ""}'::jsonb else '{}' end)
      from public.jobs j where j.provider_id in (select id from mine) and j.status <> 'closed'), '[]'))
$$;

-- ---------- Everyone ----------

create function public.trade_list() returns table (id text, shown jsonb, checks jsonb)
language sql stable security definer set search_path = '' as $$
  select t.id, t.shown, private.shown_checks(t.checks) from public.trades t where t.shown is not null order by t.id limit 500
$$;

-- As in building.sql. Photos in a portfolio that is on the website are for everyone.
create or replace function public.picture(p_id text) returns text
language sql stable security definer set search_path = '' as $$
  select p.src from public.pictures p where p.id = p_id and (public.is_staff()
    or exists (select 1 from public.accounts a where a.id = p.account_id and lower(trim(a.email)) = private.my_email())
    or exists (select 1 from public.trades t where t.id = p.trade_id and (lower(trim(t.email)) = private.my_email()
      or exists (select 1 from jsonb_array_elements(t.shown->'jobs') j where j->'photos' ? p.id))))
$$;

-- ---------- Who may call what ----------

revoke execute on function public.valid_trade_jobs(jsonb), public.valid_people(jsonb), public.valid_trade_checks(jsonb), private.tidy_trade_pictures(), private.my_trade(),
  public.save_portfolio(text, jsonb), public.send_portfolio(numeric), public.hide_portfolio(), public.trade_write(text, text, boolean), public.add_trade_picture(text, text, text), public.trade_home(), public.trade_list() from public, anon, authenticated;
grant execute on function public.valid_trade_jobs(jsonb), public.valid_people(jsonb), public.valid_trade_checks(jsonb),
  public.save_portfolio(text, jsonb), public.send_portfolio(numeric), public.hide_portfolio(), public.trade_write(text, text, boolean), public.add_trade_picture(text, text, text), public.trade_home() to authenticated;
grant execute on function public.trade_list(), public.picture(text) to anon, authenticated;

commit;
