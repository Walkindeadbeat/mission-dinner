-- Additive RPC API for Mission Dinner.
-- Safe to apply while the current app still writes public.sessions, visit_counts,
-- history, and hidden directly. Do not put the admin password or its hash in this
-- file or anywhere else in the repo.
--
-- After this migration, insert the hash yourself (SQL editor, not the repo):
--   insert into app_private.admin_secret (id, password_hash)
--   values (1, extensions.crypt(:password, extensions.gen_salt('bf', 10)));
-- pgcrypto bcrypt only uses the first 72 bytes of the password.
--
-- Family functions (callable by anon) only perform the session transitions the
-- app already performs, and they reject unknown restaurants, unknown family
-- members, and oversized arrays. Admin functions refuse to run unless the
-- password matches app_private.admin_secret.
--
-- Visit rollover uses America/New_York wall time so a phone clock cannot move
-- the weekly, monthly, or yearly counters.

create schema if not exists extensions;
create schema if not exists app_private;

create extension if not exists pgcrypto with schema extensions;

revoke all on schema app_private from public;
revoke all on schema app_private from anon;
revoke all on schema app_private from authenticated;

create table if not exists app_private.admin_secret (
  id integer primary key default 1,
  password_hash text not null,
  constraint admin_secret_singleton check (id = 1)
);

comment on table app_private.admin_secret is
  'Single bcrypt hash for Dad admin actions. Insert it out of band. Never commit the password or the hash.';

alter table app_private.admin_secret enable row level security;

revoke all on table app_private.admin_secret from public;
revoke all on table app_private.admin_secret from anon;
revoke all on table app_private.admin_secret from authenticated;

-- restaurant-allowlist:start
create or replace function app_private.restaurant_name(p_id text)
returns text
language sql
immutable
set search_path = ''
as $fn$
  select case
    when p_id is null or pg_catalog.char_length(p_id) > 64 then null
    when p_id = 'southern-grace-manor' then 'Southern Grace Manor'
    when p_id = 'southern-grace-coffee' then 'Southern Grace Coffee Co.'
    when p_id = 'lemon-grass' then 'Lemon Grass Thai Cuisine & Sushi Bar'
    when p_id = 'yassins' then 'Yassin’s Falafel House'
    when p_id = 'chapulines' then 'Chapulines Street Tacos'
    when p_id = 'dos-bros' then 'Dos Bros Fresh Mexican Grill'
    when p_id = 'chipotle' then 'Chipotle'
    when p_id = 'cava' then 'Cava'
    when p_id = 'la-matraca' then 'La Matraca Mexican Grill & Cantina'
    when p_id = 'petros' then 'Petro’s Chili & Chips'
    when p_id = 'super-chix' then 'Super Chix'
    when p_id = 'hot-rods' then 'Hot Rods 50’s Diner'
    when p_id = 'aubreys' then 'Aubrey’s'
    when p_id = 'blackhorse' then 'Blackhorse Pub & Brewery'
    when p_id = 'calhouns' then 'Calhoun’s'
    when p_id = 'clean-eatz' then 'Clean Eatz'
    when p_id = 'maryville-corner' then 'Maryville Corner Market & Cafe'
    when p_id = 'smoky-mountain-brewery' then 'Smoky Mountain Brewery'
    when p_id = 'texas-roadhouse' then 'Texas Roadhouse'
    when p_id = 'culvers' then 'Culver’s'
    when p_id = 'mcalisters' then 'McAlister’s Deli'
    when p_id = 'jim-n-nicks' then 'Jim ‘N Nick’s Bar-B-Q'
    when p_id = 'five-guys' then 'Five Guys'
    when p_id = 'chick-fil-a' then 'Chick-fil-A'
    when p_id = 'dsb-provisions' then 'DSB Provisions'
    when p_id = 'pinchys' then 'Pinchy’s Lobster & Raw Bar'
    when p_id = 'raven-steakhouse' then 'Raven Steakhouse & Lounge'
    when p_id = 'chop-house' then 'The Chop House'
    when p_id = 'armory' then 'The Armory'
    when p_id = 'slice-and-tap' then 'The Slice & Tap'
    when p_id = 'wells-tavern' then 'Wells Tavern'
    when p_id = 'rustic-kitchen' then 'Rustic Kitchen'
    else null
  end;
$fn$;
-- restaurant-allowlist:end

create or replace function app_private.is_family_member(p_name text)
returns boolean
language sql
immutable
set search_path = ''
as $fn$
  select p_name in ('Mom', 'Dad', 'Grace', 'Sophia', 'Kate');
$fn$;

create or replace function app_private.clean_restaurant_ids(p_ids text[], p_max integer)
returns text[]
language plpgsql
immutable
set search_path = ''
as $fn$
declare
  clean text[] := '{}'::text[];
  item text;
begin
  if p_ids is null or pg_catalog.cardinality(p_ids) > p_max then
    raise exception 'invalid restaurant list' using errcode = '22023';
  end if;
  foreach item in array p_ids loop
    if item is null or pg_catalog.char_length(item) > 64 or app_private.restaurant_name(item) is null then
      raise exception 'unknown restaurant' using errcode = '22023';
    end if;
    if not item = any(clean) then
      clean := clean || item;
    end if;
  end loop;
  return clean;
end;
$fn$;

-- coalesce and greatest are SQL syntax, not pg_catalog functions, so they stay
-- unqualified. An empty search_path still resolves them.
create or replace function app_private.family_present(
  p_current text[],
  p_member text,
  p_present boolean
)
returns text[]
language sql
stable
set search_path = ''
as $fn$
  select coalesce(pg_catalog.array_agg(member order by ord), '{}'::text[])
  from (
    select member, ord
    from pg_catalog.unnest(array['Mom', 'Dad', 'Grace', 'Sophia', 'Kate']::text[]) with ordinality as family(member, ord)
  ) names
  where (
    member = any(coalesce(p_current, '{}'::text[]))
    or (p_present and member = p_member)
  )
  and not (p_present = false and member = p_member);
$fn$;

-- Mirrors src/lib/dinnerLogic.ts nextVisitCounts, using New York wall time.
create or replace function app_private.next_visit_counts(
  p_existing_lifetime integer,
  p_existing_yearly integer,
  p_existing_monthly integer,
  p_existing_weekly integer,
  p_last_visited timestamptz,
  p_now timestamptz
)
returns table (
  lifetime integer,
  yearly integer,
  monthly integer,
  weekly integer,
  last_visited timestamptz
)
language plpgsql
stable
set search_path = ''
as $fn$
declare
  local_now timestamp;
  last_local timestamp;
  life integer;
  yr integer;
  mo integer;
  wk integer;
begin
  local_now := pg_catalog.timezone('America/New_York', p_now);
  life := greatest(coalesce(p_existing_lifetime, 0), 0);
  yr := greatest(coalesce(p_existing_yearly, 0), 0);
  mo := greatest(coalesce(p_existing_monthly, 0), 0);
  wk := greatest(coalesce(p_existing_weekly, 0), 0);
  if p_last_visited is not null then
    last_local := pg_catalog.timezone('America/New_York', p_last_visited);
    if pg_catalog.date_part('year', last_local)::integer <> pg_catalog.date_part('year', local_now)::integer then
      yr := 0;
    end if;
    if pg_catalog.date_part('year', last_local)::integer <> pg_catalog.date_part('year', local_now)::integer
       or pg_catalog.date_part('month', last_local)::integer <> pg_catalog.date_part('month', local_now)::integer then
      mo := 0;
    end if;
    if pg_catalog.date_part('isoyear', last_local)::integer <> pg_catalog.date_part('isoyear', local_now)::integer
       or pg_catalog.date_part('week', last_local)::integer <> pg_catalog.date_part('week', local_now)::integer then
      wk := 0;
    end if;
  end if;
  lifetime := life + 1;
  yearly := yr + 1;
  monthly := mo + 1;
  weekly := wk + 1;
  last_visited := p_now;
  return next;
end;
$fn$;

create or replace function app_private.admin_password_status(p_admin_password text)
returns text
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  stored text;
  matched boolean := false;
begin
  if p_admin_password is null
     or pg_catalog.char_length(p_admin_password) = 0
     or pg_catalog.octet_length(p_admin_password) > 72 then
    return 'rejected';
  end if;

  select s.password_hash into stored
  from app_private.admin_secret as s
  where s.id = 1;

  if stored is null
     or pg_catalog.left(stored, 4) not in ('$2a$', '$2b$', '$2y$') then
    return 'not-configured';
  end if;

  begin
    matched := extensions.crypt(p_admin_password, stored) is not distinct from stored;
  exception
    when others then
      matched := false;
  end;

  if matched then
    return 'ok';
  end if;
  return 'rejected';
end;
$fn$;

create or replace function app_private.assert_admin(p_admin_password text)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  status text;
begin
  status := app_private.admin_password_status(p_admin_password);
  if status = 'not-configured' then
    raise exception 'admin secret is not configured' using errcode = '28000';
  end if;
  if status is distinct from 'ok' then
    raise exception 'admin password rejected' using errcode = '28000';
  end if;
end;
$fn$;

create or replace function app_private.clear_round(
  p_expected_updated_at timestamptz,
  p_clear_selection boolean
)
returns setof public.sessions
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  rec public.sessions;
begin
  update public.sessions
  set
    mode = 'select',
    selected_ids = case
      when p_clear_selection then '{}'::text[]
      else selected_ids
    end,
    top3_ids = '{}'::text[],
    votes = '{}'::jsonb,
    winner_id = null,
    status = 'selecting',
    updated_at = pg_catalog.clock_timestamp()
  where id = 1
    and updated_at = p_expected_updated_at
  returning * into rec;

  if found then
    return next rec;
  end if;
  return;
end;
$fn$;

create or replace function public.ensure_session()
returns public.sessions
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  rec public.sessions;
begin
  insert into public.sessions (
    id,
    selected_ids,
    mode,
    top3_ids,
    votes,
    present,
    winner_id,
    status,
    updated_at
  )
  values (
    1,
    '{}'::text[],
    'select',
    '{}'::text[],
    '{}'::jsonb,
    array['Mom', 'Dad', 'Grace', 'Sophia', 'Kate']::text[],
    null,
    'selecting',
    pg_catalog.clock_timestamp()
  )
  on conflict (id) do nothing;

  select * into rec
  from public.sessions
  where id = 1;

  if not found then
    raise exception 'session row is missing' using errcode = '55000';
  end if;
  return rec;
end;
$fn$;

create or replace function public.toggle_selection(
  p_restaurant_id text,
  p_selected boolean,
  p_expected_updated_at timestamptz
)
returns setof public.sessions
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  rec public.sessions;
  next_ids text[];
begin
  if p_selected is null or p_expected_updated_at is null then
    raise exception 'invalid selection' using errcode = '22023';
  end if;
  if p_restaurant_id is null
     or pg_catalog.char_length(p_restaurant_id) > 64
     or app_private.restaurant_name(p_restaurant_id) is null then
    raise exception 'unknown restaurant' using errcode = '22023';
  end if;

  select * into rec
  from public.sessions
  where id = 1
  for update;

  if not found or rec.updated_at is distinct from p_expected_updated_at then
    return;
  end if;

  if p_selected then
    if p_restaurant_id = any(coalesce(rec.selected_ids, '{}'::text[])) then
      next_ids := coalesce(rec.selected_ids, '{}'::text[]);
    else
      next_ids := coalesce(rec.selected_ids, '{}'::text[]) || array[p_restaurant_id];
    end if;
    if pg_catalog.cardinality(next_ids) > 32 then
      raise exception 'invalid restaurant list' using errcode = '22023';
    end if;
  else
    select coalesce(pg_catalog.array_agg(item order by ord), '{}'::text[])
    into next_ids
    from pg_catalog.unnest(coalesce(rec.selected_ids, '{}'::text[])) with ordinality as picked(item, ord)
    where item is distinct from p_restaurant_id;
  end if;

  update public.sessions
  set
    selected_ids = next_ids,
    updated_at = pg_catalog.clock_timestamp()
  where id = 1
  returning * into rec;

  return next rec;
end;
$fn$;

create or replace function public.set_selection(
  p_selected_ids text[],
  p_expected_updated_at timestamptz
)
returns setof public.sessions
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  rec public.sessions;
  clean text[];
begin
  if p_expected_updated_at is null then
    raise exception 'invalid selection' using errcode = '22023';
  end if;
  clean := app_private.clean_restaurant_ids(p_selected_ids, 32);

  update public.sessions
  set
    selected_ids = clean,
    updated_at = pg_catalog.clock_timestamp()
  where id = 1
    and updated_at = p_expected_updated_at
  returning * into rec;

  if found then
    return next rec;
  end if;
  return;
end;
$fn$;

create or replace function public.set_member_present(
  p_member text,
  p_present boolean,
  p_expected_updated_at timestamptz
)
returns setof public.sessions
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  rec public.sessions;
begin
  if p_present is null or p_expected_updated_at is null then
    raise exception 'invalid present update' using errcode = '22023';
  end if;
  if p_member is null
     or pg_catalog.char_length(p_member) > 40
     or not app_private.is_family_member(p_member) then
    raise exception 'unknown family member' using errcode = '22023';
  end if;

  update public.sessions
  set
    present = app_private.family_present(present, p_member, p_present),
    updated_at = pg_catalog.clock_timestamp()
  where id = 1
    and updated_at = p_expected_updated_at
  returning * into rec;

  if found then
    return next rec;
  end if;
  return;
end;
$fn$;

create or replace function public.hide_restaurant(p_restaurant_id text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if p_restaurant_id is null
     or pg_catalog.char_length(p_restaurant_id) > 64
     or app_private.restaurant_name(p_restaurant_id) is null then
    raise exception 'unknown restaurant' using errcode = '22023';
  end if;

  insert into public.hidden (restaurant_id)
  values (p_restaurant_id)
  on conflict (restaurant_id) do nothing;

  return true;
end;
$fn$;

create or replace function public.show_restaurant(p_restaurant_id text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if p_restaurant_id is null
     or pg_catalog.char_length(p_restaurant_id) > 64
     or app_private.restaurant_name(p_restaurant_id) is null then
    raise exception 'unknown restaurant' using errcode = '22023';
  end if;

  delete from public.hidden
  where restaurant_id = p_restaurant_id;

  return true;
end;
$fn$;

create or replace function public.start_slot(
  p_winner_id text,
  p_expected_updated_at timestamptz
)
returns setof public.sessions
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  rec public.sessions;
begin
  if p_expected_updated_at is null then
    raise exception 'invalid slot start' using errcode = '22023';
  end if;
  if p_winner_id is null
     or pg_catalog.char_length(p_winner_id) > 64
     or app_private.restaurant_name(p_winner_id) is null then
    raise exception 'unknown restaurant' using errcode = '22023';
  end if;

  update public.sessions
  set
    mode = 'slot',
    winner_id = p_winner_id,
    status = 'spinning',
    updated_at = pg_catalog.clock_timestamp()
  where id = 1
    and updated_at = p_expected_updated_at
    and status = 'selecting'
    and p_winner_id = any(coalesce(selected_ids, '{}'::text[]))
  returning * into rec;

  if found then
    return next rec;
  end if;
  return;
end;
$fn$;

create or replace function public.start_vote(
  p_top3_ids text[],
  p_expected_updated_at timestamptz
)
returns setof public.sessions
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  rec public.sessions;
  clean text[];
begin
  if p_expected_updated_at is null then
    raise exception 'invalid vote start' using errcode = '22023';
  end if;
  if p_top3_ids is null or pg_catalog.cardinality(p_top3_ids) <> 3 then
    raise exception 'top 3 must be three restaurants' using errcode = '22023';
  end if;
  clean := app_private.clean_restaurant_ids(p_top3_ids, 3);
  if pg_catalog.cardinality(clean) <> 3 then
    raise exception 'top 3 must be three different restaurants' using errcode = '22023';
  end if;

  update public.sessions
  set
    mode = 'vote',
    top3_ids = clean,
    votes = '{}'::jsonb,
    winner_id = null,
    status = 'voting',
    updated_at = pg_catalog.clock_timestamp()
  where id = 1
    and updated_at = p_expected_updated_at
    and status = 'selecting'
    and clean <@ coalesce(selected_ids, '{}'::text[])
  returning * into rec;

  if found then
    return next rec;
  end if;
  return;
end;
$fn$;

create or replace function public.cast_vote(
  p_member text,
  p_restaurant_id text,
  p_expected_updated_at timestamptz
)
returns setof public.sessions
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  rec public.sessions;
begin
  if p_expected_updated_at is null then
    raise exception 'invalid vote' using errcode = '22023';
  end if;
  if p_member is null
     or pg_catalog.char_length(p_member) > 40
     or not app_private.is_family_member(p_member) then
    raise exception 'unknown family member' using errcode = '22023';
  end if;
  if p_restaurant_id is null
     or pg_catalog.char_length(p_restaurant_id) > 64
     or app_private.restaurant_name(p_restaurant_id) is null then
    raise exception 'unknown restaurant' using errcode = '22023';
  end if;

  update public.sessions
  set
    votes = coalesce(votes, '{}'::jsonb)
      || pg_catalog.jsonb_build_object(p_member, p_restaurant_id),
    updated_at = pg_catalog.clock_timestamp()
  where id = 1
    and updated_at = p_expected_updated_at
    and status = 'voting'
    and p_member = any(coalesce(present, '{}'::text[]))
    and p_restaurant_id = any(coalesce(top3_ids, '{}'::text[]))
  returning * into rec;

  if found then
    return next rec;
  end if;
  return;
end;
$fn$;

create or replace function public.finish_spin(
  p_winner_id text,
  p_expected_updated_at timestamptz
)
returns setof public.sessions
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  rec public.sessions;
begin
  if p_expected_updated_at is null then
    raise exception 'invalid spin finish' using errcode = '22023';
  end if;
  if p_winner_id is null
     or pg_catalog.char_length(p_winner_id) > 64
     or app_private.restaurant_name(p_winner_id) is null then
    raise exception 'unknown restaurant' using errcode = '22023';
  end if;

  update public.sessions
  set
    mode = 'result',
    status = 'result',
    updated_at = pg_catalog.clock_timestamp()
  where id = 1
    and updated_at = p_expected_updated_at
    and status in ('spinning', 'result')
    and winner_id = p_winner_id
  returning * into rec;

  if found then
    return next rec;
  end if;
  return;
end;
$fn$;

create or replace function public.finish_vote(p_expected_updated_at timestamptz)
returns setof public.sessions
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  rec public.sessions;
  chosen_id text;
  missing bigint;
begin
  if p_expected_updated_at is null then
    raise exception 'invalid vote finish' using errcode = '22023';
  end if;

  select * into rec
  from public.sessions
  where id = 1
  for update;

  if not found or rec.updated_at is distinct from p_expected_updated_at then
    return;
  end if;

  if rec.status = 'result' and rec.mode = 'result' then
    return next rec;
    return;
  end if;

  if rec.status is distinct from 'voting'
     or coalesce(pg_catalog.cardinality(rec.present), 0) = 0
     or coalesce(pg_catalog.cardinality(rec.top3_ids), 0) = 0 then
    return;
  end if;

  select count(*) into missing
  from pg_catalog.unnest(coalesce(rec.present, '{}'::text[])) as member(name)
  where rec.votes ->> name is null
     or not ((rec.votes ->> name) = any(coalesce(rec.top3_ids, '{}'::text[])));

  if missing > 0 then
    return;
  end if;

  select choice.id into chosen_id
  from pg_catalog.unnest(rec.top3_ids) with ordinality as choice(id, ord)
  order by (
    select count(*)
    from pg_catalog.unnest(coalesce(rec.present, '{}'::text[])) as voter(name)
    where (rec.votes ->> voter.name) = choice.id
  ) desc,
  choice.ord asc
  limit 1;

  if chosen_id is null or app_private.restaurant_name(chosen_id) is null then
    return;
  end if;

  update public.sessions
  set
    mode = 'result',
    winner_id = chosen_id,
    status = 'result',
    updated_at = pg_catalog.clock_timestamp()
  where id = 1
  returning * into rec;

  if found then
    return next rec;
  end if;
  return;
end;
$fn$;

create or replace function public.start_over(p_expected_updated_at timestamptz)
returns setof public.sessions
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  if p_expected_updated_at is null then
    raise exception 'invalid session update' using errcode = '22023';
  end if;
  return query
  select * from app_private.clear_round(p_expected_updated_at, false);
end;
$fn$;

-- One confirmation per result. status moves from result to confirmed inside this
-- transaction, then the count and history row are written. A second call for the
-- same winner returns {"outcome":"already"} and does not insert another row.
-- At most one new history row every 2 seconds, and at most 5000 history rows.
create or replace function public.confirm_visit(
  p_restaurant_id text,
  p_restaurant_name text,
  p_confirmed_by text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  rec public.sessions;
  count_row public.visit_counts;
  history_row public.history;
  canonical text;
  visited_at timestamptz;
  new_life integer;
  new_year integer;
  new_month integer;
  new_week integer;
  history_count bigint;
begin
  if p_restaurant_id is null
     or pg_catalog.char_length(p_restaurant_id) > 64
     or p_restaurant_name is null
     or pg_catalog.char_length(p_restaurant_name) > 200
     or p_confirmed_by is null
     or pg_catalog.char_length(p_confirmed_by) > 40 then
    return pg_catalog.jsonb_build_object('outcome', 'error');
  end if;

  canonical := app_private.restaurant_name(p_restaurant_id);
  if canonical is null or p_restaurant_name is distinct from canonical then
    return pg_catalog.jsonb_build_object('outcome', 'error');
  end if;
  if not app_private.is_family_member(p_confirmed_by) then
    return pg_catalog.jsonb_build_object('outcome', 'error');
  end if;

  select * into rec
  from public.sessions
  where id = 1
  for update;

  if not found then
    return pg_catalog.jsonb_build_object('outcome', 'error');
  end if;

  if rec.status = 'confirmed' and rec.winner_id = p_restaurant_id then
    return pg_catalog.jsonb_build_object('outcome', 'already');
  end if;

  if rec.status is distinct from 'result' or rec.winner_id is distinct from p_restaurant_id then
    return pg_catalog.jsonb_build_object('outcome', 'error');
  end if;

  if exists (
    select 1
    from public.history
    where confirmed_at > pg_catalog.clock_timestamp() - interval '2 seconds'
      and confirmed_at <= pg_catalog.clock_timestamp() + interval '5 seconds'
  ) then
    return pg_catalog.jsonb_build_object('outcome', 'error');
  end if;

  select count(*) into history_count
  from public.history;
  if history_count >= 5000 then
    return pg_catalog.jsonb_build_object('outcome', 'error');
  end if;

  visited_at := pg_catalog.clock_timestamp();

  select * into count_row
  from public.visit_counts
  where restaurant_id = p_restaurant_id
  for update;

  if found then
    select lifetime, yearly, monthly, weekly
    into new_life, new_year, new_month, new_week
    from app_private.next_visit_counts(
      count_row.lifetime,
      count_row.yearly,
      count_row.monthly,
      count_row.weekly,
      count_row.last_visited,
      visited_at
    );
  else
    count_row := null;
    select lifetime, yearly, monthly, weekly
    into new_life, new_year, new_month, new_week
    from app_private.next_visit_counts(null, null, null, null, null, visited_at);
  end if;

  update public.sessions
  set
    status = 'confirmed',
    updated_at = visited_at
  where id = 1
    and status = 'result'
    and winner_id = p_restaurant_id
  returning * into rec;

  if not found then
    return pg_catalog.jsonb_build_object('outcome', 'error');
  end if;

  if count_row is null then
    insert into public.visit_counts (
      restaurant_id, lifetime, yearly, monthly, weekly, last_visited
    )
    values (p_restaurant_id, new_life, new_year, new_month, new_week, visited_at)
    returning * into count_row;
  else
    update public.visit_counts
    set
      lifetime = new_life,
      yearly = new_year,
      monthly = new_month,
      weekly = new_week,
      last_visited = visited_at
    where restaurant_id = p_restaurant_id
    returning * into count_row;
  end if;

  insert into public.history (restaurant_id, restaurant_name, confirmed_by, confirmed_at)
  values (p_restaurant_id, canonical, p_confirmed_by, visited_at)
  returning * into history_row;

  return pg_catalog.jsonb_build_object(
    'outcome', 'recorded',
    'session', pg_catalog.to_jsonb(rec),
    'count', pg_catalog.to_jsonb(count_row),
    'history', pg_catalog.to_jsonb(history_row)
  );
end;
$fn$;

create or replace function public.verify_admin(p_admin_password text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  status text;
begin
  status := app_private.admin_password_status(p_admin_password);
  if status = 'not-configured' then
    raise exception 'admin secret is not configured' using errcode = '28000';
  end if;
  return status = 'ok';
end;
$fn$;

create or replace function public.reset_weekly_counts(p_admin_password text)
returns setof public.visit_counts
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  perform app_private.assert_admin(p_admin_password);
  update public.visit_counts
  set weekly = 0
  where weekly is distinct from 0;
  return query
  select * from public.visit_counts;
end;
$fn$;

create or replace function public.reset_monthly_counts(p_admin_password text)
returns setof public.visit_counts
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  perform app_private.assert_admin(p_admin_password);
  update public.visit_counts
  set monthly = 0
  where monthly is distinct from 0;
  return query
  select * from public.visit_counts;
end;
$fn$;

create or replace function public.end_round(
  p_admin_password text,
  p_expected_updated_at timestamptz
)
returns setof public.sessions
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  perform app_private.assert_admin(p_admin_password);
  if p_expected_updated_at is null then
    raise exception 'invalid session update' using errcode = '22023';
  end if;
  return query
  select * from app_private.clear_round(p_expected_updated_at, false);
end;
$fn$;

create or replace function public.restart_session(
  p_admin_password text,
  p_expected_updated_at timestamptz
)
returns setof public.sessions
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  perform app_private.assert_admin(p_admin_password);
  if p_expected_updated_at is null then
    raise exception 'invalid session update' using errcode = '22023';
  end if;
  return query
  select * from app_private.clear_round(p_expected_updated_at, true);
end;
$fn$;

revoke all on function public.ensure_session() from public, anon, authenticated;
grant execute on function public.ensure_session() to anon, authenticated;

revoke all on function public.toggle_selection(text, boolean, timestamptz) from public, anon, authenticated;
grant execute on function public.toggle_selection(text, boolean, timestamptz) to anon, authenticated;

revoke all on function public.set_selection(text[], timestamptz) from public, anon, authenticated;
grant execute on function public.set_selection(text[], timestamptz) to anon, authenticated;

revoke all on function public.set_member_present(text, boolean, timestamptz) from public, anon, authenticated;
grant execute on function public.set_member_present(text, boolean, timestamptz) to anon, authenticated;

revoke all on function public.hide_restaurant(text) from public, anon, authenticated;
grant execute on function public.hide_restaurant(text) to anon, authenticated;

revoke all on function public.show_restaurant(text) from public, anon, authenticated;
grant execute on function public.show_restaurant(text) to anon, authenticated;

revoke all on function public.start_slot(text, timestamptz) from public, anon, authenticated;
grant execute on function public.start_slot(text, timestamptz) to anon, authenticated;

revoke all on function public.start_vote(text[], timestamptz) from public, anon, authenticated;
grant execute on function public.start_vote(text[], timestamptz) to anon, authenticated;

revoke all on function public.cast_vote(text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.cast_vote(text, text, timestamptz) to anon, authenticated;

revoke all on function public.finish_spin(text, timestamptz) from public, anon, authenticated;
grant execute on function public.finish_spin(text, timestamptz) to anon, authenticated;

revoke all on function public.finish_vote(timestamptz) from public, anon, authenticated;
grant execute on function public.finish_vote(timestamptz) to anon, authenticated;

revoke all on function public.start_over(timestamptz) from public, anon, authenticated;
grant execute on function public.start_over(timestamptz) to anon, authenticated;

revoke all on function public.confirm_visit(text, text, text) from public, anon, authenticated;
grant execute on function public.confirm_visit(text, text, text) to anon, authenticated;

revoke all on function public.verify_admin(text) from public, anon, authenticated;
grant execute on function public.verify_admin(text) to anon, authenticated;

revoke all on function public.reset_weekly_counts(text) from public, anon, authenticated;
grant execute on function public.reset_weekly_counts(text) to anon, authenticated;

revoke all on function public.reset_monthly_counts(text) from public, anon, authenticated;
grant execute on function public.reset_monthly_counts(text) to anon, authenticated;

revoke all on function public.end_round(text, timestamptz) from public, anon, authenticated;
grant execute on function public.end_round(text, timestamptz) to anon, authenticated;

revoke all on function public.restart_session(text, timestamptz) from public, anon, authenticated;
grant execute on function public.restart_session(text, timestamptz) to anon, authenticated;

do $revoke$
declare
  fn record;
begin
  for fn in
    select p.proname, pg_catalog.pg_get_function_identity_arguments(p.oid) as args
    from pg_catalog.pg_proc as p
    join pg_catalog.pg_namespace as n on n.oid = p.pronamespace
    where n.nspname = 'app_private'
  loop
    execute pg_catalog.format(
      'revoke all on function app_private.%I(%s) from public, anon, authenticated',
      fn.proname,
      fn.args
    );
  end loop;
end;
$revoke$;

notify pgrst, 'reload schema';
