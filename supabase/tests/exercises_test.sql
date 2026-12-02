-- Pruebas de la biblioteca de ejercicios: quién la ve, quién la edita y qué videos acepta.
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

select pg_temp.ok((select count(*) from public.exercises) = 13, 'trae 13 ejercicios base');
do $$ begin
  begin insert into public.exercises (name, muscle_group, youtube_id) values ('Video malo', 'core', 'https://youtu.be/x');
    raise exception 'FALLA: aceptó un enlace completo como id';
  exception when check_violation then raise notice 'ok - solo acepta el id de 11 caracteres'; end;
  begin insert into public.exercises (name, muscle_group) values ('plancha abdominal', 'core');
    raise exception 'FALLA: nombre repetido';
  exception when unique_violation then raise notice 'ok - no repite nombres (sin importar mayúsculas)'; end;
end $$;
update public.exercises set youtube_id = 'dQw4w9WgXcQ' where name = 'Plancha abdominal';
update public.exercises set active = false where name = 'Dominadas';

-- Miembro con plan: ve los activos, no los ocultos, y no puede editar.
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-4000-a000-00000000000b', false);
select pg_temp.ok((select count(*) from public.exercises) = 12, 'miembro con plan ve los 12 activos');
select pg_temp.ok((select youtube_id from public.exercises where name = 'Plancha abdominal') = 'dQw4w9WgXcQ', 'miembro ve el video');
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
select pg_temp.ok((select count(*) from public.exercises) = 13, 'admin ve todos, ocultos incluidos');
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
