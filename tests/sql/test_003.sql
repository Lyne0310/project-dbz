-- Tests migration 003 : objectifs fixes, séances, séries, mesures, sécurité.
\set ON_ERROR_STOP on
set client_min_messages = notice;
set timezone = 'Europe/Paris';
create or replace function pg_temp.check(cond boolean, msg text) returns void language plpgsql as $$
begin if cond is distinct from true then raise exception 'ÉCHEC : %', msg; end if; raise notice 'OK : %', msg; end $$;

insert into auth.users (id, email) values ('aaaaaaaa-0000-0000-0000-000000000001','a@t.fr'), ('bbbbbbbb-0000-0000-0000-000000000002','b@t.fr');
-- tous les jours sont des jours d'entraînement pour A (test déterministe)
update public.profiles set training_weekdays = '{1,2,3,4,5,6,7}' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
update public.profiles set training_weekdays = '{}' where id = 'bbbbbbbb-0000-0000-0000-000000000002';

set role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false);
select pg_temp.check((select nutrition_goal from profiles) = 'maintien', 'objectif nutritionnel par défaut : maintien');

-- Eau : validée automatiquement à 2,5 L
insert into water_logs (day, amount_ml) values (current_date, 1000), (current_date, 1000);
select pg_temp.check(not exists (select 1 from daily_checks where code='water'), 'eau : 2 L ne valide pas l''objectif');
insert into water_logs (day, amount_ml) values (current_date, 500);
select pg_temp.check(exists (select 1 from daily_checks where code='water'), 'eau : 2,5 L valide l''objectif automatiquement');
select pg_temp.check((select amount from xp_events where source='daily' and source_key like 'water:%' and revoked_at is null) = 10, 'eau : +10 XP');
delete from water_logs where amount_ml = 500;
select pg_temp.check(not exists (select 1 from daily_checks where code='water'), 'eau : retirer un verre sous 2,5 L annule l''objectif');
select pg_temp.check(not exists (select 1 from xp_events where source_key like 'water:%' and revoked_at is null), 'eau : XP annulée');
insert into water_logs (day, amount_ml) values (current_date, 750);
select pg_temp.check((select count(*) from xp_events where source_key like 'water:%') = 1, 'eau : pas de double XP');

-- Sommeil
select public.set_sleep(true);
select public.set_sleep(true);
select pg_temp.check((select count(*) from xp_events where source_key like 'sleep:%' and revoked_at is null) = 1 and (select amount from xp_events where source_key like 'sleep:%') = 20, 'sommeil : +20 XP une seule fois');

-- Séance : modèle, séance, séries, fin
insert into workout_templates (id, name) values ('22222222-0000-0000-0000-000000000001', 'Jambes / fessiers');
insert into template_exercises (template_id, exercise_id, exercise_name, position, target_sets) values ('22222222-0000-0000-0000-000000000001', 'Leg_Press', 'Presse à cuisses', 1, 4);
insert into workout_sessions (id, template_id, name, started_at, finished_at) values ('33333333-0000-0000-0000-000000000001', '22222222-0000-0000-0000-000000000001', 'Jambes / fessiers', now() - interval '3 days', now());
select pg_temp.check((select finished_at is null and started_at > now() - interval '1 minute' from workout_sessions), 'séance : date de début et fin imposées par le serveur');
do $$ begin
  begin perform public.finish_session('33333333-0000-0000-0000-000000000001'); raise exception 'ÉCHEC : séance vide terminée';
  exception when invalid_parameter_value then raise notice 'OK : impossible de terminer une séance sans série validée'; end;
end $$;
insert into session_sets (session_id, exercise_id, exercise_name, exercise_order, set_order, weight_kg, reps, rpe, set_type, done) values
 ('33333333-0000-0000-0000-000000000001','Leg_Press','Presse à cuisses',1,1,80,12,7,'normale',true),
 ('33333333-0000-0000-0000-000000000001','Leg_Press','Presse à cuisses',1,2,90,10,8.5,'normale',true),
 ('33333333-0000-0000-0000-000000000001','Leg_Press','Presse à cuisses',1,3,70,12,null,'degressive',true),
 ('33333333-0000-0000-0000-000000000001','Leg_Press','Presse à cuisses',1,4,100,3,10,'ratee',true);
update workout_sessions set finished_at = now() where id = '33333333-0000-0000-0000-000000000001';
select pg_temp.check((select finished_at is null from workout_sessions), 'séance : impossible de la marquer terminée sans passer par le serveur');
select public.finish_session('33333333-0000-0000-0000-000000000001');
select public.finish_session('33333333-0000-0000-0000-000000000001');
select pg_temp.check((select finished_at is not null from workout_sessions), 'séance terminée');
select pg_temp.check((select count(*) from xp_events where source_key like 'session:%' and revoked_at is null) = 1 and (select amount from xp_events where source_key like 'session:%') = 30, 'séance : +30 XP une seule fois');
select pg_temp.check(exists (select 1 from xp_events where source='day_complete' and revoked_at is null), 'les 3 objectifs faits : bonus journée parfaite');

do $$ begin
  begin insert into session_sets (session_id, exercise_id, exercise_name, rpe) values ('33333333-0000-0000-0000-000000000001','x','x', 11);
    raise exception 'ÉCHEC : RPE 11 accepté';
  exception when check_violation then raise notice 'OK : RPE limité à 1–10'; end;
  begin insert into daily_checks (user_id, day, code) values (auth.uid(), current_date - 1, 'sleep');
    raise exception 'ÉCHEC : objectif inscrit directement';
  exception when insufficient_privilege then raise notice 'OK : objectifs fixes non modifiables directement'; end;
end $$;

-- Mesures
insert into body_metrics (day, weight_kg, body_fat_pct, muscle_mass_kg) values (current_date - 30, 57.2, 24.0, 23.1), (current_date, 56.0, 22.5, 23.6);
select pg_temp.check((select count(*) from body_metrics) = 2, 'mesures corporelles enregistrées');

-- ===================== B ne voit rien de A =====================
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-000000000002', false);
select pg_temp.check((select count(*) from workout_sessions) + (select count(*) from session_sets) + (select count(*) from workout_templates)
  + (select count(*) from template_exercises) + (select count(*) from body_metrics) + (select count(*) from daily_checks) = 0, 'B ne voit aucune séance, série, modèle, mesure ou objectif de A');
do $$ begin
  begin insert into session_sets (session_id, exercise_id, exercise_name) values ('33333333-0000-0000-0000-000000000001','x','x');
    raise exception 'ÉCHEC : B ajoute une série dans la séance de A';
  exception when insufficient_privilege then raise notice 'OK : B ne peut pas écrire dans une séance de A'; end;
  begin insert into template_exercises (template_id, exercise_id, exercise_name) values ('22222222-0000-0000-0000-000000000001','x','x');
    raise exception 'ÉCHEC : B modifie un modèle de A';
  exception when insufficient_privilege then raise notice 'OK : B ne peut pas modifier un modèle de A'; end;
  begin perform public.finish_session('33333333-0000-0000-0000-000000000001'); raise exception 'ÉCHEC';
  exception when no_data_found then raise notice 'OK : B ne peut pas terminer une séance de A'; end;
end $$;
-- jour de repos : seulement 2 objectifs
select public.set_sleep(true);
insert into water_logs (day, amount_ml) values (current_date, 2500);
select pg_temp.check(exists (select 1 from xp_events where source='day_complete' and revoked_at is null), 'jour de repos : eau + sommeil suffisent pour la journée parfaite');

-- ===================== suppression de séance =====================
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false);
select public.delete_session('33333333-0000-0000-0000-000000000001');
select pg_temp.check(not exists (select 1 from session_sets), 'séance supprimée avec ses séries');
select pg_temp.check(not exists (select 1 from daily_checks where code='session'), 'objectif séance retiré après suppression');
select pg_temp.check(not exists (select 1 from xp_events where source='day_complete' and revoked_at is null), 'bonus journée retiré');

reset role; set role anon;
do $$ begin
  begin perform 1 from public.workout_sessions; raise exception 'ÉCHEC';
  exception when insufficient_privilege then raise notice 'OK : aucun accès anonyme aux séances'; end;
end $$;
reset role;
\echo 'TESTS 003 PASSÉS'
