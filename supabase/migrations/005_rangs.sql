-- =====================================================================
-- project-dbz — Migration 005 : classement par exercice (19 rangs)
--   • rangs débloqués conservés (jamais retirés, même si le poids change)
--   • références personnalisées pour les machines
-- À exécuter une fois dans Supabase > SQL Editor, après 001 → 004.
-- =====================================================================
alter table public.profiles
  add column if not exists rank_refs jsonb not null default '{}'::jsonb check (jsonb_typeof(rank_refs) = 'object');

create table if not exists public.user_ranks (
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  rank_ex      text not null check (char_length(rank_ex) between 1 and 60),
  level        smallint not null check (level between 0 and 18),
  performance  numeric(7,2) not null check (performance >= 0),
  achieved_at  timestamptz not null default now(),
  primary key (user_id, rank_ex, level)
);

alter table public.user_ranks enable row level security;
revoke all on public.user_ranks from anon;
create policy ranks_select_own on public.user_ranks for select to authenticated using (user_id = auth.uid());
create policy ranks_insert_own on public.user_ranks for insert to authenticated with check (user_id = auth.uid());
-- Ni modification ni suppression : les titres obtenus sont conservés
grant select, insert on public.user_ranks to authenticated;
