-- FITGENIX · esquema base y suscripciones con Stripe.
-- Regla central: el acceso premium solo se concede a partir de datos que escribe el servidor
-- después de verificar un webhook firmado de Stripe. El navegador nunca escribe estado de facturación.
create extension if not exists pgcrypto;

-- ================= PERFILES Y ROLES =================
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('admin','member')),
  first_name text not null default '',
  last_name text not null default '',
  email text not null default '',
  access_suspended boolean not null default false,
  suspended_reason text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_email_idx on public.profiles (lower(email));

create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end $$;
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, first_name, last_name)
  values (new.id, coalesce(new.email,''),
          left(coalesce(new.raw_user_meta_data->>'first_name',''), 60),
          left(coalesce(new.raw_user_meta_data->>'last_name',''), 60));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Mantiene el correo del perfil igual al de Auth.
create or replace function public.sync_profile_email() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = coalesce(new.email,'') where id = new.id;
  end if;
  return new;
end $$;
create trigger on_auth_user_email after update of email on auth.users for each row execute function public.sync_profile_email();

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- ================= PLANES =================
create table public.membership_plans (
  id text primary key check (id ~ '^[a-z0-9_]{2,32}$'),
  name text not null check (length(name) between 2 and 60),
  tagline text not null default '' check (length(tagline) <= 200),
  benefits text[] not null default '{}',
  features text[] not null default '{}',          -- llaves de permisos: ver lib/billing/plans.ts
  amount_cents int not null check (amount_cents between 50 and 99999999),
  currency text not null default 'usd' check (currency = 'usd'),
  billing_interval text not null default 'month' check (billing_interval = 'month'),
  rank int not null unique check (rank between 1 and 100),
  recommended boolean not null default false,
  active boolean not null default true,
  stripe_product_id text unique,
  stripe_price_id text unique,
  synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger membership_plans_touch before update on public.membership_plans for each row execute function public.touch_updated_at();

-- Todos los precios de Stripe que ha tenido cada plan (los suscriptores existentes conservan su precio).
create table public.membership_prices (
  stripe_price_id text primary key,
  plan_id text not null references public.membership_plans(id) on delete restrict,
  amount_cents int not null,
  currency text not null default 'usd',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.membership_prices (plan_id);

insert into public.membership_plans (id, name, tagline, benefits, features, amount_cents, rank, recommended) values
  ('starter', 'FITGENIX STARTER', 'Todo lo esencial para empezar a entrenar con estructura.',
   array['Rutinas de entrenamiento personalizadas','Registro de peso y progreso','Biblioteca de ejercicios'],
   array['workouts','progress'], 1999, 1, false),
  ('pro', 'FITGENIX PRO', 'Entrenamiento y nutrición trabajando juntos.',
   array['Todo lo de STARTER','Plan de nutrición personalizado','Fotos de progreso mensuales','Ajustes mensuales del plan'],
   array['workouts','progress','nutrition','progress_photos'], 3999, 2, true),
  ('elite', 'FITGENIX ELITE', 'Acompañamiento completo y prioridad.',
   array['Todo lo de PRO','Seguimiento semanal 1:1','Soporte prioritario','Revisión de técnica por video'],
   array['workouts','progress','nutrition','progress_photos','coaching','priority_support'], 6999, 3, false);

-- ================= CONFIGURACIÓN =================
create table public.billing_settings (
  id boolean primary key default true check (id),
  grace_period_days int not null default 7 check (grace_period_days between 0 and 30),
  trial_days int not null default 0 check (trial_days between 0 and 30),
  stripe_portal_configuration_id text,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null
);
insert into public.billing_settings (id) values (true);

-- ================= CLIENTES Y SUSCRIPCIONES =================
create table public.billing_customers (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  stripe_customer_id text not null unique,
  created_at timestamptz not null default now()
);

create table public.subscriptions (
  id text primary key,                               -- sub_...
  user_id uuid not null references public.profiles(id) on delete cascade,
  stripe_customer_id text not null,
  plan_id text references public.membership_plans(id) on delete set null,
  stripe_price_id text,
  amount_cents int,
  currency text not null default 'usd',
  status text not null check (status in ('incomplete','incomplete_expired','trialing','active','past_due','canceled','unpaid','paused')),
  cancel_at_period_end boolean not null default false,
  cancel_at timestamptz,
  canceled_at timestamptz,
  ended_at timestamptz,
  trial_start timestamptz,
  trial_end timestamptz,
  started_at timestamptz,
  current_period_start timestamptz,
  current_period_end timestamptz,
  payment_failed_at timestamptz,
  grace_until timestamptz,
  pm_brand text,
  pm_last4 text,
  pm_exp_month int,
  pm_exp_year int,
  latest_invoice_id text,
  stripe_created_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.subscriptions (user_id);
create index on public.subscriptions (status);
create index on public.subscriptions (plan_id);
create index on public.subscriptions (stripe_customer_id);
create trigger subscriptions_touch before update on public.subscriptions for each row execute function public.touch_updated_at();

-- Historial legible de cada suscripción (alta, cambios de plan y estado, cancelaciones, acciones del admin).
create table public.subscription_events (
  id bigint generated always as identity primary key,
  subscription_id text,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  from_plan text,
  to_plan text,
  from_status text,
  to_status text,
  details jsonb not null default '{}'::jsonb,
  stripe_event_id text,
  created_at timestamptz not null default now()
);
create index on public.subscription_events (user_id, created_at desc);
create index on public.subscription_events (subscription_id);
create index on public.subscription_events (kind, created_at);

create table public.invoices (
  id text primary key,                               -- in_...
  user_id uuid not null references public.profiles(id) on delete cascade,
  subscription_id text,
  number text,
  status text,
  billing_reason text,
  currency text not null default 'usd',
  subtotal int not null default 0,
  tax int not null default 0,
  total int not null default 0,
  amount_due int not null default 0,
  amount_paid int not null default 0,
  amount_remaining int not null default 0,
  hosted_invoice_url text,
  invoice_pdf text,
  period_start timestamptz,
  period_end timestamptz,
  paid_at timestamptz,
  stripe_created_at timestamptz not null,
  updated_at timestamptz not null default now()
);
create index on public.invoices (user_id, stripe_created_at desc);
create index on public.invoices (stripe_created_at);

-- Cobros reales (uno por cargo de Stripe) con comisión y reembolsos tomados de Stripe.
create table public.payments (
  id text primary key,                               -- ch_...
  user_id uuid not null references public.profiles(id) on delete cascade,
  invoice_id text,
  payment_intent_id text,
  status text not null check (status in ('succeeded','pending','failed')),
  currency text not null default 'usd',
  amount int not null,                               -- bruto cobrado, en centavos
  amount_refunded int not null default 0,
  fee int not null default 0,                        -- comisión de Stripe (balance transaction)
  failure_message text,
  pm_brand text,
  pm_last4 text,
  stripe_created_at timestamptz not null,
  updated_at timestamptz not null default now()
);
create index on public.payments (user_id, stripe_created_at desc);
create index on public.payments (stripe_created_at);

-- Idempotencia: cada evento de Stripe se registra una sola vez.
create table public.stripe_events (
  id text primary key,                               -- evt_...
  type text not null,
  livemode boolean not null,
  stripe_created_at timestamptz not null,
  status text not null default 'processing' check (status in ('processing','processed','failed','ignored')),
  attempts int not null default 1,
  error text,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);
create index on public.stripe_events (status, received_at);

-- Registro de operaciones administrativas.
create table public.admin_audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  target_user uuid references public.profiles(id) on delete set null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index on public.admin_audit_log (created_at desc);
create index on public.admin_audit_log (target_user);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null default '',
  dedupe_key text unique,                            -- evita duplicar avisos si Stripe reenvía un evento
  emailed_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, created_at desc);

-- ================= ACCESO =================
-- Una suscripción da acceso si está activa o en prueba y su periodo no ha vencido (con 1 día de margen
-- por si un webhook llega tarde), o si falló el pago y sigue dentro del periodo de gracia.
-- La cancelación programada al final del ciclo mantiene el estado 'active' hasta que Stripe la termina.
create or replace function public.subscription_grants_access(s public.subscriptions) returns boolean
language sql stable set search_path = public as $$
  select case
    when s.status in ('active','trialing') then s.current_period_end is null or s.current_period_end > now() - interval '1 day'
    when s.status = 'past_due' then s.grace_until is not null and s.grace_until > now()
    else false
  end;
$$;

create or replace function public.membership_for(p_user uuid)
returns table (plan_id text, plan_rank int, features text[], status text, has_access boolean, reason text,
               subscription_id text, current_period_end timestamptz, grace_until timestamptz, cancel_at_period_end boolean)
language plpgsql stable security definer set search_path = public as $$
declare p public.profiles; s public.subscriptions; mp public.membership_plans;
begin
  if auth.uid() is not null and auth.uid() <> p_user and not public.is_admin() then
    raise exception 'No autorizado';
  end if;
  select * into p from profiles where id = p_user;
  if not found then return; end if;
  -- La mejor suscripción: primero las que dan acceso, luego el plan más alto, luego la más reciente.
  select sub.* into s from subscriptions sub
    left join membership_plans pl on pl.id = sub.plan_id
    where sub.user_id = p_user
    order by public.subscription_grants_access(sub) desc, coalesce(pl.rank, 0) desc, sub.stripe_created_at desc nulls last
    limit 1;
  if s.id is not null then select * into mp from membership_plans where id = s.plan_id; end if;

  if p.role = 'admin' then
    return query select s.plan_id, mp.rank, coalesce((select array_agg(distinct f) from membership_plans, unnest(membership_plans.features) f), '{}'),
      s.status, true, 'admin'::text, s.id, s.current_period_end, s.grace_until, coalesce(s.cancel_at_period_end, false);
  elsif p.access_suspended then
    return query select s.plan_id, mp.rank, '{}'::text[], s.status, false, 'suspended'::text, s.id, s.current_period_end, s.grace_until, coalesce(s.cancel_at_period_end, false);
  elsif s.id is null then
    return query select null::text, null::int, '{}'::text[], null::text, false, 'no_subscription'::text, null::text, null::timestamptz, null::timestamptz, false;
  elsif public.subscription_grants_access(s) then
    return query select s.plan_id, mp.rank, coalesce(mp.features, '{}'), s.status, true,
      case when s.status = 'past_due' then 'grace_period' else s.status end, s.id, s.current_period_end, s.grace_until, s.cancel_at_period_end;
  else
    return query select s.plan_id, mp.rank, '{}'::text[], s.status, false, s.status, s.id, s.current_period_end, s.grace_until, s.cancel_at_period_end;
  end if;
end $$;

create or replace function public.has_feature(p_feature text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select m.has_access and p_feature = any(m.features) from public.membership_for(auth.uid()) m), false);
$$;

-- ================= MÉTRICAS (solo admin) =================
create or replace function public.admin_billing_metrics(p_from timestamptz, p_to timestamptz)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.is_admin() then raise exception 'Solo administradores'; end if;
  select jsonb_build_object(
    'mrr_cents', coalesce((select sum(amount_cents) from subscriptions where status in ('active','past_due')), 0),
    'active_subscriptions', (select count(*) from subscriptions where status in ('active','trialing')),
    'trialing', (select count(*) from subscriptions where status = 'trialing'),
    'scheduled_cancellations', (select count(*) from subscriptions where status in ('active','trialing') and cancel_at_period_end),
    'canceled_in_period', (select count(*) from subscriptions where status = 'canceled' and coalesce(ended_at, canceled_at) >= p_from and coalesce(ended_at, canceled_at) < p_to),
    'new_customers', (select count(distinct user_id) from subscriptions where started_at >= p_from and started_at < p_to
                        and status not in ('incomplete','incomplete_expired')
                        and not exists (select 1 from subscriptions o where o.user_id = subscriptions.user_id and o.started_at < p_from
                                        and o.status not in ('incomplete','incomplete_expired'))),
    'gross_cents', coalesce((select sum(amount) from payments where status = 'succeeded' and stripe_created_at >= p_from and stripe_created_at < p_to), 0),
    'refunded_cents', coalesce((select sum(amount_refunded) from payments where status = 'succeeded' and stripe_created_at >= p_from and stripe_created_at < p_to), 0),
    'fee_cents', coalesce((select sum(fee) from payments where status = 'succeeded' and stripe_created_at >= p_from and stripe_created_at < p_to), 0),
    'successful_payments', (select count(*) from payments where status = 'succeeded' and stripe_created_at >= p_from and stripe_created_at < p_to),
    'failed_payments', (select count(*) from payments where status = 'failed' and stripe_created_at >= p_from and stripe_created_at < p_to),
    'customers_past_due', (select count(distinct user_id) from subscriptions where status in ('past_due','unpaid'))
  ) into r;
  return r;
end $$;

-- ================= ROW LEVEL SECURITY =================
alter table public.profiles enable row level security;
alter table public.membership_plans enable row level security;
alter table public.membership_prices enable row level security;
alter table public.billing_settings enable row level security;
alter table public.billing_customers enable row level security;
alter table public.subscriptions enable row level security;
alter table public.subscription_events enable row level security;
alter table public.invoices enable row level security;
alter table public.payments enable row level security;
alter table public.stripe_events enable row level security;
alter table public.admin_audit_log enable row level security;
alter table public.notifications enable row level security;

-- Lectura: cada quien lo suyo; el admin todo. Escritura de facturación: solo el servidor (service role),
-- así que no hay políticas de insert/update/delete para usuarios en esas tablas.
create policy profiles_read on public.profiles for select using (id = (select auth.uid()) or public.is_admin());
create policy plans_read on public.membership_plans for select using (active or public.is_admin());
create policy prices_read on public.membership_prices for select using (public.is_admin());
create policy settings_read on public.billing_settings for select to authenticated using (true);
create policy customers_read on public.billing_customers for select using (user_id = (select auth.uid()) or public.is_admin());
create policy subs_read on public.subscriptions for select using (user_id = (select auth.uid()) or public.is_admin());
create policy sub_events_read on public.subscription_events for select using (user_id = (select auth.uid()) or public.is_admin());
create policy invoices_read on public.invoices for select using (user_id = (select auth.uid()) or public.is_admin());
create policy payments_read on public.payments for select using (user_id = (select auth.uid()) or public.is_admin());
create policy stripe_events_read on public.stripe_events for select using (public.is_admin());
create policy audit_read on public.admin_audit_log for select using (public.is_admin());
create policy notif_read on public.notifications for select using (user_id = (select auth.uid()));
create policy notif_mark_read on public.notifications for update using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Defensa en profundidad: aunque una política cambie por error, los usuarios no pueden escribir estas tablas.
revoke insert, update, delete on public.profiles, public.membership_plans, public.membership_prices, public.billing_settings,
  public.billing_customers, public.subscriptions, public.subscription_events, public.invoices, public.payments,
  public.stripe_events, public.admin_audit_log from anon, authenticated;
revoke insert, update, delete on public.notifications from anon, authenticated;
grant update (read_at) on public.notifications to authenticated;
revoke all on public.stripe_events, public.admin_audit_log, public.membership_prices from anon;

-- Permite al usuario corregir su nombre (único dato de perfil que puede tocar).
create or replace function public.update_my_name(p_first text, p_last text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'No autenticado'; end if;
  update profiles set first_name = left(trim(coalesce(p_first,'')), 60), last_name = left(trim(coalesce(p_last,'')), 60) where id = auth.uid();
end $$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.sync_profile_email() from public, anon, authenticated;
revoke execute on function public.membership_for(uuid) from public, anon;
grant execute on function public.membership_for(uuid) to authenticated, service_role;
revoke execute on function public.has_feature(text) from public, anon;
grant execute on function public.has_feature(text) to authenticated;
revoke execute on function public.admin_billing_metrics(timestamptz, timestamptz) from public, anon;
grant execute on function public.admin_billing_metrics(timestamptz, timestamptz) to authenticated;
revoke execute on function public.update_my_name(text, text) from public, anon;
grant execute on function public.update_my_name(text, text) to authenticated;
-- is_admin() sigue disponible para anon: las políticas públicas la usan y para anon devuelve false.
