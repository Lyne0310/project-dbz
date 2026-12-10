\set ON_ERROR_STOP on
set client_min_messages = notice;
set timezone = 'Europe/Paris';
create or replace function pg_temp.check(cond boolean, msg text) returns void language plpgsql as $$
begin if cond is distinct from true then raise exception 'ÉCHEC : %', msg; end if; raise notice 'OK : %', msg; end $$;
insert into auth.users (id, email) values ('aaaaaaaa-0000-0000-0000-000000000001','a@t.fr'), ('bbbbbbbb-0000-0000-0000-000000000002','b@t.fr');
set role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false);
update profiles set nutrition_goal = 'recomposition', calorie_target_override = 1900;
select pg_temp.check((select nutrition_goal from profiles) = 'recomposition', 'objectif recomposition accepté');
insert into custom_foods (name, kcal_100, protein_100, carbs_100, fat_100, unit_label, unit_grams) values ('Shaker whey maison', 380, 75, 8, 6, 'dose', 30);
insert into food_logs (day, meal, source, name, quantity, unit, kcal_100, protein_100, carbs_100, fat_100) values
 (current_date, 'dejeuner', 'off', 'Poulet', 150, 'g', 121, 22.5, 0, 3.4),
 (current_date, 'dejeuner', 'off', 'Riz cuit', 200, 'g', 146, 2.9, 31.7, 0.6);
select pg_temp.check((select count(*) from food_logs) = 2, 'aliments ajoutés au journal');
do $$ begin
  begin insert into food_logs (day, meal, source, name, quantity, unit, kcal_100) values (current_date, 'dejeuner', 'off', 'x', 1, 'unite', 100);
    raise exception 'ÉCHEC'; exception when check_violation then raise notice 'OK : une unité exige son poids en grammes'; end;
  begin insert into food_logs (day, meal, source, name, quantity, unit, kcal_100) values (current_date, 'gouter', 'off', 'x', 1, 'g', 100);
    raise exception 'ÉCHEC'; exception when check_violation then raise notice 'OK : repas invalide refusé'; end;
end $$;
insert into workout_sessions (id, name) values ('33333333-0000-0000-0000-000000000001', 'Test');
update workout_sessions set paused_at = now(), time_offset_s = 300;
select pg_temp.check((select time_offset_s from workout_sessions) = 300, 'chrono : pause et décalage enregistrés');
insert into session_sets (session_id, exercise_id, exercise_name, tempo, done) values ('33333333-0000-0000-0000-000000000001','Leg_Press','Presse','3-1-1-0', true);
do $$ begin
  begin insert into session_sets (session_id, exercise_id, exercise_name, tempo) values ('33333333-0000-0000-0000-000000000001','x','x','lent'); raise exception 'ÉCHEC';
  exception when check_violation then raise notice 'OK : tempo au format 3-1-1-0'; end;
end $$;
insert into exercise_photos (exercise_id, image_data) values ('boxe_sac', 'data:image/jpeg;base64,AAAA');
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-000000000002', false);
select pg_temp.check((select count(*) from food_logs) + (select count(*) from custom_foods) + (select count(*) from exercise_photos) = 0, 'B ne voit ni le journal, ni les aliments, ni les photos de A');
reset role;
\echo 'TESTS 004 PASSÉS'
