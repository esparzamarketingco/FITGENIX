-- Pruebas de pagos manuales (Zelle): quién puede conceder acceso, vencimientos, renovaciones y RLS.
\set ON_ERROR_STOP on
\o /dev/null
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin if cond is not true then raise exception 'FALLA: %', msg; end if; raise notice 'ok - %', msg; end $$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-9000-00000000000a', 'boss@x.com', '{}'),
  ('00000000-0000-4000-9000-00000000000b', 'zelle1@x.com', '{}'),
  ('00000000-0000-4000-9000-00000000000c', 'zelle2@x.com', '{}');
update public.profiles set role = 'admin' where id = '00000000-0000-4000-9000-00000000000a';

-- ---- El cliente B avisa que pagó (lo escribe el servidor) ----
insert into public.manual_payment_requests (id, user_id, plan_id, amount_cents, method, reference)
values ('00000000-0000-4000-9000-0000000000f1', '00000000-0000-4000-9000-00000000000b', 'pro', 3999, 'zelle', 'Juan B · conf 123');
do $$ begin
  begin insert into public.manual_payment_requests (user_id, plan_id, amount_cents, method) values ('00000000-0000-4000-9000-00000000000b', 'pro', 3999, 'zelle');
    raise exception 'FALLA: dos avisos pendientes';
  exception when unique_violation then raise notice 'ok - un solo aviso pendiente por cliente'; end;
end $$;

-- ---- Un aviso NO da acceso ----
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-4000-9000-00000000000b', false);
select pg_temp.ok((select not has_access and reason = 'no_subscription' from public.membership_for(auth.uid())), 'avisar el pago no da acceso');
select pg_temp.ok((select count(*) from public.manual_payment_requests) = 1, 'el cliente ve su aviso');
do $$ begin
  begin insert into public.manual_memberships (user_id, plan_id, method, months, starts_at, ends_at)
    values (auth.uid(), 'elite', 'zelle', 12, now(), now() + interval '1 year');
    raise exception 'FALLA: el cliente se dio una membresía';
  exception when insufficient_privilege then raise notice 'ok - el cliente no puede crearse una membresía manual'; end;
  begin update public.manual_payment_requests set status = 'approved'; raise exception 'FALLA: el cliente aprobó su aviso';
  exception when insufficient_privilege then raise notice 'ok - el cliente no puede aprobar su aviso'; end;
  begin perform public.grant_manual_membership(auth.uid(), auth.uid(), 'elite', 12, 'zelle', '', 0);
    raise exception 'FALLA: el cliente llamó grant_manual_membership';
  exception when insufficient_privilege then raise notice 'ok - el cliente no puede llamar la función de concesión'; end;
end $$;
reset role; select set_config('request.jwt.claim.sub', '', false);

-- ---- Solo un admin puede conceder ----
do $$ begin
  begin perform public.grant_manual_membership('00000000-0000-4000-9000-00000000000c', '00000000-0000-4000-9000-00000000000b', 'pro', 1, 'zelle', '', 3999);
    raise exception 'FALLA: un miembro concedió acceso';
  exception when raise_exception then
    if sqlerrm like 'FALLA%' then raise; end if; raise notice 'ok - un actor que no es admin no puede conceder'; end;
end $$;

-- ---- El admin confirma el pago: acceso PRO por un mes ----
select public.grant_manual_membership('00000000-0000-4000-9000-00000000000a', '00000000-0000-4000-9000-00000000000b', 'pro', 1, 'zelle', 'conf 123', 3999,
  '00000000-0000-4000-9000-0000000000f1');
select pg_temp.ok((select status = 'approved' and reviewed_by = '00000000-0000-4000-9000-00000000000a' from public.manual_payment_requests
  where id = '00000000-0000-4000-9000-0000000000f1'), 'confirmar marca el aviso como aprobado');
do $$ begin
  begin perform public.grant_manual_membership('00000000-0000-4000-9000-00000000000a', '00000000-0000-4000-9000-00000000000b', 'pro', 1, 'zelle', '', 3999,
    '00000000-0000-4000-9000-0000000000f1');
    raise exception 'FALLA: el mismo aviso se aprobó dos veces';
  exception when raise_exception then
    if sqlerrm like 'FALLA%' then raise; end if; raise notice 'ok - un aviso no se puede aprobar dos veces'; end;
end $$;
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-4000-9000-00000000000b', false);
select pg_temp.ok((select has_access and status = 'manual' and plan_id = 'pro' from public.membership_for(auth.uid())), 'pago confirmado => acceso PRO');
select pg_temp.ok(public.has_feature('nutrition') and not public.has_feature('coaching'), 'PRO manual da las funciones de PRO');
select pg_temp.ok((select current_period_end between now() + interval '27 days' and now() + interval '32 days' from public.membership_for(auth.uid())), 'el acceso vence en un mes');
reset role; select set_config('request.jwt.claim.sub', '', false);

-- ---- Renovar antes de vencer no hace perder días ----
select public.grant_manual_membership('00000000-0000-4000-9000-00000000000a', '00000000-0000-4000-9000-00000000000b', 'pro', 2, 'zelle', 'conf 456', 7998);
select pg_temp.ok((select current_period_end between now() + interval '88 days' and now() + interval '94 days'
  from public.membership_for('00000000-0000-4000-9000-00000000000b')), 'renovar 2 meses se suma al mes vigente (3 meses en total)');

-- ---- Subir a ELITE: empieza hoy y gana el plan más alto ----
select public.grant_manual_membership('00000000-0000-4000-9000-00000000000a', '00000000-0000-4000-9000-00000000000b', 'elite', 1, 'zelle', '', 6999);
select pg_temp.ok((select plan_id = 'elite' and 'coaching' = any(features) from public.membership_for('00000000-0000-4000-9000-00000000000b')), 'con PRO y ELITE vigentes gana ELITE');

-- ---- Revocar ----
update public.manual_memberships set revoked_at = now() where user_id = '00000000-0000-4000-9000-00000000000b' and plan_id = 'elite';
select pg_temp.ok((select plan_id = 'pro' and has_access from public.membership_for('00000000-0000-4000-9000-00000000000b')), 'revocar ELITE regresa a PRO');

-- ---- Vencida ----
insert into public.manual_memberships (user_id, plan_id, method, months, starts_at, ends_at, amount_cents)
values ('00000000-0000-4000-9000-00000000000c', 'starter', 'zelle', 1, now() - interval '40 days', now() - interval '10 days', 1999);
select pg_temp.ok((select not has_access and reason = 'manual_expired' and plan_id = 'starter' from public.membership_for('00000000-0000-4000-9000-00000000000c')), 'vencida => sin acceso y aviso de vencimiento');

-- ---- Suspendido gana sobre el pago manual ----
update public.profiles set access_suspended = true where id = '00000000-0000-4000-9000-00000000000b';
select pg_temp.ok((select not has_access and reason = 'suspended' from public.membership_for('00000000-0000-4000-9000-00000000000b')), 'suspendido => sin acceso aunque haya pagado');
update public.profiles set access_suspended = false where id = '00000000-0000-4000-9000-00000000000b';

-- ---- Privacidad y métricas ----
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-4000-9000-00000000000c', false);
select pg_temp.ok((select count(*) from public.manual_memberships) = 1 and (select count(*) from public.manual_payment_requests) = 0, 'cada cliente ve solo lo suyo');
do $$ begin
  begin perform public.admin_manual_metrics(now() - interval '30 days', now()); raise exception 'FALLA: el miembro leyó métricas manuales';
  exception when raise_exception then
    if sqlerrm like 'FALLA%' then raise; end if; raise notice 'ok - miembro no puede leer métricas manuales'; end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-9000-00000000000a', false);
select pg_temp.ok((select (m->>'active_members')::int = 1 and (m->>'revenue_cents')::int = 3999 + 7998 + 1999 and (m->>'expired_30d')::int = 1
  and (m->>'pending_requests')::int = 0 from public.admin_manual_metrics(now() - interval '1 day', now() + interval '1 day') m),
  'métricas manuales: activos, ingresos (sin lo revocado), vencidos y avisos');
reset role; select set_config('request.jwt.claim.sub', '', false);
\echo 'PRUEBAS DE PAGOS MANUALES PASARON'
