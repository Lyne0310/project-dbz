\set ON_ERROR_STOP on
set client_min_messages = notice;
create or replace function pg_temp.check(cond boolean, msg text) returns void language plpgsql as $$
begin if cond is distinct from true then raise exception 'ÉCHEC : %', msg; end if; raise notice 'OK : %', msg; end $$;
insert into auth.users (id, email) values ('aaaaaaaa-0000-0000-0000-000000000001','a@t.fr'), ('bbbbbbbb-0000-0000-0000-000000000002','b@t.fr');
set role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false);
update profiles set rank_refs = '{"leg_press": 300}';
insert into user_ranks (rank_ex, level, performance) values ('leg_press', 0, 120), ('leg_press', 1, 120);
insert into user_ranks (rank_ex, level, performance) values ('leg_press', 1, 120) on conflict do nothing;
select pg_temp.check((select count(*) from user_ranks) = 2, 'rangs enregistrés sans doublon');
do $$ begin
  begin delete from user_ranks; if found then raise exception 'ÉCHEC : rang supprimé'; end if; raise exception 'ÉCHEC : suppression autorisée';
  exception when insufficient_privilege then raise notice 'OK : un rang obtenu ne peut pas être supprimé'; end;
  begin update user_ranks set level = 18; raise exception 'ÉCHEC';
  exception when insufficient_privilege then raise notice 'OK : un rang ne peut pas être modifié'; end;
end $$;
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-000000000002', false);
select pg_temp.check((select count(*) from user_ranks) = 0, 'B ne voit pas les rangs de A');
do $$ begin
  begin insert into user_ranks (user_id, rank_ex, level, performance) values ('aaaaaaaa-0000-0000-0000-000000000001', 'squat', 18, 999); raise exception 'ÉCHEC';
  exception when insufficient_privilege then raise notice 'OK : B ne peut pas attribuer de rang à A'; end;
end $$;
reset role;
\echo 'TESTS 005 PASSÉS'
