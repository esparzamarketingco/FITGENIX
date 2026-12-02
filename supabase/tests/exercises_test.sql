-- Pruebas de la biblioteca de ejercicios: quién la ve y quién la edita.
\set ON_ERROR_STOP on
\o /dev/null
begin; -- todo se deshace al final para no afectar las otras pruebas
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin if cond is not true then raise exception 'FALLA: %', msg; end if; raise notice 'ok - %', msg; end $$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-a000-00000000000a', 'ex-admin@x.com', '{}'),
  ('00000000-0000-4000-a000-00000000000b', 'ex-paga@x.com', '{}'),
  ('00000000-0000-4000-a000-00000000000c', 'ex-sinplan@x.com', '{}');
update public.profiles set role = 'admin' where id = '00000000-0000-4000-a000-00000000000a';
select public.grant_manual_membership('00000000-0000-4000-a000-00000000000a', '00000000-0000-4000-a000-00000000000b', 'starter', 1, 'zelle', '', 1999);

create temp table n as select count(*)::int as total from public.exercises;
grant select on n to authenticated;
select pg_temp.ok((select total from n) > 100, 'trae la biblioteca base (más de 100 ejercicios)');
select pg_temp.ok(not exists (select 1 from information_schema.columns where table_name = 'exercises' and column_name = 'youtube_id'), 'ya no guarda videos');
select pg_temp.ok((select muscle_group from public.exercises where name = 'Curl de bíceps con mancuernas') = 'biceps', 'el curl quedó en bíceps');
do $$ begin
  begin insert into public.exercises (name, muscle_group) values ('Grupo raro', 'cola');
    raise exception 'FALLA: aceptó un grupo muscular inválido';
  exception when check_violation then raise notice 'ok - solo acepta grupos musculares conocidos'; end;
  begin insert into public.exercises (name, muscle_group) values ('plancha abdominal', 'core');
    raise exception 'FALLA: nombre repetido';
  exception when unique_violation then raise notice 'ok - no repite nombres (sin importar mayúsculas)'; end;
end $$;
update public.exercises set active = false where name = 'Dominadas';

-- Miembro con plan: ve los activos, no los ocultos, y no puede editar.
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-4000-a000-00000000000b', false);
select pg_temp.ok((select count(*) from public.exercises) = (select total from n) - 1, 'miembro con plan ve todos menos el oculto');
do $$ begin
  begin update public.exercises set name = 'Hack'; raise exception 'FALLA: el miembro editó';
  exception when insufficient_privilege then raise notice 'ok - miembro no puede editar'; end;
end $$;
reset role; select set_config('request.jwt.claim.sub', '', false);

-- Sin membresía: no ve nada.
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-4000-a000-00000000000c', false);
select pg_temp.ok((select count(*) from public.exercises) = 0, 'sin membresía no ve ejercicios');
reset role; select set_config('request.jwt.claim.sub', '', false);

-- Admin: ve todos, ocultos incluidos.
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-4000-a000-00000000000a', false);
select pg_temp.ok((select count(*) from public.exercises) = (select total from n), 'admin ve todos, ocultos incluidos');
reset role; select set_config('request.jwt.claim.sub', '', false);

-- Anónimo: sin acceso.
set role anon;
do $$ begin
  begin perform count(*) from public.exercises; raise exception 'FALLA: anónimo leyó';
  exception when insufficient_privilege then raise notice 'ok - anónimo no puede leer'; end;
end $$;
reset role;
rollback;
\echo 'PRUEBAS DE EJERCICIOS PASARON'
