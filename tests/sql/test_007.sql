\set ON_ERROR_STOP on
set client_min_messages = notice;
create or replace function pg_temp.check(cond boolean, msg text) returns void language plpgsql as $$
begin if cond is distinct from true then raise exception 'ÉCHEC : %', msg; end if; raise notice 'OK : %', msg; end $$;
create or replace function pg_temp.fails(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then return true; end $$;
insert into auth.users (id, email) values ('aaaaaaaa-0000-0000-0000-000000000001','a@t.fr'), ('bbbbbbbb-0000-0000-0000-000000000002','b@t.fr');
set role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false);
insert into custom_foods (id, name, kcal_100) values ('11111111-0000-0000-0000-000000000001', 'Galette maison', 210);
update custom_foods set image_data = 'data:image/jpeg;base64,/9j/AAAA' where id = '11111111-0000-0000-0000-000000000001';
select pg_temp.check((select image_data from custom_foods) like 'data:image/jpeg;base64,%', 'photo d''un aliment perso enregistrée');
select pg_temp.check(pg_temp.fails($q$update custom_foods set image_data = 'javascript:alert(1)'$q$), 'photo refusée si ce n''est pas un JPEG base64');
select pg_temp.check(pg_temp.fails($q$update custom_foods set image_data = 'data:image/jpeg;base64,' || repeat('A', 200001)$q$), 'photo trop lourde refusée');
insert into food_logs (day, meal, source, name, quantity, unit, kcal_100, image_url) values (current_date, 'dejeuner', 'off', 'Skyr', 150, 'g', 60, 'https://images.openfoodfacts.org/x.jpg');
select pg_temp.check(pg_temp.fails($q$insert into food_logs (day, meal, source, name, quantity, unit, kcal_100, image_url) values (current_date, 'dejeuner', 'off', 'X', 1, 'g', 1, 'http://x')$q$), 'image de produit : https obligatoire');
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-000000000002', false);
update custom_foods set image_data = null;
select pg_temp.check(not exists (select 1 from custom_foods), 'les photos d''un autre compte sont invisibles');
reset role;
select pg_temp.check((select image_data from custom_foods) is not null, 'un autre compte ne peut pas retirer la photo');
\echo 'TESTS 007 PASSÉS'
