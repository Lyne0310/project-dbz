-- =====================================================================
-- project-dbz — Migration 001 : comptes, profils, objectifs du jour,
-- XP / badges (attribués côté serveur), suivi de l'eau, confidentialité.
--
-- À exécuter une seule fois dans Supabase > SQL Editor.
-- Toutes les tables sont protégées par Row Level Security (RLS) :
-- chaque utilisateur ne voit et ne modifie que ses propres données.
-- Les XP et badges ne peuvent être écrits QUE par les fonctions serveur.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Utilitaires
-- ---------------------------------------------------------------------
create or replace function public.is_valid_timezone(tz text)
returns boolean language plpgsql stable as $$
begin
  perform now() at time zone tz;
  return true;
exception when others then
  return false;
end $$;

-- ---------------------------------------------------------------------
-- PROFILS
-- ---------------------------------------------------------------------
create table public.profiles (
  id                     uuid primary key references auth.users(id) on delete cascade,
  pseudo                 text unique check (pseudo ~ '^[A-Za-z0-9_.-]{3,24}$'),
  birth_date             date check (birth_date between '1900-01-01' and current_date),
  sex                    text check (sex in ('femme','homme','autre')),
  height_cm              numeric(5,1) check (height_cm between 100 and 250),
  weight_kg              numeric(5,1) check (weight_kg between 25 and 350),
  target_weight_kg       numeric(5,1) check (target_weight_kg between 25 and 350),
  body_fat_pct           numeric(4,1) check (body_fat_pct between 2 and 70),
  muscle_mass_kg         numeric(5,1) check (muscle_mass_kg between 5 and 200),
  goal                   text check (goal in ('prise_de_masse','maintien','recomposition','perte_de_graisse','force','hypertrophie')),
  experience             text check (experience in ('debutant','intermediaire','avance','elite')),
  tracking_start         date,
  training_days_per_week smallint check (training_days_per_week between 0 and 14),
  activity_level         text check (activity_level in ('sedentaire','leger','modere','actif','tres_actif')),
  timezone               text not null default 'Europe/Paris' check (public.is_valid_timezone(timezone)),
  theme                  text not null default 'midnight-black' check (theme ~ '^[a-z0-9-]{2,40}$'),
  color_mode             text not null default 'dark' check (color_mode in ('light','dark','auto')),
  water_goal_ml          integer not null default 2500 check (water_goal_ml between 500 and 10000),
  -- Confidentialité : tout est privé par défaut.
  is_public              boolean not null default false,
  share_level            boolean not null default false,
  share_ranks            boolean not null default false,
  share_records          boolean not null default false,
  share_stats            boolean not null default false,
  share_progress         boolean not null default false,
  share_photos           boolean not null default false,
  share_measurements     boolean not null default false,
  share_nutrition        boolean not null default false,
  share_age              boolean not null default false,
  share_height           boolean not null default false,
  share_weight           boolean not null default false,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

create trigger profiles_touch before update on public.profiles
for each row execute function public.touch_updated_at();

-- Création automatique du profil à l'inscription
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, tracking_start) values (new.id, current_date)
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- OBJECTIFS DU JOUR (pense-bête)
--   kind = 'recurring' : actif chaque jour (ou certains jours) entre
--                        start_date (inclus) et end_date (exclu).
--   kind = 'once'      : actif uniquement le jour goal_date.
-- ---------------------------------------------------------------------
create table public.daily_goals (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title       text not null check (char_length(btrim(title)) between 1 and 120),
  due_time    time,
  kind        text not null check (kind in ('recurring','once')),
  weekdays    smallint[] check (weekdays is null or (weekdays <@ array[1,2,3,4,5,6,7]::smallint[] and cardinality(weekdays) between 1 and 7)),
  goal_date   date,
  start_date  date not null default current_date,
  end_date    date,
  position    integer not null default 0,
  created_at  timestamptz not null default now(),
  check ((kind = 'once' and goal_date is not null and weekdays is null)
      or (kind = 'recurring' and goal_date is null)),
  check (end_date is null or end_date >= start_date)
);
create index daily_goals_user_idx on public.daily_goals (user_id, position);

create table public.goal_completions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  goal_id         uuid not null references public.daily_goals(id) on delete cascade,
  day             date not null,
  title_snapshot  text not null,
  completed_at    timestamptz not null default now(),
  unique (goal_id, day)
);
create index goal_completions_user_day_idx on public.goal_completions (user_id, day);

-- ---------------------------------------------------------------------
-- XP, BADGES (historique conservé : une récompense annulée est marquée
-- revoked_at, jamais effacée ; la clé unique empêche toute double
-- attribution).
-- ---------------------------------------------------------------------
create table public.xp_events (
  id          bigserial primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  source      text not null,
  source_key  text not null,
  amount      integer not null check (amount > 0),
  day         date,
  label       text not null,
  created_at  timestamptz not null default now(),
  revoked_at  timestamptz,
  unique (user_id, source, source_key)
);
create index xp_events_user_idx on public.xp_events (user_id, created_at desc);

create table public.badge_definitions (
  code         text primary key,
  name         text not null,
  description  text not null,
  category     text not null,
  threshold    integer,
  xp           integer not null default 0,
  sort_order   integer not null default 0
);

insert into public.badge_definitions (code, name, description, category, threshold, xp, sort_order) values
  ('first_goal',    'Premier pas',        'Valider un premier objectif du jour.',                 'objectifs', 1,   10,  1),
  ('perfect_day',   'Journée parfaite',   'Terminer tous les objectifs d''une journée.',          'objectifs', 1,   20,  2),
  ('streak_3',      'Lancé·e',            '3 journées parfaites consécutives.',                   'regularite', 3,  30,  3),
  ('streak_7',      'Semaine en or',      '7 journées parfaites consécutives.',                   'regularite', 7,  70,  4),
  ('streak_14',     'Inarrêtable',        '14 journées parfaites consécutives.',                  'regularite', 14, 140, 5),
  ('streak_30',     'Discipline de fer',  '30 journées parfaites consécutives.',                  'regularite', 30, 300, 6),
  ('streak_100',    'Légende',            '100 journées parfaites consécutives.',                 'regularite', 100,1000,7),
  ('perfect_10',    'Régulier·e',         '10 journées parfaites au total.',                      'objectifs', 10,  50,  8),
  ('perfect_50',    'Machine',            '50 journées parfaites au total.',                      'objectifs', 50,  250, 9);

create table public.user_badges (
  user_id     uuid not null references auth.users(id) on delete cascade,
  code        text not null references public.badge_definitions(code),
  day         date,
  earned_at   timestamptz not null default now(),
  revoked_at  timestamptz,
  primary key (user_id, code)
);

-- ---------------------------------------------------------------------
-- EAU
-- ---------------------------------------------------------------------
create table public.water_logs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day         date not null,
  amount_ml   integer not null check (amount_ml between 1 and 5000),
  created_at  timestamptz not null default now()
);
create index water_logs_user_day_idx on public.water_logs (user_id, day);

-- ---------------------------------------------------------------------
-- ROW LEVEL SECURITY
-- ---------------------------------------------------------------------
alter table public.profiles          enable row level security;
alter table public.daily_goals       enable row level security;
alter table public.goal_completions  enable row level security;
alter table public.xp_events         enable row level security;
alter table public.badge_definitions enable row level security;
alter table public.user_badges       enable row level security;
alter table public.water_logs        enable row level security;

-- Aucun accès anonyme aux données
revoke all on public.profiles, public.daily_goals, public.goal_completions,
              public.xp_events, public.user_badges, public.water_logs from anon;
revoke all on public.badge_definitions from anon;

-- Profil : lecture / modification de son propre profil uniquement
create policy profiles_select_own on public.profiles for select to authenticated using (id = auth.uid());
create policy profiles_update_own on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
revoke insert, delete on public.profiles from authenticated;

-- Objectifs : CRUD sur ses propres objectifs (suppression via fonction)
create policy goals_select_own on public.daily_goals for select to authenticated using (user_id = auth.uid());
create policy goals_insert_own on public.daily_goals for insert to authenticated with check (user_id = auth.uid());
create policy goals_update_own on public.daily_goals for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke delete on public.daily_goals from authenticated;

-- Validations, XP, badges : lecture seule (écriture uniquement par les fonctions serveur)
create policy completions_select_own on public.goal_completions for select to authenticated using (user_id = auth.uid());
create policy xp_select_own          on public.xp_events        for select to authenticated using (user_id = auth.uid());
create policy badges_select_own      on public.user_badges      for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.goal_completions, public.xp_events, public.user_badges from authenticated;

create policy badge_defs_read on public.badge_definitions for select to authenticated using (true);
revoke insert, update, delete on public.badge_definitions from authenticated;

-- Eau : CRUD sur ses propres entrées
create policy water_select_own on public.water_logs for select to authenticated using (user_id = auth.uid());
create policy water_insert_own on public.water_logs for insert to authenticated with check (user_id = auth.uid());
create policy water_delete_own on public.water_logs for delete to authenticated using (user_id = auth.uid());
revoke update on public.water_logs from authenticated;

-- ---------------------------------------------------------------------
-- LOGIQUE MÉTIER CÔTÉ SERVEUR
-- ---------------------------------------------------------------------
create or replace function public.user_today(p_uid uuid)
returns date language sql stable security definer set search_path = public as $$
  select (now() at time zone coalesce((select timezone from profiles where id = p_uid), 'Europe/Paris'))::date
$$;

create or replace function public.goal_active_on(g public.daily_goals, p_day date)
returns boolean language sql immutable as $$
  select case
    when g.kind = 'once' then g.goal_date = p_day
    else g.start_date <= p_day
         and (g.end_date is null or p_day < g.end_date)
         and (g.weekdays is null or extract(isodow from p_day)::smallint = any (g.weekdays))
  end
$$;

-- Nombre d'objectifs actifs / validés pour un jour donné.
-- p_ontime = true : ne compte que les validations enregistrées le jour même
-- ou le lendemain (utilisé pour les séries et badges, afin qu'on ne puisse
-- pas fabriquer une série en cochant des journées passées après coup).
create or replace function public.day_goal_status(p_uid uuid, p_day date, p_ontime boolean default false, out total integer, out done integer)
language sql stable security definer set search_path = public as $$
  select count(*)::int,
         count(c.id)::int
  from daily_goals g
  left join goal_completions c
    on c.goal_id = g.id and c.day = p_day
   and (not p_ontime or (c.completed_at at time zone coalesce((select timezone from profiles where id = p_uid), 'Europe/Paris'))::date <= p_day + 1)
  where g.user_id = p_uid and public.goal_active_on(g, p_day)
$$;

-- Le client ne peut pas créer ou antidater un objectif dans le passé
create or replace function public.guard_goal_dates()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_today date;
begin
  if auth.uid() is null then return new; end if;
  v_today := public.user_today(auth.uid());
  if tg_op = 'INSERT' then
    if new.start_date < v_today then new.start_date := v_today; end if;
    if new.goal_date is not null and new.goal_date < v_today then
      raise exception 'Un objectif ponctuel ne peut pas être créé dans le passé' using errcode = '22023';
    end if;
    new.end_date := null;
  else
    if new.user_id <> old.user_id or new.kind <> old.kind then
      raise exception 'Modification non autorisée' using errcode = '42501';
    end if;
    if new.start_date <> old.start_date and new.start_date < least(old.start_date, v_today) then
      raise exception 'Date de début invalide' using errcode = '22023';
    end if;
    if new.goal_date is distinct from old.goal_date and new.goal_date < v_today then
      raise exception 'Un objectif ponctuel ne peut pas être déplacé dans le passé' using errcode = '22023';
    end if;
    if new.title <> old.title then
      update goal_completions set title_snapshot = new.title where goal_id = new.id and day >= v_today;
    end if;
    if new.end_date is distinct from old.end_date and coalesce(current_setting('athletic.allow_end', true), '') <> 'on' then
      raise exception 'Utilisez la suppression pour arrêter un objectif' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger daily_goals_guard before insert or update on public.daily_goals
for each row execute function public.guard_goal_dates();

-- Série de journées parfaites consécutives se terminant à p_day.
-- Une journée sans aucun objectif est neutre (ne casse pas la série).
create or replace function public.perfect_streak(p_uid uuid, p_day date)
returns integer language plpgsql stable security definer set search_path = public as $$
declare
  d date := p_day;
  s record;
  streak integer := 0;
  floor_day date;
begin
  select coalesce(least(min(start_date), min(goal_date)), p_day) into floor_day
  from daily_goals where user_id = p_uid;
  while d >= floor_day and d > p_day - 1000 loop
    select * into s from public.day_goal_status(p_uid, d, true);
    if s.total = 0 then
      null;
    elsif s.done = s.total then
      streak := streak + 1;
    else
      exit;
    end if;
    d := d - 1;
  end loop;
  return streak;
end $$;

create or replace function public.perfect_days_total(p_uid uuid, p_until date)
returns integer language sql stable security definer set search_path = public as $$
  select count(*)::int from (
    select distinct c.day from goal_completions c where c.user_id = p_uid and c.day <= p_until
  ) d
  cross join lateral public.day_goal_status(p_uid, d.day, true) s
  where s.total > 0 and s.done = s.total
$$;

-- Attribue (ou réactive) une récompense. Renvoie true si elle vient d'être accordée.
create or replace function public.grant_xp(p_uid uuid, p_source text, p_key text, p_amount int, p_day date, p_label text)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into xp_events (user_id, source, source_key, amount, day, label)
  values (p_uid, p_source, p_key, p_amount, p_day, p_label)
  on conflict (user_id, source, source_key) do update
     set revoked_at = null, created_at = now()
     where xp_events.revoked_at is not null;
  get diagnostics n = row_count;
  return n > 0;
end $$;

create or replace function public.revoke_xp(p_uid uuid, p_source text, p_key text)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update xp_events set revoked_at = now()
  where user_id = p_uid and source = p_source and source_key = p_key and revoked_at is null;
  get diagnostics n = row_count;
  return n > 0;
end $$;

create or replace function public.grant_badge(p_uid uuid, p_code text, p_day date)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int; b badge_definitions;
begin
  select * into b from badge_definitions where code = p_code;
  insert into user_badges (user_id, code, day) values (p_uid, p_code, p_day)
  on conflict (user_id, code) do update set revoked_at = null, earned_at = now(), day = p_day
     where user_badges.revoked_at is not null;
  get diagnostics n = row_count;
  if n > 0 and b.xp > 0 then
    perform public.grant_xp(p_uid, 'badge', p_code, b.xp, p_day, 'Badge « ' || b.name || ' »');
  end if;
  return n > 0;
end $$;

-- Recalcule les récompenses de la journée (bonus « tout terminé », badges)
create or replace function public.refresh_day_rewards(p_uid uuid, p_day date)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s record;
  streak int;
  total_perfect int;
  granted text[] := '{}';
  t int;
begin
  select * into s from public.day_goal_status(p_uid, p_day);

  if s.done > 0 and not exists (select 1 from user_badges where user_id = p_uid and code = 'first_goal' and revoked_at is null) then
    if public.grant_badge(p_uid, 'first_goal', p_day) then granted := array_append(granted, 'first_goal'); end if;
  end if;

  if s.total > 0 and s.done = s.total then
    perform public.grant_xp(p_uid, 'day_complete', p_day::text, 25, p_day, 'Bonus : tous les objectifs du jour terminés');
    if public.grant_badge(p_uid, 'perfect_day', p_day) then granted := array_append(granted, 'perfect_day'); end if;
    streak := public.perfect_streak(p_uid, p_day);
    foreach t in array array[3,7,14,30,100] loop
      if streak >= t and public.grant_badge(p_uid, 'streak_' || t, p_day) then
        granted := array_append(granted, 'streak_' || t);
      end if;
    end loop;
    total_perfect := public.perfect_days_total(p_uid, p_day);
    foreach t in array array[10,50] loop
      if total_perfect >= t and public.grant_badge(p_uid, 'perfect_' || t, p_day) then
        granted := array_append(granted, 'perfect_' || t);
      end if;
    end loop;
  else
    -- La journée n'est plus complète : on annule le bonus et les badges obtenus ce jour-là grâce à elle.
    perform public.revoke_xp(p_uid, 'day_complete', p_day::text);
    update user_badges set revoked_at = now()
      where user_id = p_uid and day = p_day and revoked_at is null
        and code in ('perfect_day','streak_3','streak_7','streak_14','streak_30','streak_100','perfect_10','perfect_50');
    update xp_events set revoked_at = now()
      where user_id = p_uid and source = 'badge' and day = p_day and revoked_at is null
        and source_key in (select code from user_badges where user_id = p_uid and day = p_day and revoked_at is not null);
  end if;
  return jsonb_build_object('total', s.total, 'done', s.done, 'badges', to_jsonb(granted));
end $$;

-- Coche / décoche un objectif. Seule façon d'écrire une validation.
-- XP accordée uniquement pour la journée en cours (fuseau du profil),
-- 10 XP par objectif, plafonnée à 10 objectifs récompensés par jour.
create or replace function public.toggle_goal(p_goal_id uuid, p_day date, p_done boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  g daily_goals;
  v_today date;
  v_key text;
  v_rewarded int;
  v_xp_gained int := 0;
  v_res jsonb := '{}'::jsonb;
  v_n int;
begin
  if v_uid is null then raise exception 'Non authentifié' using errcode = '42501'; end if;
  select * into g from daily_goals where id = p_goal_id and user_id = v_uid;
  if not found then raise exception 'Objectif introuvable' using errcode = 'P0002'; end if;
  v_today := public.user_today(v_uid);
  if p_day > v_today then raise exception 'Impossible de valider un objectif dans le futur' using errcode = '22023'; end if;
  if not public.goal_active_on(g, p_day) then raise exception 'Cet objectif n''est pas prévu ce jour-là' using errcode = '22023'; end if;
  v_key := g.id::text || ':' || p_day::text;

  if p_done then
    insert into goal_completions (user_id, goal_id, day, title_snapshot)
    values (v_uid, g.id, p_day, g.title)
    on conflict (goal_id, day) do nothing;
    get diagnostics v_n = row_count;
    if v_n > 0 and p_day = v_today then
      select count(*) into v_rewarded from xp_events
       where user_id = v_uid and source = 'goal' and day = p_day and revoked_at is null;
      if v_rewarded < 10 and public.grant_xp(v_uid, 'goal', v_key, 10, p_day, 'Objectif validé : ' || g.title) then
        v_xp_gained := 10;
      end if;
    end if;
  else
    delete from goal_completions where goal_id = g.id and day = p_day;
    perform public.revoke_xp(v_uid, 'goal', v_key);
  end if;

  if p_day = v_today then
    v_res := public.refresh_day_rewards(v_uid, p_day);
  else
    select jsonb_build_object('total', s.total, 'done', s.done, 'badges', '[]'::jsonb) into v_res
    from public.day_goal_status(v_uid, p_day) s;
  end if;

  return v_res || jsonb_build_object(
    'xp_gained', v_xp_gained,
    'xp_total', (select coalesce(sum(amount),0) from xp_events where user_id = v_uid and revoked_at is null)
  );
end $$;

-- Supprime un objectif. Un objectif récurrent déjà validé dans le passé
-- est arrêté (end_date = aujourd'hui) pour conserver son historique.
create or replace function public.delete_goal(p_goal_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  g daily_goals;
  v_today date;
  r record;
begin
  if v_uid is null then raise exception 'Non authentifié' using errcode = '42501'; end if;
  select * into g from daily_goals where id = p_goal_id and user_id = v_uid;
  if not found then raise exception 'Objectif introuvable' using errcode = 'P0002'; end if;
  v_today := public.user_today(v_uid);

  -- Annule les XP des validations d'aujourd'hui et futures
  for r in select day from goal_completions where goal_id = g.id and day >= v_today loop
    perform public.revoke_xp(v_uid, 'goal', g.id::text || ':' || r.day::text);
  end loop;

  if exists (select 1 from goal_completions where goal_id = g.id and day < v_today) then
    delete from goal_completions where goal_id = g.id and day >= v_today;
    -- Récurrent : il n'apparaît plus à partir d'aujourd'hui.
    -- Ponctuel passé : il reste visible uniquement à sa date, dans l'historique.
    perform set_config('athletic.allow_end', 'on', true);
    update daily_goals set end_date = greatest(v_today, start_date) where id = g.id;
    perform set_config('athletic.allow_end', 'off', true);
  else
    delete from daily_goals where id = g.id;
  end if;

  perform public.refresh_day_rewards(v_uid, v_today);
  return jsonb_build_object('archived', exists (select 1 from daily_goals where id = g.id));
end $$;

-- Réorganisation des objectifs
create or replace function public.reorder_goals(p_ids uuid[])
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); i int;
begin
  if v_uid is null then raise exception 'Non authentifié' using errcode = '42501'; end if;
  for i in 1 .. coalesce(array_length(p_ids, 1), 0) loop
    update daily_goals set position = i where id = p_ids[i] and user_id = v_uid;
  end loop;
end $$;

-- Après modification d'un objectif (jours, dates), recalcule la journée
create or replace function public.refresh_today()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Non authentifié' using errcode = '42501'; end if;
  return public.refresh_day_rewards(v_uid, public.user_today(v_uid));
end $$;

-- Suppression définitive du compte et de toutes ses données
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public, auth as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Non authentifié' using errcode = '42501'; end if;
  delete from auth.users where id = v_uid;
end $$;

-- Droits d'exécution : uniquement les fonctions destinées au client
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.toggle_goal(uuid, date, boolean) to authenticated;
grant execute on function public.delete_goal(uuid)                to authenticated;
grant execute on function public.reorder_goals(uuid[])            to authenticated;
grant execute on function public.refresh_today()                  to authenticated;
grant execute on function public.delete_my_account()              to authenticated;
-- Utilisées dans les contraintes / politiques
grant execute on function public.is_valid_timezone(text)          to authenticated;
grant execute on function public.touch_updated_at()               to authenticated;
grant execute on function public.goal_active_on(public.daily_goals, date) to authenticated;
