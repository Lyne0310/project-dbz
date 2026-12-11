-- =====================================================================
-- project-dbz — Migration 006
--   • objectif sommeil : 8 h (20 XP inchangés)
--   • 21 rangs (Super Saiyan, Ultra Instinct) et nouvelle échelle plus exigeante
--   • chaque rang est lié à la séance qui le justifie : si la séance est
--     supprimée, le rang disparaît puis est recalculé sur les séances restantes
--   • son facultatif lors d'un nouveau rang
-- À exécuter une fois dans Supabase > SQL Editor, après 001 → 005.
-- =====================================================================
create or replace function public.fixed_goal_label(p_code text)
returns text language sql immutable as $$
  select case p_code when 'water' then 'Objectif : boire 2,5 L'
                     when 'sleep' then 'Objectif : dormir au moins 8 h'
                     when 'session' then 'Objectif : séance du jour' end
$$;

alter table public.user_ranks drop constraint if exists user_ranks_level_check;
alter table public.user_ranks add constraint user_ranks_level_check check (level between 0 and 20);
alter table public.user_ranks
  add column if not exists session_id uuid references public.workout_sessions(id) on delete cascade;

alter table public.profiles
  add column if not exists rank_sound boolean not null default false,
  add column if not exists ranks_scale smallint not null default 1;

-- Recalcul unique lors du passage à la nouvelle échelle (appelé par l'appli)
create or replace function public.reset_ranks_for_new_scale()
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Non authentifié' using errcode = '42501'; end if;
  if (select ranks_scale from profiles where id = v_uid) >= 2 then return; end if;
  delete from user_ranks where user_id = v_uid;
  update profiles set ranks_scale = 2 where id = v_uid;
end $$;
revoke execute on function public.reset_ranks_for_new_scale() from public, anon;
grant execute on function public.reset_ranks_for_new_scale() to authenticated;

-- Série décochée / modifiée pendant une séance : on retire les rangs liés à cette
-- séance, l'appli les recalcule aussitôt à partir des séries encore valides.
create or replace function public.drop_session_ranks(p_session_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Non authentifié' using errcode = '42501'; end if;
  delete from user_ranks where user_id = v_uid and session_id = p_session_id;
end $$;
revoke execute on function public.drop_session_ranks(uuid) from public, anon;
grant execute on function public.drop_session_ranks(uuid) to authenticated;
