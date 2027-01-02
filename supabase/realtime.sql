-- Live updates: tells people's open pages that something of theirs has changed, so they reload it at once.
-- Run last, after schema.sql, sales-and-accounts.sql, commission.sql, invitations.sql, building.sql and service-providers.sql. Safe to run again.
--
-- A message says only "changed". It never carries names or amounts. The page then asks for its data
-- in the usual way, so the usual rules decide what each person may see.
-- Topics:  user:<id>  one person's own topic     staff  everyone in private.staff

begin;

create or replace function private.tell(topics text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare t text;
begin
  for t in select distinct x from unnest(topics) x where x is not null loop
    perform realtime.send('{}'::jsonb, 'changed', t, true);
  end loop;
exception when others then
  -- A missed update only means a short wait. It must never stop a payment being recorded.
  raise warning 'Live update not sent: %', sqlerrm;
end $$;

-- The confirmed login behind an email address, if there is one
create or replace function private.topics_of(p_email text) returns text[]
language sql stable security definer set search_path = '' as $$
  select array_agg('user:' || id) from auth.users where lower(email) = lower(trim(p_email)) and email_confirmed_at is not null
$$;

create or replace function private.announce() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  homes text[];
  emails text[];
  topics text[];
begin
  if tg_table_name in ('sales', 'purchases', 'accounts', 'entries', 'posts', 'rates', 'partners', 'jobs', 'commissions', 'builders', 'milestones', 'inspections', 'objections', 'updates', 'trades') then
    -- Commission on a manager's own rent concerns that manager too
    topics := array['staff', 'user:' || (r->>'payer_id')];
    emails := case tg_table_name
      when 'purchases' then array[r->>'email']
      when 'accounts' then array[r->>'email']
      when 'trades' then array[r->>'email']
      when 'jobs' then array(select t.email from public.trades t where t.id = r->>'provider_id')
      when 'entries' then array(select a.email from public.accounts a where a.id = r->>'account_id')
      when 'milestones' then array(select a.email from public.accounts a where a.id = r->>'account_id')
      when 'updates' then array(select a.email from public.accounts a where a.id = r->>'account_id')
      when 'inspections' then array(select a.email from public.accounts a join public.milestones m on m.account_id = a.id where m.id = r->>'milestone_id')
      when 'objections' then array(select a.email from public.accounts a join public.milestones m on m.account_id = a.id where m.id = r->>'milestone_id')
      when 'builders' then array(select a.email from public.accounts a where a.builder = r->>'id')
      when 'sales' then array(select p.email from public.purchases p where p.sale_id = r->>'id')
      else '{}' end;
  else
    -- Rented homes: the owner of the row, and the tenant it concerns once they have joined
    homes := case tg_table_name
      -- Both, so that someone who is shut out is told as well
      when 'leases' then array[r->>'tenant_id', case when tg_op = 'UPDATE' then to_jsonb(old)->>'tenant_id' end]
      when 'payments' then array(select l.tenant_id::text from public.leases l where l.id = r->>'lease_id')
      when 'messages' then array(select l.tenant_id::text from public.leases l where l.id = r->>'lease_id')
      when 'tickets' then array(select l.tenant_id::text from public.leases l where l.unit_id = r->>'unit_id' and private.lease_end(l.terms) >= current_date)
      else '{}' end;
    topics := array(select 'user:' || h from unnest(homes || (r->>'owner')) h where h is not null);
    emails := '{}';
  end if;
  perform private.tell(topics || array(select unnest(private.topics_of(e)) from unnest(emails) e));
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['sales', 'purchases', 'accounts', 'entries', 'posts', 'rates', 'partners', 'jobs', 'commissions', 'builders', 'milestones', 'inspections', 'objections', 'updates', 'trades', 'units', 'leases', 'invites', 'payments', 'tickets', 'applications', 'messages'] loop
    execute format('drop trigger if exists announce on public.%I', t);
    execute format('create trigger announce after insert or update or delete on public.%I for each row execute function private.announce()', t);
  end loop;
end $$;

revoke execute on function private.tell(text[]), private.topics_of(text), private.announce() from public, anon, authenticated;

-- People can listen to their own topic, and staff to the staff topic. Nobody can send from a browser.
drop policy if exists "own live updates" on realtime.messages;
create policy "own live updates" on realtime.messages for select to authenticated using (
  extension = 'broadcast' and (
    (select realtime.topic()) = 'user:' || (select auth.uid())
    or ((select realtime.topic()) = 'staff' and (select public.is_staff()))));

commit;
