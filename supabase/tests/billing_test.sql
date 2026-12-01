-- Pruebas de RLS y reglas de acceso. Falla (ON_ERROR_STOP) si alguna aserción no se cumple.
\set ON_ERROR_STOP on
\o /dev/null
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin if cond is not true then raise exception 'FALLA: %', msg; end if; raise notice 'ok - %', msg; end $$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-000000000001', 'admin@x.com', '{"first_name":"Ana","last_name":"Admin"}'),
  ('00000000-0000-4000-8000-000000000002', 'm1@x.com', '{"first_name":"Mia"}'),
  ('00000000-0000-4000-8000-000000000003', 'm2@x.com', '{}');
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000001';

-- Datos como los escribiría el webhook (service role).
insert into public.subscriptions (id, user_id, stripe_customer_id, plan_id, amount_cents, status, current_period_end, started_at) values
  ('sub_active', '00000000-0000-4000-8000-000000000002', 'cus_1', 'pro', 3999, 'active', now() + interval '20 days', now() - interval '10 days');
insert into public.payments (id, user_id, status, amount, amount_refunded, fee, stripe_created_at) values
  ('ch_1', '00000000-0000-4000-8000-000000000002', 'succeeded', 3999, 1000, 146, now()),
  ('ch_2', '00000000-0000-4000-8000-000000000002', 'failed', 3999, 0, 0, now());

select pg_temp.ok((select first_name from public.profiles where id = '00000000-0000-4000-8000-000000000002') = 'Mia', 'el registro crea el perfil');

-- ---- Como miembro 2 (suscripción activa PRO) ----
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', false);
select pg_temp.ok((select has_access from public.membership_for('00000000-0000-4000-8000-000000000002')), 'activo => acceso');
select pg_temp.ok(public.has_feature('nutrition'), 'PRO incluye nutrition');
select pg_temp.ok(not public.has_feature('coaching'), 'PRO no incluye coaching (ELITE)');
select pg_temp.ok((select count(*) from public.profiles) = 1, 'miembro solo ve su perfil');
select pg_temp.ok((select count(*) from public.subscriptions) = 1, 'miembro ve su suscripción');
select pg_temp.ok((select count(*) from public.membership_plans) = 3, 'miembro ve los planes activos');
do $$ begin
  begin update public.subscriptions set status = 'active', plan_id = 'elite'; raise exception 'FALLA: el miembro pudo escribir su suscripción';
  exception when insufficient_privilege then raise notice 'ok - miembro no puede escribir suscripciones'; end;
  begin insert into public.subscriptions (id, user_id, stripe_customer_id, status) values ('sub_fake', auth.uid(), 'cus_x', 'active');
    raise exception 'FALLA: el miembro pudo crear una suscripción';
  exception when insufficient_privilege then raise notice 'ok - miembro no puede crearse una suscripción'; end;
  begin update public.profiles set role = 'admin', access_suspended = false; raise exception 'FALLA: el miembro pudo cambiar su rol';
  exception when insufficient_privilege then raise notice 'ok - miembro no puede cambiar su rol'; end;
  begin perform public.admin_billing_metrics(now() - interval '30 days', now()); raise exception 'FALLA: el miembro leyó métricas';
  exception when raise_exception then
    if sqlerrm like 'FALLA%' then raise; end if; raise notice 'ok - miembro no puede leer métricas'; end;
  begin perform * from public.membership_for('00000000-0000-4000-8000-000000000003'); raise exception 'FALLA: leyó la membresía de otro';
  exception when raise_exception then
    if sqlerrm like 'FALLA%' then raise; end if; raise notice 'ok - miembro no puede consultar la membresía de otro'; end;
end $$;
select pg_temp.ok((select count(*) from public.stripe_events) = 0 and (select count(*) from public.admin_audit_log) = 0, 'miembro no ve eventos ni auditoría');

-- ---- Como miembro 3 (sin suscripción) ----
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000003', false);
select pg_temp.ok((select reason from public.membership_for(auth.uid())) = 'no_subscription', 'sin suscripción => sin acceso');
select pg_temp.ok((select count(*) from public.subscriptions) = 0 and (select count(*) from public.payments) = 0, 'no ve pagos ni suscripciones ajenas');

-- ---- anon ----
reset role; set role anon; select set_config('request.jwt.claim.sub', '', false);
select pg_temp.ok((select count(*) from public.membership_plans) = 3, 'visitantes ven los planes (página de precios)');
select pg_temp.ok((select count(*) from public.profiles) = 0, 'visitantes no ven perfiles');

-- ---- Estados (service role / postgres) ----
reset role;
create or replace function pg_temp.access(st text, period_end timestamptz, grace timestamptz, suspended boolean default false) returns boolean language plpgsql as $$
declare r boolean;
begin
  update public.profiles set access_suspended = suspended where id = '00000000-0000-4000-8000-000000000003';
  delete from public.subscriptions where user_id = '00000000-0000-4000-8000-000000000003';
  insert into public.subscriptions (id, user_id, stripe_customer_id, plan_id, status, current_period_end, grace_until)
  values ('sub_t', '00000000-0000-4000-8000-000000000003', 'cus_3', 'starter', st, period_end, grace);
  select has_access into r from public.membership_for('00000000-0000-4000-8000-000000000003');
  return r;
end $$;
select pg_temp.ok(pg_temp.access('trialing', now() + interval '5 days', null), 'trialing => acceso');
select pg_temp.ok(not pg_temp.access('incomplete', null, null), 'incomplete => sin acceso (pago no confirmado)');
select pg_temp.ok(not pg_temp.access('incomplete_expired', null, null), 'incomplete_expired => sin acceso');
select pg_temp.ok(pg_temp.access('past_due', now() + interval '1 day', now() + interval '3 days'), 'past_due dentro de gracia => acceso');
select pg_temp.ok(not pg_temp.access('past_due', now() + interval '1 day', now() - interval '1 hour'), 'past_due fuera de gracia => sin acceso');
select pg_temp.ok(not pg_temp.access('unpaid', now() + interval '1 day', null), 'unpaid => sin acceso');
select pg_temp.ok(not pg_temp.access('canceled', now() - interval '1 day', null), 'canceled => sin acceso');
select pg_temp.ok(not pg_temp.access('active', now() - interval '3 days', null), 'active con periodo vencido hace días => sin acceso');
select pg_temp.ok(not pg_temp.access('active', now() + interval '10 days', null, true), 'suspendido por admin => sin acceso');

-- ---- Como admin ----
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', false);
select pg_temp.ok((select count(*) from public.profiles) = 3, 'admin ve todos los perfiles');
select pg_temp.ok((select (m->>'mrr_cents')::int = 3999 and (m->>'gross_cents')::int = 3999 and (m->>'refunded_cents')::int = 1000
  and (m->>'fee_cents')::int = 146 and (m->>'failed_payments')::int = 1 and (m->>'successful_payments')::int = 1
  from public.admin_billing_metrics(now() - interval '1 day', now() + interval '1 day') m), 'métricas: MRR, bruto, reembolsos, comisiones y pagos');
reset role;
\echo 'TODAS LAS PRUEBAS DE BASE DE DATOS PASARON'
