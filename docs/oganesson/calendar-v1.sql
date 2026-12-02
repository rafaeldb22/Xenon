-- Apply only to an authorized Oganesson Supabase project with migrations 001–015.
begin;

create or replace function public.xenon_calendar_v1(p_start timestamptz, p_end timestamptz)
returns table (id uuid, title text, start_at timestamptz, end_at timestamptz)
language sql stable security invoker set search_path = ''
as $$
  select n.id,
    coalesce(left(nullif(trim((regexp_match(n.content, '[^[:space:]][^\r\n]*'))[1]), ''), 120), 'Evento'),
    least(coalesce(n.remind_at, n.created_at), n.due_at),
    n.due_at
  from public.notes n
  where n.user_id = (select auth.uid())
    and not n.vault and not n.deleted and not n.archived and n.due_at is not null
    and (n.links ? 'opt:event' or substring(n.id::text, 15, 1) = '5')
    and p_end > p_start and p_end - p_start <= interval '26 hours'
    and least(coalesce(n.remind_at, n.created_at), n.due_at) < p_end
    and n.due_at >= p_start
  order by 3, n.id;
$$;
revoke all on function public.xenon_calendar_v1(timestamptz, timestamptz) from public, anon;
grant execute on function public.xenon_calendar_v1(timestamptz, timestamptz) to authenticated;

create schema if not exists xenon_bridge;
revoke all on schema xenon_bridge from public, anon, authenticated;

create or replace function xenon_bridge.notify_calendar_v1()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  previous_owner uuid;
  current_owner uuid;
begin
  if tg_op <> 'INSERT' then
    if not old.vault and not old.deleted and not old.archived and old.due_at is not null
        and (old.links ? 'opt:event' or substring(old.id::text, 15, 1) = '5') then
      previous_owner := old.user_id;
    end if;
  end if;
  if tg_op <> 'DELETE' then
    if not new.vault and not new.deleted and not new.archived and new.due_at is not null
        and (new.links ? 'opt:event' or substring(new.id::text, 15, 1) = '5') then
      current_owner := new.user_id;
    end if;
  end if;
  -- Signals carry no event contents, even when a row is deleted or archived.
  begin
    if previous_owner is not null and previous_owner is distinct from current_owner then
      perform realtime.send('{}'::jsonb, 'changed', 'xenon-calendar-v1:' || previous_owner::text, true);
    end if;
    if current_owner is not null then
      perform realtime.send('{}'::jsonb, 'changed', 'xenon-calendar-v1:' || current_owner::text, true);
    end if;
  exception when others then
    -- A Realtime outage must not prevent Oganesson from writing notes.
    raise warning 'Xenon calendar notification unavailable [%]', sqlstate;
  end;
  return null;
end;
$$;
revoke all on function xenon_bridge.notify_calendar_v1() from public, anon, authenticated;

drop trigger if exists xenon_calendar_v1_notify on public.notes;
create trigger xenon_calendar_v1_notify
after insert or update or delete on public.notes
for each row execute function xenon_bridge.notify_calendar_v1();

drop policy if exists xenon_calendar_v1_subscribe on realtime.messages;
create policy xenon_calendar_v1_subscribe on realtime.messages
for select to authenticated using (
    extension = 'broadcast'
    and (select realtime.topic()) = 'xenon-calendar-v1:' || (select auth.uid())::text
);

-- Keep this namespace private even if the project has broader Broadcast policies.
drop policy if exists xenon_calendar_v1_topic_scope on realtime.messages;
create policy xenon_calendar_v1_topic_scope on realtime.messages
as restrictive for select to authenticated using (
    (select realtime.topic()) not like 'xenon-calendar-v1:%'
    or (select realtime.topic()) = 'xenon-calendar-v1:' || (select auth.uid())::text
);

commit;
