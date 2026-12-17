-- NIEC Secret Santa: database tables and rules.
-- Run this whole file once in the Supabase SQL editor. It is safe to run again.
--
-- How it is locked down
--   * Both tables have row level security switched on and no policies, so the
--     public website key cannot read or change them directly.
--   * The website can only call the three functions at the bottom of this file
--     (ss_state, ss_reveal, ss_admin). Each one decides what its caller may see.

-- ---------------------------------------------------------------- tables

-- Event information. Always exactly one row (id = 1).
create table if not exists public.ss_event (
  id          int primary key default 1 check (id = 1),
  title       text not null default 'NIEC Secret Santa',
  admin_hash  text,                       -- sha256 of the admin passcode (never the passcode itself)
  drawn_at    timestamptz,                -- empty until the draw has been generated
  created_at  timestamptz not null default now()
);
insert into public.ss_event (id) values (1) on conflict (id) do nothing;

-- One row per staff member.
create table if not exists public.ss_participants (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(btrim(name)) between 1 and 40),
  gives_to     uuid references public.ss_participants (id),  -- the person they buy a gift for
  revealed_at  timestamptz,                                  -- when they first opened their gift box
  device_hash  text,                                         -- the phone that opened it (hashed)
  created_at   timestamptz not null default now(),
  constraint ss_no_self check (gives_to is null or gives_to <> id)   -- nobody gets themselves
);

-- No two people with the same name.
create unique index if not exists ss_participants_name_key
  on public.ss_participants (lower(name));
-- Every person is assigned to exactly one Secret Santa.
create unique index if not exists ss_participants_gives_to_key
  on public.ss_participants (gives_to);
-- One phone can open only one name.
create unique index if not exists ss_participants_device_key
  on public.ss_participants (device_hash);

alter table public.ss_event        enable row level security;
alter table public.ss_participants enable row level security;
revoke all on public.ss_event, public.ss_participants from anon, authenticated;

-- ---------------------------------------------------------------- helpers

create or replace function public.ss_hash(p_text text)
returns text
language sql
immutable
as $$
  select encode(sha256(convert_to(p_text, 'UTF8')), 'hex');
$$;

-- ---------------------------------------------------------------- ss_state
-- What every visitor may see: the list of names, whether the draw is ready,
-- and (only for the phone that already opened a gift) their own person.

create or replace function public.ss_state(p_device text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_event public.ss_event;
  v_me    public.ss_participants;
  v_hash  text;
begin
  select * into v_event from public.ss_event where id = 1;

  if coalesce(length(p_device), 0) >= 16 then
    v_hash := public.ss_hash(p_device);
    select * into v_me from public.ss_participants where device_hash = v_hash;
  end if;

  return jsonb_build_object(
    'title', v_event.title,
    'drawn', v_event.drawn_at is not null,
    'participants', coalesce((
      select jsonb_agg(
               jsonb_build_object('id', p.id, 'name', p.name, 'opened', p.device_hash is not null)
               order by lower(p.name))
      from public.ss_participants p), '[]'::jsonb),
    'me', case when v_me.id is null then null else jsonb_build_object(
      'id', v_me.id,
      'name', v_me.name,
      'recipient', (select r.name from public.ss_participants r where r.id = v_me.gives_to))
    end
  );
end;
$$;

-- ---------------------------------------------------------------- ss_reveal
-- A staff member opens their gift box. The first phone to open a name owns
-- that name: the same phone always gets the same answer back, another phone
-- is refused, and one phone cannot open a second name.

create or replace function public.ss_reveal(p_participant uuid, p_device text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_event public.ss_event;
  v_mine  public.ss_participants;
  v_p     public.ss_participants;
  v_hash  text;
begin
  if coalesce(length(p_device), 0) < 16 then
    return jsonb_build_object('ok', false, 'code', 'bad_device');
  end if;
  v_hash := public.ss_hash(p_device);

  select * into v_event from public.ss_event where id = 1;
  if v_event.drawn_at is null then
    return jsonb_build_object('ok', false, 'code', 'not_drawn');
  end if;

  -- Has this phone already opened a different name?
  select * into v_mine from public.ss_participants where device_hash = v_hash;
  if v_mine.id is not null and v_mine.id <> p_participant then
    return jsonb_build_object('ok', false, 'code', 'device_used', 'name', v_mine.name);
  end if;

  select * into v_p from public.ss_participants where id = p_participant for update;
  if v_p.id is null then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;

  -- Was this name already opened on another phone?
  if v_p.device_hash is not null and v_p.device_hash <> v_hash then
    return jsonb_build_object('ok', false, 'code', 'taken', 'name', v_p.name);
  end if;

  update public.ss_participants
     set device_hash = v_hash,
         revealed_at = coalesce(revealed_at, now())
   where id = v_p.id;

  return jsonb_build_object(
    'ok', true,
    'name', v_p.name,
    'recipient', (select r.name from public.ss_participants r where r.id = v_p.gives_to));
exception
  when unique_violation then   -- two taps from one phone at the same moment
    return jsonb_build_object('ok', false, 'code', 'device_used');
end;
$$;

-- ---------------------------------------------------------------- ss_admin
-- Everything the admin page does. Every call must carry the admin passcode.
-- Actions: list, add, rename, remove, draw, reset, unlock.
-- Each call answers with the full, fresh list so the page can simply redraw.

create or replace function public.ss_admin(p_pass text, p_action text, p_data jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_event public.ss_event;
  v_name  text;
  v_count int;
begin
  select * into v_event from public.ss_event where id = 1;
  if v_event.admin_hash is null or p_pass is null
     or public.ss_hash(p_pass) <> v_event.admin_hash then
    perform pg_sleep(0.4);   -- slows down passcode guessing
    return jsonb_build_object('ok', false, 'code', 'unauthorized');
  end if;

  -- One admin change at a time (also makes sure the draw can only happen once).
  select * into v_event from public.ss_event where id = 1 for update;

  if p_action = 'list' then
    null;

  elsif p_action = 'add' then
    if v_event.drawn_at is not null then
      return jsonb_build_object('ok', false, 'code', 'locked');
    end if;
    for v_name in
      select left(btrim(x), 40) from jsonb_array_elements_text(coalesce(p_data -> 'names', '[]'::jsonb)) as x
    loop
      continue when v_name = '';
      insert into public.ss_participants (name) values (v_name)
      on conflict (lower(name)) do nothing;
    end loop;

  elsif p_action = 'rename' then
    v_name := left(btrim(coalesce(p_data ->> 'name', '')), 40);
    if v_name = '' then
      return jsonb_build_object('ok', false, 'code', 'bad_name');
    end if;
    begin
      update public.ss_participants set name = v_name where id = (p_data ->> 'id')::uuid;
    exception when unique_violation then
      return jsonb_build_object('ok', false, 'code', 'duplicate');
    end;

  elsif p_action = 'remove' then
    if v_event.drawn_at is not null then
      return jsonb_build_object('ok', false, 'code', 'locked');
    end if;
    delete from public.ss_participants where id = (p_data ->> 'id')::uuid;

  elsif p_action = 'draw' then
    if v_event.drawn_at is not null then
      return jsonb_build_object('ok', false, 'code', 'already_drawn');
    end if;
    select count(*) into v_count from public.ss_participants;
    if v_count < 3 then
      return jsonb_build_object('ok', false, 'code', 'too_few');
    end if;

    update public.ss_participants set gives_to = null, revealed_at = null, device_hash = null where true;  -- 'where true': Supabase refuses updates with no filter from the API

    -- The draw: put everyone in a random order around a circle, then each
    -- person gives to the next one. This always gives a valid result:
    -- nobody gets themselves, and everyone gives once and receives once.
    with shuffled as materialized (
      select id,
             row_number() over (order by gen_random_uuid()) as pos,
             count(*) over () as total
      from public.ss_participants
    )
    update public.ss_participants p
       set gives_to = nxt.id
      from shuffled cur
      join shuffled nxt on nxt.pos = (cur.pos % cur.total) + 1
     where p.id = cur.id;

    -- Double-check the result before saving it for good.
    if exists (select 1 from public.ss_participants where gives_to is null or gives_to = id)
       or (select count(distinct gives_to) from public.ss_participants) <> v_count then
      raise exception 'Secret Santa draw failed its checks';
    end if;

    update public.ss_event set drawn_at = now() where id = 1;

  elsif p_action = 'reset' then
    update public.ss_participants set gives_to = null, revealed_at = null, device_hash = null where true;  -- 'where true': Supabase refuses updates with no filter from the API
    update public.ss_event set drawn_at = null where id = 1;

  elsif p_action = 'unlock' then
    -- Lets a person open their gift again on a new phone. Their person stays the same.
    update public.ss_participants set device_hash = null where id = (p_data ->> 'id')::uuid;

  else
    return jsonb_build_object('ok', false, 'code', 'unknown_action');
  end if;

  return jsonb_build_object(
    'ok', true,
    'drawn_at', (select drawn_at from public.ss_event where id = 1),
    'participants', coalesce((
      select jsonb_agg(
               jsonb_build_object(
                 'id', p.id,
                 'name', p.name,
                 'gives_to', r.name,
                 'revealed_at', p.revealed_at,
                 'locked', p.device_hash is not null)
               order by lower(p.name))
      from public.ss_participants p
      left join public.ss_participants r on r.id = p.gives_to), '[]'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------- permissions

revoke execute on function public.ss_hash(text)               from public, anon, authenticated;
revoke execute on function public.ss_state(text)              from public;
revoke execute on function public.ss_reveal(uuid, text)       from public;
revoke execute on function public.ss_admin(text, text, jsonb) from public;

grant execute on function public.ss_state(text)              to anon, authenticated;
grant execute on function public.ss_reveal(uuid, text)       to anon, authenticated;
grant execute on function public.ss_admin(text, text, jsonb) to anon, authenticated;
