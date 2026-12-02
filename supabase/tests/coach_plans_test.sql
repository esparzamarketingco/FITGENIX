-- Pruebas de los planes del coach: quién guarda, quién publica y qué ve cada cliente según su plan.
\set ON_ERROR_STOP on
\o /dev/null
begin; -- todo se deshace al final para no afectar las otras pruebas
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin if cond is not true then raise exception 'FALLA: %', msg; end if; raise notice 'ok - %', msg; end $$;
create or replace function pg_temp.as_user(p uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', coalesce(p::text, ''), false); end $$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-b000-00000000000a', 'cp-coach@x.com', '{}'),
  ('00000000-0000-4000-b000-00000000000b', 'cp-pro@x.com', '{}'),
  ('00000000-0000-4000-b000-00000000000c', 'cp-starter@x.com', '{}'),
  ('00000000-0000-4000-b000-00000000000d', 'cp-otro@x.com', '{}');
update public.profiles set role = 'admin' where id = '00000000-0000-4000-b000-00000000000a';
select public.grant_manual_membership('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-b000-00000000000b', 'pro', 1, 'zelle', '', 3999);
select public.grant_manual_membership('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-b000-00000000000c', 'starter', 1, 'zelle', '', 1999);
select public.grant_manual_membership('00000000-0000-4000-b000-00000000000a', '00000000-0000-4000-b000-00000000000d', 'pro', 1, 'zelle', '', 3999);

select pg_temp.ok((select count(*) from public.foods) > 100, 'trae la biblioteca de alimentos');
select pg_temp.ok((select count(distinct category) from public.foods) = 9, 'alimentos en las 9 categorías');

-- Datos que usa el resto de la prueba.
create temp table ids as select
  (select id from public.foods where name = 'Pechuga de pollo') as pollo,
  (select id from public.foods where name = 'Huevo entero') as huevo,
  (select id from public.exercises where name = 'Sentadilla con barra') as sentadilla,
  (select id from public.exercises where name = 'Plancha abdominal') as plancha;
grant select on ids to authenticated;

-- El coach arma el plan y la rutina del cliente PRO.
set role authenticated; select pg_temp.as_user('00000000-0000-4000-b000-00000000000a');
select public.save_meal_plan('00000000-0000-4000-b000-00000000000b', 'Definición', 'Toma 3 litros de agua',
  jsonb_build_array(
    jsonb_build_object('name', 'Desayuno', 'time', '07:00', 'comment', '', 'items', jsonb_build_array(
      jsonb_build_object('food_id', (select huevo from ids), 'quantity', 3, 'comment', 'revueltos'))),
    jsonb_build_object('name', 'Comida', 'time', '14:00', 'comment', '', 'items', jsonb_build_array(
      jsonb_build_object('food_id', (select pollo from ids), 'quantity', 150, 'comment', '')))));
select public.save_routine('00000000-0000-4000-b000-00000000000b', 3, 'Calienta 10 minutos',
  jsonb_build_array(
    jsonb_build_object('day_number', 1, 'name', 'Pierna', 'comment', '', 'exercises', jsonb_build_array(
      jsonb_build_object('exercise_id', (select sentadilla from ids), 'sets', 4, 'reps', '8-10', 'suggested_weight', '60 kg', 'rest', '90 s', 'comment', '')),
      'cardio', jsonb_build_object('cardio_type', 'Caminadora', 'duration_min', 20, 'intensity', 'Moderada', 'comment', '')),
    jsonb_build_object('day_number', 2, 'name', 'Core', 'comment', '', 'exercises', jsonb_build_array(
      jsonb_build_object('exercise_id', (select plancha from ids), 'sets', 3, 'reps', '45 s', 'suggested_weight', '', 'rest', '60 s', 'comment', '')),
      'cardio', null),
    jsonb_build_object('day_number', 5, 'name', 'Fuera de rango', 'comment', '', 'exercises', '[]'::jsonb, 'cardio', null)));
select pg_temp.ok((select count(*) from public.meals m join public.meal_plans p on p.id = m.plan_id where p.client_id = '00000000-0000-4000-b000-00000000000b') = 2, 'guardó 2 comidas');
select pg_temp.ok((select count(*) from public.routine_days d join public.routines r on r.id = d.routine_id where r.client_id = '00000000-0000-4000-b000-00000000000b') = 2, 'guardó solo los días dentro de los días por semana');

-- Volver a guardar reemplaza, no duplica.
select public.save_meal_plan('00000000-0000-4000-b000-00000000000b', 'Definición', '',
  jsonb_build_array(jsonb_build_object('name', 'Desayuno', 'time', '07:00', 'comment', '', 'items', jsonb_build_array(
    jsonb_build_object('food_id', (select huevo from ids), 'quantity', 2, 'comment', '')))));
select pg_temp.ok((select count(*) from public.meal_plans where client_id = '00000000-0000-4000-b000-00000000000b') = 1, 'un solo plan por cliente');
select pg_temp.ok((select count(*) from public.meals m join public.meal_plans p on p.id = m.plan_id where p.client_id = '00000000-0000-4000-b000-00000000000b') = 1, 'al guardar de nuevo reemplaza las comidas');

-- Plan y rutina para el cliente STARTER (no tiene nutrición en su plan).
select public.save_meal_plan('00000000-0000-4000-b000-00000000000c', '', '', '[]'::jsonb);
select public.save_routine('00000000-0000-4000-b000-00000000000c', 2, '', '[]'::jsonb);
select public.publish_plans('00000000-0000-4000-b000-00000000000c', true, true);
select pg_temp.ok((select count(*) from public.admin_audit_log where action in ('meal_plan.save', 'routine.save', 'plans.publish')) = 6, 'cada guardado y publicación queda en el registro');

-- Antes de publicar, el cliente no ve nada.
select pg_temp.as_user('00000000-0000-4000-b000-00000000000b');
select pg_temp.ok((select count(*) from public.meal_plans) = 0, 'el borrador no es visible para el cliente');
select pg_temp.ok((select count(*) from public.routines) = 0, 'la rutina en borrador no es visible');

-- Un miembro no puede guardar ni publicar.
do $$ begin
  begin perform public.save_meal_plan('00000000-0000-4000-b000-00000000000b', 'x', '', '[]'::jsonb); raise exception 'FALLA: el miembro guardó un plan';
  exception when raise_exception then if sqlerrm like 'FALLA%' then raise; end if; raise notice 'ok - un miembro no puede guardar planes'; end;
  begin perform public.publish_plans('00000000-0000-4000-b000-00000000000b', true, true); raise exception 'FALLA: el miembro publicó';
  exception when raise_exception then if sqlerrm like 'FALLA%' then raise; end if; raise notice 'ok - un miembro no puede publicar'; end;
  begin perform public.coach_create_food('Pizza', 'Carbohidratos', 250, 10, 30, 10, 2, null, null); raise exception 'FALLA: el miembro creó un alimento';
  exception when raise_exception then if sqlerrm like 'FALLA%' then raise; end if; raise notice 'ok - un miembro no puede crear alimentos'; end;
  begin insert into public.meal_plans (client_id) values ('00000000-0000-4000-b000-00000000000b'); raise exception 'FALLA: escribió directo';
  exception when insufficient_privilege then raise notice 'ok - nadie escribe directo en las tablas'; end;
end $$;

-- El coach publica.
select pg_temp.as_user('00000000-0000-4000-b000-00000000000a');
select public.publish_plans('00000000-0000-4000-b000-00000000000b', true, true);
select public.publish_plans('00000000-0000-4000-b000-00000000000b', false, true);
reset role;
select pg_temp.ok((select count(*) from public.notifications where user_id = '00000000-0000-4000-b000-00000000000b' and kind in ('meal_plan', 'routine')) = 2, 'el cliente recibe dos avisos');
select pg_temp.ok((select count(*) from public.notifications where user_id = '00000000-0000-4000-b000-00000000000b' and kind = 'plan_update') = 1, 'republicar avisa que se actualizó');
set role authenticated;
select pg_temp.ok(public.coach_create_food('Pan de centeno', 'Carbohidratos', 259, 8.5, 48, 3.3, 5.8, 32, 'rebanada') is not null, 'el coach agrega un alimento');
do $$ begin
  begin perform public.coach_create_food('pan de centeno', 'Carbohidratos', 1, 1, 1, 1, 1, null, null); raise exception 'FALLA: alimento repetido';
  exception when unique_violation then raise notice 'ok - no repite alimentos'; end;
end $$;
-- Ocultar un ejercicio que ya está en una rutina.
reset role;
update public.exercises set active = false where name = 'Plancha abdominal';

-- Cliente PRO: ve su plan y su rutina publicados, con los alimentos y ejercicios (aunque esté oculto en la biblioteca).
set role authenticated; select pg_temp.as_user('00000000-0000-4000-b000-00000000000b');
select pg_temp.ok((select count(*) from public.meal_plans) = 1, 'PRO ve su plan alimenticio');
select pg_temp.ok((select count(*) from public.meal_items i join public.foods f on f.id = i.food_id) = 1, 'PRO ve los alimentos de su plan');
select pg_temp.ok((select count(*) from public.routine_exercises re join public.exercises e on e.id = re.exercise_id) = 2, 'PRO ve los ejercicios de su rutina, incluido el oculto');
select pg_temp.ok((select count(*) from public.cardio_sessions) = 1, 'PRO ve su cardio');

-- Otro cliente no ve lo ajeno.
select pg_temp.as_user('00000000-0000-4000-b000-00000000000d');
select pg_temp.ok((select count(*) from public.meal_plans) = 0, 'otro cliente no ve planes ajenos');
select pg_temp.ok((select count(*) from public.routine_days) = 0, 'otro cliente no ve rutinas ajenas');
select pg_temp.ok((select count(*) from public.exercises where name = 'Plancha abdominal') = 0, 'otro cliente no ve el ejercicio oculto');

-- STARTER: ve su rutina, pero no el plan alimenticio (nutrición es de PRO en adelante).
select pg_temp.as_user('00000000-0000-4000-b000-00000000000c');
select pg_temp.ok((select count(*) from public.routines) = 1, 'STARTER ve su rutina');
select pg_temp.ok((select count(*) from public.meal_plans) = 0, 'STARTER no ve el plan alimenticio');
select pg_temp.ok((select count(*) from public.foods) = 0, 'STARTER no ve la biblioteca de alimentos');
reset role; select pg_temp.as_user(null);

-- Anónimo: sin acceso.
set role anon;
do $$ begin
  begin perform count(*) from public.meal_plans; raise exception 'FALLA: anónimo leyó';
  exception when insufficient_privilege then raise notice 'ok - anónimo no puede leer planes'; end;
end $$;
reset role;
rollback;
\echo 'PRUEBAS DE PLANES DEL COACH PASARON'
