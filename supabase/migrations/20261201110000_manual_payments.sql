-- FITGENIX · pagos manuales (Zelle u otro medio fuera de la app).
-- Regla central: el cliente solo AVISA que pagó. El acceso premium lo concede un administrador después de
-- verificar el dinero en su banco, y queda con fecha de vencimiento. El navegador nunca concede acceso.

-- ================= DATOS PARA RECIBIR PAGOS =================
alter table public.billing_settings
  add column manual_payee_name text not null default '' check (length(manual_payee_name) <= 100),
  add column manual_payee_contact text not null default '' check (length(manual_payee_contact) <= 100), -- correo o teléfono registrado en Zelle
  add column manual_instructions text not null default '' check (length(manual_instructions) <= 1000);

-- ================= AVISOS DE PAGO DEL CLIENTE =================
create table public.manual_payment_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan_id text not null references public.membership_plans(id),
  amount_cents int not null check (amount_cents >= 0),
  method text not null check (method in ('zelle','other')),
  reference text not null default '' check (length(reference) <= 200),   -- quién envió / número de confirmación
  status text not null default 'pending' check (status in ('pending','approved','rejected','canceled')),
  review_note text not null default '' check (length(review_note) <= 300),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
-- Un solo aviso pendiente por cliente (evita duplicados por doble clic o varias pestañas).
create unique index manual_requests_one_pending on public.manual_payment_requests (user_id) where status = 'pending';
create index on public.manual_payment_requests (status, created_at desc);
create index on public.manual_payment_requests (user_id, created_at desc);

-- ================= MEMBRESÍAS PAGADAS FUERA DE LA APP =================
create table public.manual_memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan_id text not null references public.membership_plans(id),
  method text not null check (method in ('zelle','cash','other','courtesy')),
  reference text not null default '' check (length(reference) <= 200),
  amount_cents int not null default 0 check (amount_cents >= 0),
  months int not null check (months between 1 and 12),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  request_id uuid references public.manual_payment_requests(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid references public.profiles(id) on delete set null,
  revoke_reason text not null default '' check (length(revoke_reason) <= 300)
);
create index on public.manual_memberships (user_id, ends_at desc);
create index on public.manual_memberships (ends_at) where revoked_at is null;
create index on public.manual_memberships (created_at desc);

-- Fin del acceso de un cliente en un plan: los periodos del mismo plan se encadenan, así que es el mayor ends_at.
create or replace function public.manual_access_end(p_user uuid, p_plan text) returns timestamptz
language sql stable set search_path = public as $$
  select max(ends_at) from manual_memberships where user_id = p_user and plan_id = p_plan and revoked_at is null;
$$;

/**
 * Registra un pago manual verificado por un administrador. Solo la llama el servidor (service role) y
 * vuelve a comprobar que p_actor sea admin. Si viene de un aviso del cliente, lo marca como aprobado en
 * la misma transacción (no se puede aprobar dos veces).
 * Mismo plan: el periodo nuevo empieza cuando termina el vigente (renovar antes no hace perder días).
 * Otro plan: empieza ahora; si es superior, el acceso usa el plan más alto vigente.
 */
create or replace function public.grant_manual_membership(
  p_actor uuid, p_user uuid, p_plan text, p_months int, p_method text, p_reference text, p_amount int, p_request uuid default null)
returns public.manual_memberships
language plpgsql security definer set search_path = public as $$
declare r manual_memberships; v_start timestamptz; v_req manual_payment_requests;
begin
  if not exists (select 1 from profiles where id = p_actor and role = 'admin') then raise exception 'Solo administradores'; end if;
  if not exists (select 1 from profiles where id = p_user and role = 'member') then raise exception 'Cliente inválido'; end if;
  if not exists (select 1 from membership_plans where id = p_plan) then raise exception 'Plan inválido'; end if;
  if p_months is null or p_months not between 1 and 12 then raise exception 'Los meses deben ser de 1 a 12'; end if;
  if p_amount is null or p_amount < 0 then raise exception 'Monto inválido'; end if;
  perform pg_advisory_xact_lock(hashtext('fitgenix-manual:' || p_user::text));
  if p_request is not null then
    select * into v_req from manual_payment_requests where id = p_request and user_id = p_user for update;
    if not found then raise exception 'Aviso de pago no encontrado'; end if;
    if v_req.status <> 'pending' then raise exception 'Ese aviso de pago ya fue revisado'; end if;
    update manual_payment_requests set status = 'approved', reviewed_by = p_actor, reviewed_at = now() where id = p_request;
  end if;
  v_start := greatest(now(), coalesce(public.manual_access_end(p_user, p_plan), now()));
  insert into manual_memberships (user_id, plan_id, method, reference, amount_cents, months, starts_at, ends_at, request_id, created_by)
  values (p_user, p_plan, p_method, left(coalesce(p_reference, ''), 200), p_amount, p_months, v_start,
          v_start + make_interval(months => p_months), p_request, p_actor)
  returning * into r;
  return r;
end $$;

-- ================= ACCESO (reemplaza la versión anterior) =================
-- Igual que antes para Stripe, y además: una membresía manual vigente da acceso. Si hay ambas, gana el plan más alto.
create or replace function public.membership_for(p_user uuid)
returns table (plan_id text, plan_rank int, features text[], status text, has_access boolean, reason text,
               subscription_id text, current_period_end timestamptz, grace_until timestamptz, cancel_at_period_end boolean)
language plpgsql stable security definer set search_path = public as $$
declare p public.profiles; s public.subscriptions; mp public.membership_plans;
        mm public.manual_memberships; mmp public.membership_plans; last_mm public.manual_memberships; v_end timestamptz;
begin
  if auth.uid() is not null and auth.uid() <> p_user and not public.is_admin() then
    raise exception 'No autorizado';
  end if;
  select * into p from profiles where id = p_user;
  if not found then return; end if;
  select sub.* into s from subscriptions sub
    left join membership_plans pl on pl.id = sub.plan_id
    where sub.user_id = p_user
    order by public.subscription_grants_access(sub) desc, coalesce(pl.rank, 0) desc, sub.stripe_created_at desc nulls last
    limit 1;
  if s.id is not null then select * into mp from membership_plans where id = s.plan_id; end if;
  -- Membresía manual vigente de mayor rango.
  select m.* into mm from manual_memberships m join membership_plans pl on pl.id = m.plan_id
    where m.user_id = p_user and m.revoked_at is null and m.starts_at <= now() and m.ends_at > now()
    order by pl.rank desc, m.ends_at desc limit 1;
  if mm.id is not null then
    select * into mmp from membership_plans where id = mm.plan_id;
    v_end := public.manual_access_end(p_user, mm.plan_id);
  end if;

  if p.role = 'admin' then
    return query select s.plan_id, mp.rank, coalesce((select array_agg(distinct f) from membership_plans, unnest(membership_plans.features) f), '{}'),
      s.status, true, 'admin'::text, s.id, s.current_period_end, s.grace_until, coalesce(s.cancel_at_period_end, false);
  elsif p.access_suspended then
    return query select coalesce(s.plan_id, mm.plan_id), coalesce(mp.rank, mmp.rank), '{}'::text[], s.status, false, 'suspended'::text,
      s.id, coalesce(s.current_period_end, v_end), s.grace_until, coalesce(s.cancel_at_period_end, false);
  elsif mm.id is not null and (s.id is null or not public.subscription_grants_access(s) or mmp.rank > coalesce(mp.rank, 0)) then
    return query select mm.plan_id, mmp.rank, coalesce(mmp.features, '{}'), 'manual'::text, true, 'manual'::text,
      null::text, v_end, null::timestamptz, false;
  elsif s.id is null then
    select m.* into last_mm from manual_memberships m where m.user_id = p_user and m.revoked_at is null order by m.ends_at desc limit 1;
    if last_mm.id is not null then
      return query select last_mm.plan_id, null::int, '{}'::text[], 'expired'::text, false, 'manual_expired'::text,
        null::text, last_mm.ends_at, null::timestamptz, false;
    else
      return query select null::text, null::int, '{}'::text[], null::text, false, 'no_subscription'::text, null::text, null::timestamptz, null::timestamptz, false;
    end if;
  elsif public.subscription_grants_access(s) then
    return query select s.plan_id, mp.rank, coalesce(mp.features, '{}'), s.status, true,
      case when s.status = 'past_due' then 'grace_period' else s.status end, s.id, s.current_period_end, s.grace_until, s.cancel_at_period_end;
  else
    return query select s.plan_id, mp.rank, '{}'::text[], s.status, false, s.status, s.id, s.current_period_end, s.grace_until, s.cancel_at_period_end;
  end if;
end $$;

-- ================= MÉTRICAS DE PAGOS MANUALES (solo admin) =================
create or replace function public.admin_manual_metrics(p_from timestamptz, p_to timestamptz)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.is_admin() then raise exception 'Solo administradores'; end if;
  with ends as (
    select user_id, max(ends_at) as e from manual_memberships where revoked_at is null and starts_at <= now() group by user_id
  )
  select jsonb_build_object(
    'active_members', (select count(*) from ends where e > now()),
    'expiring_7d', (select count(*) from ends where e > now() and e <= now() + interval '7 days'),
    'expired_30d', (select count(*) from ends where e <= now() and e > now() - interval '30 days'),
    'revenue_cents', coalesce((select sum(amount_cents) from manual_memberships where revoked_at is null and created_at >= p_from and created_at < p_to), 0),
    'payments', (select count(*) from manual_memberships where revoked_at is null and amount_cents > 0 and created_at >= p_from and created_at < p_to),
    'pending_requests', (select count(*) from manual_payment_requests where status = 'pending')
  ) into r;
  return r;
end $$;

-- ================= ROW LEVEL SECURITY =================
alter table public.manual_payment_requests enable row level security;
alter table public.manual_memberships enable row level security;
create policy manual_req_read on public.manual_payment_requests for select using (user_id = (select auth.uid()) or public.is_admin());
create policy manual_mem_read on public.manual_memberships for select using (user_id = (select auth.uid()) or public.is_admin());
-- Solo el servidor escribe: el cliente avisa a través de una acción del servidor que valida plan, monto y duplicados.
revoke insert, update, delete on public.manual_payment_requests, public.manual_memberships from anon, authenticated;
revoke all on public.manual_payment_requests, public.manual_memberships from anon;

revoke execute on function public.grant_manual_membership(uuid, uuid, text, int, text, text, int, uuid) from public, anon, authenticated;
grant execute on function public.grant_manual_membership(uuid, uuid, text, int, text, text, int, uuid) to service_role;
revoke execute on function public.manual_access_end(uuid, text) from public, anon;
grant execute on function public.manual_access_end(uuid, text) to authenticated, service_role;
revoke execute on function public.admin_manual_metrics(timestamptz, timestamptz) from public, anon;
grant execute on function public.admin_manual_metrics(timestamptz, timestamptz) to authenticated;
