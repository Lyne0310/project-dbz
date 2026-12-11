\set ON_ERROR_STOP on
set client_min_messages = notice;
set timezone = 'Europe/Paris';
create or replace function pg_temp.check(cond boolean, msg text) returns void language plpgsql as $$
begin if cond is distinct from true then raise exception 'ÉCHEC : %', msg; end if; raise notice 'OK : %', msg; end $$;
insert into auth.users (id, email) values ('aaaaaaaa-0000-0000-0000-000000000001','a@t.fr');
set role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false);
select public.set_sleep(true);
select pg_temp.check((select label from xp_events where source_key like 'sleep:%') = 'Objectif : dormir au moins 8 h' and (select amount from xp_events where source_key like 'sleep:%') = 20, 'sommeil : 8 h, toujours 20 XP');
insert into user_ranks (rank_ex, level, performance) values ('bench', 5, 50);
select public.reset_ranks_for_new_scale();
select pg_temp.check(not exists (select 1 from user_ranks) and (select ranks_scale from profiles) = 2, 'recalcul unique : anciens rangs effacés, échelle 2');
insert into user_ranks (rank_ex, level, performance) values ('bench', 1, 50);
select public.reset_ranks_for_new_scale();
select pg_temp.check((select count(*) from user_ranks) = 1, 'le recalcul ne se refait pas une deuxième fois');
insert into workout_sessions (id, name) values ('33333333-0000-0000-0000-000000000001','A'), ('33333333-0000-0000-0000-000000000002','B');
insert into user_ranks (rank_ex, level, performance, session_id) values ('squat', 0, 60, '33333333-0000-0000-0000-000000000001'), ('squat', 1, 60, '33333333-0000-0000-0000-000000000001'), ('squat', 20, 300, '33333333-0000-0000-0000-000000000002');
select pg_temp.check((select max(level) from user_ranks) = 20, 'Ultra Instinct (niveau 20) accepté');
select public.delete_session('33333333-0000-0000-0000-000000000002');
select pg_temp.check(not exists (select 1 from user_ranks where level = 20) and (select count(*) from user_ranks where rank_ex = 'squat') = 2, 'suppression de séance : seul le rang qui en dépend disparaît');
reset role;
\echo 'TESTS 006 PASSÉS'
