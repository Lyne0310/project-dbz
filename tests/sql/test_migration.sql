-- Tests de la migration : sécurité (RLS), XP serveur, anti double attribution, séries.
\set ON_ERROR_STOP on
set client_min_messages = notice;
set timezone = 'Europe/Paris';

create or replace function pg_temp.check(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'ÉCHEC : %', msg; end if;
  raise notice 'OK : %', msg;
end $$;
grant execute on function pg_temp.check(boolean, text) to authenticated, anon;

-- Utilisateurs de test
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@test.fr'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'b@test.fr');

select pg_temp.check((select count(*) from public.profiles) = 2, 'profil créé automatiquement à l''inscription');
select pg_temp.check((select bool_and(not is_public and not share_records and not share_photos) from public.profiles), 'nouveaux profils privés par défaut');

-- Historique : objectifs récurrents commencés il y a 5 jours
insert into public.daily_goals (id, user_id, title, kind, start_date, position) values
  ('11111111-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'Séance', 'recurring', current_date - 5, 1),
  ('11111111-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'Eau 2,5 L', 'recurring', current_date - 5, 2);
-- Journées parfaites hier et avant-hier
insert into public.goal_completions (user_id, goal_id, day, title_snapshot, completed_at)
select 'aaaaaaaa-0000-0000-0000-000000000001', g, d, 'x', d + time '21:00'
from unnest(array['11111111-0000-0000-0000-000000000001','11111111-0000-0000-0000-000000000002']::uuid[]) g,
     unnest(array[current_date - 1, current_date - 2]) d;

-- ===================== Utilisateur A =====================
set role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false);

insert into public.daily_goals (id, title, kind, goal_date, position)
values ('11111111-0000-0000-0000-000000000003', 'Préparer mes repas', 'once', current_date, 3);
select pg_temp.check((select count(*) from public.daily_goals) = 3, 'A voit ses 3 objectifs');

-- Coche / décoche / recoche
select public.toggle_goal('11111111-0000-0000-0000-000000000001', current_date, true);
select pg_temp.check((select sum(amount) from xp_events where revoked_at is null and source='goal') = 10, '10 XP pour un objectif validé');
select public.toggle_goal('11111111-0000-0000-0000-000000000001', current_date, true);
select pg_temp.check((select sum(amount) from xp_events where revoked_at is null and source='goal') = 10, 'recocher un objectif déjà validé ne redonne pas d''XP');
select public.toggle_goal('11111111-0000-0000-0000-000000000001', current_date, false);
select pg_temp.check((select coalesce(sum(amount),0) from xp_events where revoked_at is null and source='goal') = 0, 'décocher annule l''XP');
select public.toggle_goal('11111111-0000-0000-0000-000000000001', current_date, true);
select pg_temp.check((select count(*) from xp_events where source='goal') = 1, 'cocher/décocher en boucle : une seule ligne d''historique, jamais de double XP');

-- Journée complète -> bonus + badges + série de 3
select public.toggle_goal('11111111-0000-0000-0000-000000000002', current_date, true);
select public.toggle_goal('11111111-0000-0000-0000-000000000003', current_date, true);
select pg_temp.check(exists (select 1 from xp_events where source='day_complete' and revoked_at is null), 'bonus « tous les objectifs terminés » accordé');
select pg_temp.check(exists (select 1 from user_badges where code='streak_3' and revoked_at is null), 'badge série de 3 journées parfaites');
select pg_temp.check((select sum(amount) from xp_events where revoked_at is null) = 30 + 25 + 10 + 20 + 30, 'total XP = 3 objectifs + bonus + badges (premier pas, journée parfaite, série 3)');

-- Décocher un objectif -> bonus et badges du jour annulés, historique conservé
select public.toggle_goal('11111111-0000-0000-0000-000000000003', current_date, false);
select pg_temp.check(not exists (select 1 from xp_events where source='day_complete' and revoked_at is null), 'bonus annulé si la journée n''est plus complète');
select pg_temp.check(exists (select 1 from xp_events where source='day_complete' and revoked_at is not null), 'récompense annulée conservée dans l''historique');
select pg_temp.check(not exists (select 1 from user_badges where code='streak_3' and revoked_at is null), 'badge de série retiré');
select public.toggle_goal('11111111-0000-0000-0000-000000000003', current_date, true);
select pg_temp.check((select count(*) from xp_events where source='day_complete') = 1, 'bonus ré-accordé sans doublon');

-- Écritures directes interdites
do $$ begin
  begin
    insert into xp_events (user_id, source, source_key, amount, label) values (auth.uid(), 'triche', 'x', 9999, 'triche');
    raise exception 'ÉCHEC : insertion directe d''XP possible';
  exception when insufficient_privilege then raise notice 'OK : insertion directe d''XP refusée';
  end;
  begin
    insert into goal_completions (user_id, goal_id, day, title_snapshot) values (auth.uid(), '11111111-0000-0000-0000-000000000001', current_date - 3, 'x');
    raise exception 'ÉCHEC : validation directe possible';
  exception when insufficient_privilege then raise notice 'OK : validation directe refusée (passage obligatoire par le serveur)';
  end;
  begin
    perform public.toggle_goal('11111111-0000-0000-0000-000000000001', current_date + 1, true);
    raise exception 'ÉCHEC : validation dans le futur possible';
  exception when invalid_parameter_value then raise notice 'OK : validation dans le futur refusée';
  end;
  begin
    perform public.grant_xp(auth.uid(), 'triche', 'y', 500, current_date, 'triche');
    raise exception 'ÉCHEC : fonction interne appelable';
  exception when insufficient_privilege then raise notice 'OK : fonctions internes d''XP non appelables par le client';
  end;
end $$;

-- Jour passé : validation possible mais sans XP
select public.toggle_goal('11111111-0000-0000-0000-000000000001', current_date - 3, true);
select pg_temp.check(exists (select 1 from goal_completions where day = current_date - 3), 'validation d''un jour passé enregistrée');
select pg_temp.check(not exists (select 1 from xp_events where day = current_date - 3), 'aucune XP pour un jour passé');

-- Anti-triche : impossible d'antidater un objectif ; une validation tardive ne compte pas pour les séries
insert into public.daily_goals (id, title, kind, start_date) values ('11111111-0000-0000-0000-000000000009', 'antidaté', 'recurring', current_date - 30);
select pg_temp.check((select start_date from daily_goals where id='11111111-0000-0000-0000-000000000009') = current_date, 'date de début antidatée ramenée à aujourd''hui');
do $$ begin
  begin
    update public.daily_goals set end_date = current_date + 5 where id = '11111111-0000-0000-0000-000000000001';
    raise exception 'ÉCHEC : end_date modifiable directement';
  exception when insufficient_privilege then raise notice 'OK : arrêt d''objectif uniquement via la suppression';
  end;
end $$;
reset role;
select pg_temp.check((select done from public.day_goal_status('aaaaaaaa-0000-0000-0000-000000000001', current_date - 3, true)) = 0, 'validation tardive ignorée pour les séries et badges');
set role authenticated;
select public.delete_goal('11111111-0000-0000-0000-000000000009');

-- Plafond de 10 objectifs récompensés par jour
insert into public.daily_goals (title, kind, goal_date) select 'spam ' || i, 'once', current_date from generate_series(1, 12) i;
select public.toggle_goal(id, current_date, true) from public.daily_goals where title like 'spam %';
select pg_temp.check((select count(*) from xp_events where source='goal' and day=current_date and revoked_at is null) = 10, 'XP des objectifs plafonnée à 10 par jour');

-- Suppression : objectif avec historique -> archivé ; sans historique -> supprimé
select public.delete_goal('11111111-0000-0000-0000-000000000002');
select pg_temp.check((select end_date from daily_goals where id='11111111-0000-0000-0000-000000000002') = current_date, 'objectif récurrent avec historique archivé, pas effacé');
select pg_temp.check(exists (select 1 from goal_completions where goal_id='11111111-0000-0000-0000-000000000002' and day = current_date - 1), 'historique conservé après suppression');
select pg_temp.check(not exists (select 1 from goal_completions where goal_id='11111111-0000-0000-0000-000000000002' and day = current_date), 'validation du jour retirée');
select pg_temp.check(not exists (select 1 from xp_events where source_key = '11111111-0000-0000-0000-000000000002:' || current_date and revoked_at is null), 'XP du jour de l''objectif supprimé annulée');
select public.delete_goal('11111111-0000-0000-0000-000000000003');
select pg_temp.check(not exists (select 1 from daily_goals where id='11111111-0000-0000-0000-000000000003'), 'objectif ponctuel sans historique supprimé');

-- Réorganisation
select public.reorder_goals(array['11111111-0000-0000-0000-000000000001']::uuid[]);
select pg_temp.check((select position from daily_goals where id='11111111-0000-0000-0000-000000000001') = 1, 'réorganisation enregistrée');

-- Profil
update public.profiles set pseudo = 'lyne', theme = 'gold-elite', water_goal_ml = 2000;
select pg_temp.check((select theme from profiles) = 'gold-elite', 'thème sauvegardé dans le compte');
insert into public.water_logs (day, amount_ml) values (current_date, 500), (current_date, 250);
select pg_temp.check((select sum(amount_ml) from water_logs) = 750, 'eau enregistrée');

-- ===================== Utilisateur B =====================
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-000000000002', false);
select pg_temp.check((select count(*) from public.daily_goals) = 0, 'B ne voit pas les objectifs de A');
select pg_temp.check((select count(*) from public.profiles) = 1, 'B ne voit que son propre profil');
select pg_temp.check((select count(*) from public.xp_events) = 0, 'B ne voit pas les XP de A');
select pg_temp.check((select count(*) from public.water_logs) = 0, 'B ne voit pas l''eau de A');
update public.profiles set theme = 'dark-red' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
do $$ begin
  begin
    perform public.toggle_goal('11111111-0000-0000-0000-000000000001', current_date, false);
    raise exception 'ÉCHEC : B peut modifier un objectif de A';
  exception when no_data_found then raise notice 'OK : B ne peut pas cocher/décocher un objectif de A';
  end;
  begin
    perform public.delete_goal('11111111-0000-0000-0000-000000000001');
    raise exception 'ÉCHEC : B peut supprimer un objectif de A';
  exception when no_data_found then raise notice 'OK : B ne peut pas supprimer un objectif de A';
  end;
  begin
    insert into public.daily_goals (user_id, title, kind, goal_date) values ('aaaaaaaa-0000-0000-0000-000000000001', 'intrus', 'once', current_date);
    raise exception 'ÉCHEC : B peut créer un objectif pour A';
  exception when insufficient_privilege then raise notice 'OK : B ne peut pas créer d''objectif pour A';
  end;
end $$;

-- ===================== Anonyme =====================
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  begin
    perform 1 from public.profiles;
    raise exception 'ÉCHEC : accès anonyme aux profils';
  exception when insufficient_privilege then raise notice 'OK : aucun accès anonyme aux profils';
  end;
  begin
    perform public.toggle_goal('11111111-0000-0000-0000-000000000001', current_date, true);
    raise exception 'ÉCHEC : anonyme peut appeler toggle_goal';
  exception when insufficient_privilege then raise notice 'OK : fonctions inaccessibles sans connexion';
  end;
end $$;

reset role;
select pg_temp.check((select theme from profiles where id='aaaaaaaa-0000-0000-0000-000000000001') = 'gold-elite', 'la tentative de B n''a pas modifié le profil de A');

-- Suppression du compte
set role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false);
select public.delete_my_account();
reset role;
select pg_temp.check(not exists (select 1 from auth.users where id='aaaaaaaa-0000-0000-0000-000000000001'), 'compte supprimé');
select pg_temp.check(not exists (select 1 from daily_goals where user_id='aaaaaaaa-0000-0000-0000-000000000001')
                 and not exists (select 1 from xp_events where user_id='aaaaaaaa-0000-0000-0000-000000000001')
                 and not exists (select 1 from profiles where id='aaaaaaaa-0000-0000-0000-000000000001'), 'toutes les données du compte supprimées');
\echo 'TOUS LES TESTS SQL SONT PASSÉS'
