-- Pruebas de Progreso: cada cliente escribe solo lo suyo y solo si su plan lo incluye; el coach solo lee.
\set ON_ERROR_STOP on
\o /dev/null
begin;
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin if cond is not true then raise exception 'FALLA: %', msg; end if; raise notice 'ok - %', msg; end $$;
create or replace function pg_temp.as_user(p uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', coalesce(p::text, ''), false); end $$;
-- true si la sentencia falla (RLS o restricción)
create or replace function pg_temp.fails(sql text) returns boolean language plpgsql as $$
begin execute sql; return false; exception when others then return true; end $$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-c000-00000000000a', 'pg-coach@x.com', '{}'),
  ('00000000-0000-4000-c000-00000000000b', 'pg-pro@x.com', '{}'),
  ('00000000-0000-4000-c000-00000000000c', 'pg-starter@x.com', '{}'),
  ('00000000-0000-4000-c000-00000000000d', 'pg-sinplan@x.com', '{}');
update public.profiles set role = 'admin' where id = '00000000-0000-4000-c000-00000000000a';
select public.grant_manual_membership('00000000-0000-4000-c000-00000000000a', '00000000-0000-4000-c000-00000000000b', 'pro', 1, 'zelle', '', 3999);
select public.grant_manual_membership('00000000-0000-4000-c000-00000000000a', '00000000-0000-4000-c000-00000000000c', 'starter', 1, 'zelle', '', 1999);

select pg_temp.ok(exists (select 1 from storage.buckets where id = 'progress-photos' and not public), 'bucket de fotos privado');

set role authenticated;

-- PRO: peso, medidas, fotos y entrenamientos.
select pg_temp.as_user('00000000-0000-4000-c000-00000000000b');
insert into public.body_logs (logged_on, weight_lb, waist_in) values (current_date - 14, 182.4, 34);
insert into public.body_logs (logged_on, weight_lb) values (current_date, 178.0);
select pg_temp.ok((select count(*) from public.body_logs) = 2, 'PRO registra su peso');
update public.body_logs set weight_lb = 177.6 where logged_on = current_date;
select pg_temp.ok((select weight_lb from public.body_logs where logged_on = current_date) = 177.6, 'PRO corrige un registro');
select pg_temp.ok(pg_temp.fails($$insert into public.body_logs (logged_on, weight_lb) values (current_date, 170)$$), 'un registro por día');
select pg_temp.ok(pg_temp.fails($$insert into public.body_logs (logged_on) values (current_date - 1)$$), 'un registro vacío no se guarda');
select pg_temp.ok(pg_temp.fails($$insert into public.body_logs (logged_on, weight_lb) values (current_date + 5, 170)$$), 'no acepta fechas futuras');
select pg_temp.ok(pg_temp.fails($$insert into public.body_logs (logged_on, weight_lb) values (current_date - 2, 9)$$), 'no acepta un peso imposible');
select pg_temp.ok(pg_temp.fails($$insert into public.body_logs (user_id, logged_on, weight_lb) values ('00000000-0000-4000-c000-00000000000c', current_date - 3, 150)$$), 'no escribe en la cuenta de otro');

insert into storage.objects (bucket_id, name) values ('progress-photos', '00000000-0000-4000-c000-00000000000b/a.jpg');
insert into public.progress_photos (taken_on, pose, path) values (current_date, 'frente', '00000000-0000-4000-c000-00000000000b/a.jpg');
select pg_temp.ok((select count(*) from public.progress_photos) = 1, 'PRO sube una foto');
select pg_temp.ok(pg_temp.fails($$insert into storage.objects (bucket_id, name) values ('progress-photos', '00000000-0000-4000-c000-00000000000c/x.jpg')$$), 'no sube archivos a la carpeta de otro');
select pg_temp.ok(pg_temp.fails($$insert into public.progress_photos (taken_on, pose, path) values (current_date, 'lado', '00000000-0000-4000-c000-00000000000c/x.jpg')$$), 'la foto debe estar en su carpeta');

insert into public.workout_logs (done_on, day_number, day_name) values (current_date, 1, 'Pierna');
select pg_temp.ok((select count(*) from public.workout_logs) = 1, 'PRO marca un día como hecho');
select pg_temp.ok(pg_temp.fails($$insert into public.workout_logs (done_on, day_number) values (current_date, 1)$$), 'el mismo día no se marca dos veces');
select pg_temp.ok(pg_temp.fails($$insert into public.workout_logs (done_on, day_number) values (current_date - 30, 2)$$), 'no marca entrenamientos de hace un mes');

-- STARTER: peso y entrenamientos sí, fotos no.
select pg_temp.as_user('00000000-0000-4000-c000-00000000000c');
select pg_temp.ok((select count(*) from public.body_logs) = 0 and (select count(*) from public.progress_photos) = 0, 'STARTER no ve el progreso de otro');
select pg_temp.ok((select count(*) from storage.objects) = 0, 'STARTER no ve las fotos de otro');
insert into public.body_logs (logged_on, weight_lb) values (current_date, 150);
select pg_temp.ok((select count(*) from public.body_logs) = 1, 'STARTER registra su peso');
select pg_temp.ok(pg_temp.fails($$insert into storage.objects (bucket_id, name) values ('progress-photos', '00000000-0000-4000-c000-00000000000c/x.jpg')$$), 'STARTER no sube fotos');
insert into public.workout_logs (done_on, day_number) values (current_date, 2);
select pg_temp.ok((select count(*) from public.workout_logs) = 1, 'STARTER marca entrenamientos');

-- Sin membresía: no escribe.
select pg_temp.as_user('00000000-0000-4000-c000-00000000000d');
select pg_temp.ok(pg_temp.fails($$insert into public.body_logs (logged_on, weight_lb) values (current_date, 150)$$), 'sin membresía no registra peso');
select pg_temp.ok(pg_temp.fails($$insert into public.workout_logs (done_on, day_number) values (current_date, 1)$$), 'sin membresía no marca entrenamientos');

-- Coach: ve todo, no escribe por el cliente.
select pg_temp.as_user('00000000-0000-4000-c000-00000000000a');
select pg_temp.ok((select count(*) from public.body_logs) = 3, 'el coach ve el peso de todos');
select pg_temp.ok((select count(*) from public.progress_photos) = 1 and (select count(*) from storage.objects where bucket_id = 'progress-photos') = 1, 'el coach ve las fotos');
select pg_temp.ok(pg_temp.fails($$insert into public.body_logs (user_id, logged_on, weight_lb) values ('00000000-0000-4000-c000-00000000000b', current_date - 4, 170)$$), 'el coach no escribe por el cliente');

-- El cliente PRO borra su foto y su historial (sin depender de su plan).
select pg_temp.as_user('00000000-0000-4000-c000-00000000000b');
delete from public.progress_photos; delete from storage.objects where bucket_id = 'progress-photos';
select pg_temp.ok((select count(*) from public.progress_photos) = 0, 'el cliente borra su foto');
reset role;
select pg_temp.ok((select count(*) from storage.objects) = 0, 'y el archivo también');
do $$ begin raise notice 'PRUEBAS DE PROGRESO PASARON'; end $$;
rollback;
