-- =====================================================================
-- project-dbz — Migration 003
--   • 3 objectifs du jour fixes : boire (10 XP), dormir 7 h (20 XP),
--     séance (30 XP, uniquement les jours d'entraînement)
--   • séances (modèles + séances réalisées + séries)
--   • mesures corporelles (poids, masse grasse, masse musculaire)
--   • objectif nutritionnel et jours d'entraînement dans le profil
-- À exécuter une fois dans Supabase > SQL Editor, après 001 et 002.
-- =====================================================================

-- ---------------------------------------------------------------- PROFIL
alter table public.profiles
  add column if not exists training_weekdays smallint[] not null default '{1,2,3,4,5}'
    check (training_weekdays <@ array[1,2,3,4,5,6,7]::smallint[]),
  add column if not exists nutrition_goal text not null default 'maintien'
    check (nutrition_goal in ('seche','maintien','masse'));

-- ------------------------------------------------------ OBJECTIFS FIXES
create table if not exists public.daily_checks (
  user_id      uuid not null references auth.users(id) on delete cascade,
  day          date not null,
  code         text not null check (code in ('water','sleep','session')),
  completed_at timestamptz not null default now(),
  primary key (user_id, day, code)
);

create or replace function public.fixed_goal_xp(p_code text)
returns int language sql immutable as $$
  select case p_code when 'water' then 10 when 'sleep' then 20 when 'session' then 30 end
$$;

create or replace function public.fixed_goal_label(p_code text)
returns text language sql immutable as $$
  select case p_code when 'water' then 'Objectif : boire 2,5 L'
                     when 'sleep' then 'Objectif : dormir au moins 7 h'
                     when 'session' then 'Objectif : séance du jour' end
$$;

create or replace function public.is_training_day(p_uid uuid, p_day date)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select extract(isodow from p_day)::smallint = any (training_weekdays)
                    from profiles where id = p_uid), true)
$$;

-- Les objectifs du jour sont désormais les 3 objectifs fixes
create or replace function public.day_goal_status(p_uid uuid, p_day date, p_ontime boolean default false, out total integer, out done integer)
language sql stable security definer set search_path = public as $$
  with active as (
    select unnest(case when public.is_training_day(p_uid, p_day)
                       then array['water','sleep','session'] else array['water','sleep'] end) as code
  )
  select (select count(*) from active)::int,
         (select count(*) from active a join daily_checks c
            on c.user_id = p_uid and c.day = p_day and c.code = a.code)::int
$$;

create or replace function public.perfect_streak(p_uid uuid, p_day date)
returns integer language plpgsql stable security definer set search_path = public as $$
declare d date := p_day; s record; streak int := 0; floor_day date;
begin
  select coalesce(min(day), p_day) into floor_day from daily_checks where user_id = p_uid;
  while d >= floor_day and d > p_day - 1000 loop
    select * into s from public.day_goal_status(p_uid, d, true);
    if s.done = s.total and s.total > 0 then streak := streak + 1; else exit; end if;
    d := d - 1;
  end loop;
  return streak;
end $$;

create or replace function public.perfect_days_total(p_uid uuid, p_until date)
returns integer language sql stable security definer set search_path = public as $$
  select count(*)::int from (select distinct day from daily_checks where user_id = p_uid and day <= p_until) d
  cross join lateral public.day_goal_status(p_uid, d.day, true) s
  where s.total > 0 and s.done = s.total
$$;

-- Coche / décoche un objectif fixe pour aujourd'hui (usage interne)
create or replace function public.set_daily_check(p_uid uuid, p_code text, p_done boolean)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_today date := public.user_today(p_uid); n int; gained boolean := false;
begin
  if p_done then
    insert into daily_checks (user_id, day, code) values (p_uid, v_today, p_code) on conflict do nothing;
    get diagnostics n = row_count;
    gained := public.grant_xp(p_uid, 'daily', p_code || ':' || v_today, public.fixed_goal_xp(p_code), v_today, public.fixed_goal_label(p_code));
  else
    delete from daily_checks where user_id = p_uid and day = v_today and code = p_code;
    perform public.revoke_xp(p_uid, 'daily', p_code || ':' || v_today);
  end if;
  perform public.refresh_day_rewards(p_uid, v_today);
  return gained;
end $$;

-- Sommeil : coché à la main, uniquement pour aujourd'hui
create or replace function public.set_sleep(p_done boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); g boolean;
begin
  if v_uid is null then raise exception 'Non authentifié' using errcode = '42501'; end if;
  g := public.set_daily_check(v_uid, 'sleep', p_done);
  return jsonb_build_object('xp_gained', case when g then 20 else 0 end);
end $$;

-- Eau : validé automatiquement quand le total du jour atteint l'objectif
create or replace function public.water_after_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_uid uuid := coalesce(new.user_id, old.user_id); v_day date := coalesce(new.day, old.day);
        v_total int; v_goal int; v_has boolean;
begin
  if v_day <> public.user_today(v_uid) then return null; end if;
  select coalesce(sum(amount_ml), 0) into v_total from water_logs where user_id = v_uid and day = v_day;
  select water_goal_ml into v_goal from profiles where id = v_uid;
  v_has := exists (select 1 from daily_checks where user_id = v_uid and day = v_day and code = 'water');
  if v_total >= coalesce(v_goal, 2500) and not v_has then perform public.set_daily_check(v_uid, 'water', true);
  elsif v_total < coalesce(v_goal, 2500) and v_has then perform public.set_daily_check(v_uid, 'water', false);
  end if;
  return null;
end $$;

drop trigger if exists water_logs_goal on public.water_logs;
create trigger water_logs_goal after insert or delete on public.water_logs
for each row execute function public.water_after_change();

-- -------------------------------------------------------------- SÉANCES
create table if not exists public.workout_templates (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 80),
  notes       text check (char_length(notes) <= 1000),
  position    integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.template_exercises (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  template_id   uuid not null references public.workout_templates(id) on delete cascade,
  exercise_id   text not null check (char_length(exercise_id) between 1 and 120),
  exercise_name text not null check (char_length(exercise_name) between 1 and 160),
  position      integer not null default 0,
  target_sets   smallint check (target_sets between 1 and 30),
  target_reps   text check (char_length(target_reps) <= 20),
  notes         text check (char_length(notes) <= 500)
);
create index if not exists template_exercises_tpl_idx on public.template_exercises (template_id, position);

create table if not exists public.workout_sessions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  template_id  uuid references public.workout_templates(id) on delete set null,
  name         text not null check (char_length(btrim(name)) between 1 and 80),
  started_at   timestamptz not null default now(),
  finished_at  timestamptz,
  notes        text check (char_length(notes) <= 1000)
);
create index if not exists workout_sessions_user_idx on public.workout_sessions (user_id, started_at desc);

create table if not exists public.session_sets (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  session_id     uuid not null references public.workout_sessions(id) on delete cascade,
  exercise_id    text not null check (char_length(exercise_id) between 1 and 120),
  exercise_name  text not null check (char_length(exercise_name) between 1 and 160),
  exercise_order integer not null default 0,
  set_order      integer not null default 0,
  weight_kg      numeric(6,2) check (weight_kg between 0 and 1000),
  reps           integer check (reps between 0 and 1000),
  duration_s     integer check (duration_s between 0 and 86400),
  distance_m     integer check (distance_m between 0 and 100000),
  rpe            numeric(3,1) check (rpe between 1 and 10),
  set_type       text not null default 'normale' check (set_type in ('normale','degressive','ratee')),
  done           boolean not null default false,
  created_at     timestamptz not null default now()
);
create index if not exists session_sets_session_idx on public.session_sets (session_id, exercise_order, set_order);
create index if not exists session_sets_user_ex_idx on public.session_sets (user_id, exercise_id);

-- Une série ne peut appartenir qu'à une séance du même utilisateur
create or replace function public.guard_set_owner()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from workout_sessions where id = new.session_id and user_id = new.user_id) then
    raise exception 'Séance introuvable' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists session_sets_owner on public.session_sets;
create trigger session_sets_owner before insert or update on public.session_sets
for each row execute function public.guard_set_owner();

create or replace function public.guard_template_ex_owner()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from workout_templates where id = new.template_id and user_id = new.user_id) then
    raise exception 'Modèle introuvable' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists template_exercises_owner on public.template_exercises;
create trigger template_exercises_owner before insert or update on public.template_exercises
for each row execute function public.guard_template_ex_owner();

-- La fin de séance et l'XP ne passent que par le serveur
create or replace function public.guard_session_finish()
returns trigger language plpgsql as $$
begin
  if auth.uid() is not null and coalesce(current_setting('athletic.allow_finish', true), '') <> 'on' then
    if tg_op = 'INSERT' then new.finished_at := null; new.started_at := now();
    else new.finished_at := old.finished_at; new.started_at := old.started_at; new.user_id := old.user_id;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists workout_sessions_guard on public.workout_sessions;
create trigger workout_sessions_guard before insert or update on public.workout_sessions
for each row execute function public.guard_session_finish();

-- Termine une séance : +30 XP et objectif « séance » validé si c'est aujourd'hui
create or replace function public.finish_session(p_session_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); s workout_sessions; v_today date; v_sets int; g boolean := false;
begin
  if v_uid is null then raise exception 'Non authentifié' using errcode = '42501'; end if;
  select * into s from workout_sessions where id = p_session_id and user_id = v_uid;
  if not found then raise exception 'Séance introuvable' using errcode = 'P0002'; end if;
  select count(*) into v_sets from session_sets where session_id = s.id and done;
  if v_sets = 0 then raise exception 'Validez au moins une série avant de terminer la séance' using errcode = '22023'; end if;
  perform set_config('athletic.allow_finish', 'on', true);
  update workout_sessions set finished_at = coalesce(finished_at, now()) where id = s.id;
  perform set_config('athletic.allow_finish', 'off', true);
  v_today := public.user_today(v_uid);
  if (s.started_at at time zone coalesce((select timezone from profiles where id = v_uid), 'Europe/Paris'))::date = v_today then
    g := public.set_daily_check(v_uid, 'session', true);
  end if;
  return jsonb_build_object('xp_gained', case when g then 30 else 0 end, 'sets', v_sets);
end $$;

-- Supprime une séance (et retire l'objectif du jour s'il n'en reste aucune)
create or replace function public.delete_session(p_session_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_today date;
begin
  if v_uid is null then raise exception 'Non authentifié' using errcode = '42501'; end if;
  delete from workout_sessions where id = p_session_id and user_id = v_uid;
  if not found then raise exception 'Séance introuvable' using errcode = 'P0002'; end if;
  v_today := public.user_today(v_uid);
  if exists (select 1 from daily_checks where user_id = v_uid and day = v_today and code = 'session')
     and not exists (select 1 from workout_sessions where user_id = v_uid and finished_at is not null
                     and (started_at at time zone coalesce((select timezone from profiles where id = v_uid), 'Europe/Paris'))::date = v_today) then
    perform public.set_daily_check(v_uid, 'session', false);
  end if;
end $$;

-- ------------------------------------------------- MESURES CORPORELLES
create table if not exists public.body_metrics (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day             date not null check (day <= current_date + 1),
  weight_kg       numeric(5,1) check (weight_kg between 25 and 350),
  body_fat_pct    numeric(4,1) check (body_fat_pct between 2 and 70),
  muscle_mass_kg  numeric(5,1) check (muscle_mass_kg between 5 and 200),
  created_at      timestamptz not null default now(),
  unique (user_id, day),
  check (weight_kg is not null or body_fat_pct is not null or muscle_mass_kg is not null)
);

-- ------------------------------------------------------------------ RLS
alter table public.daily_checks       enable row level security;
alter table public.workout_templates  enable row level security;
alter table public.template_exercises enable row level security;
alter table public.workout_sessions   enable row level security;
alter table public.session_sets       enable row level security;
alter table public.body_metrics       enable row level security;

revoke all on public.daily_checks, public.workout_templates, public.template_exercises,
              public.workout_sessions, public.session_sets, public.body_metrics from anon;

create policy checks_select_own on public.daily_checks for select to authenticated using (user_id = auth.uid());

create policy tpl_all_own   on public.workout_templates  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy tplex_all_own on public.template_exercises for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy sess_all_own  on public.workout_sessions   for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy sets_all_own  on public.session_sets       for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy body_all_own  on public.body_metrics       for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select                         on public.daily_checks       to authenticated;
grant select, insert, update, delete on public.workout_templates  to authenticated;
grant select, insert, update, delete on public.template_exercises to authenticated;
grant select, insert, update         on public.workout_sessions   to authenticated;
grant select, insert, update, delete on public.session_sets       to authenticated;
grant select, insert, update, delete on public.body_metrics       to authenticated;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.toggle_goal(uuid, date, boolean) to authenticated;
grant execute on function public.delete_goal(uuid)                to authenticated;
grant execute on function public.reorder_goals(uuid[])            to authenticated;
grant execute on function public.refresh_today()                  to authenticated;
grant execute on function public.delete_my_account()              to authenticated;
grant execute on function public.set_sleep(boolean)               to authenticated;
grant execute on function public.finish_session(uuid)             to authenticated;
grant execute on function public.delete_session(uuid)             to authenticated;
grant execute on function public.is_valid_timezone(text)          to authenticated;
grant execute on function public.touch_updated_at()               to authenticated;
grant execute on function public.goal_active_on(public.daily_goals, date) to authenticated;
