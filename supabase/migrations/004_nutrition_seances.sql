-- =====================================================================
-- project-dbz — Migration 004
--   • journal alimentaire, aliments personnalisés
--   • objectif « recomposition », objectif calorique manuel
--   • tempo / affichage RPE-tempo par exercice, chrono de séance (pause, ± temps)
--   • photos personnelles d'exercices
-- À exécuter une fois dans Supabase > SQL Editor, après 001, 002 et 003.
-- =====================================================================

-- ---------------------------------------------------------------- PROFIL
alter table public.profiles drop constraint if exists profiles_nutrition_goal_check;
alter table public.profiles add constraint profiles_nutrition_goal_check
  check (nutrition_goal in ('seche','recomposition','maintien','masse'));
alter table public.profiles
  add column if not exists calorie_target_override integer check (calorie_target_override between 800 and 6000);

-- --------------------------------------------------- ALIMENTS PERSONNELS
create table if not exists public.custom_foods (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 120),
  brand        text check (char_length(brand) <= 80),
  kcal_100     numeric(6,1) not null check (kcal_100 between 0 and 900),
  protein_100  numeric(5,1) not null default 0 check (protein_100 between 0 and 100),
  carbs_100    numeric(5,1) not null default 0 check (carbs_100 between 0 and 100),
  fat_100      numeric(5,1) not null default 0 check (fat_100 between 0 and 100),
  fiber_100    numeric(5,1) check (fiber_100 between 0 and 100),
  unit_label   text check (char_length(unit_label) <= 30),
  unit_grams   numeric(7,1) check (unit_grams between 0.1 and 5000),
  created_at   timestamptz not null default now()
);

-- -------------------------------------------------- JOURNAL ALIMENTAIRE
create table if not exists public.food_logs (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day          date not null,
  meal         text not null check (meal in ('petit_dejeuner','dejeuner','diner','collation')),
  source       text not null check (source in ('off','ciqual','custom','recette')),
  source_id    text check (char_length(source_id) <= 120),
  name         text not null check (char_length(btrim(name)) between 1 and 160),
  brand        text check (char_length(brand) <= 120),
  quantity     numeric(8,1) not null check (quantity > 0 and quantity <= 10000),
  unit         text not null check (unit in ('g','ml','unite')),
  unit_grams   numeric(7,1) check (unit_grams between 0.1 and 5000),
  kcal_100     numeric(6,1) not null check (kcal_100 between 0 and 900),
  protein_100  numeric(5,1) not null default 0 check (protein_100 between 0 and 100),
  carbs_100    numeric(5,1) not null default 0 check (carbs_100 between 0 and 100),
  fat_100      numeric(5,1) not null default 0 check (fat_100 between 0 and 100),
  fiber_100    numeric(5,1) check (fiber_100 between 0 and 100),
  created_at   timestamptz not null default now(),
  check (unit <> 'unite' or unit_grams is not null)
);
create index if not exists food_logs_user_day_idx on public.food_logs (user_id, day);

-- ----------------------------------------------------- SÉANCES (ajouts)
alter table public.template_exercises
  add column if not exists show_rpe boolean not null default true,
  add column if not exists show_tempo boolean not null default false;
alter table public.session_sets
  add column if not exists tempo text check (tempo ~ '^[0-9X]{1,2}([-/ ]?[0-9X]{1,2}){0,3}$');
alter table public.workout_sessions
  add column if not exists paused_at timestamptz,
  add column if not exists paused_ms bigint not null default 0 check (paused_ms >= 0),
  add column if not exists time_offset_s integer not null default 0 check (time_offset_s between -86400 and 86400);

-- ------------------------------------------- PHOTOS PERSONNELLES (≤ 300 Ko)
create table if not exists public.exercise_photos (
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  exercise_id  text not null check (char_length(exercise_id) between 1 and 120),
  image_data   text not null check (image_data like 'data:image/jpeg;base64,%' and char_length(image_data) <= 400000),
  updated_at   timestamptz not null default now(),
  primary key (user_id, exercise_id)
);

-- ------------------------------------------------------------------ RLS
alter table public.custom_foods    enable row level security;
alter table public.food_logs       enable row level security;
alter table public.exercise_photos enable row level security;
revoke all on public.custom_foods, public.food_logs, public.exercise_photos from anon;

create policy cfood_all_own  on public.custom_foods    for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy flog_all_own   on public.food_logs       for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy exphoto_all_own on public.exercise_photos for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.custom_foods    to authenticated;
grant select, insert, update, delete on public.food_logs       to authenticated;
grant select, insert, update, delete on public.exercise_photos to authenticated;
