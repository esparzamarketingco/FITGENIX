import Link from 'next/link';
import { AddClientForm } from '@/components/admin/AddClientForm';
import { requireAdmin } from '@/lib/auth';
import { date, money, statusLabel } from '@/lib/billing/format';
import { revenue } from '@/lib/billing/logic';
import { paymentsMode } from '@/lib/billing/mode';
import { fullName, type ManualMembership, type Profile, type Subscription } from '@/lib/types';

export const metadata = { title: 'SUBSCRIPTION MANAGEMENT' };
export const dynamic = 'force-dynamic';

type Metrics = {
  mrr_cents: number; active_subscriptions: number; trialing: number; scheduled_cancellations: number; canceled_in_period: number;
  new_customers: number; gross_cents: number; refunded_cents: number; fee_cents: number; successful_payments: number;
  failed_payments: number; customers_past_due: number;
};

const PAGE = 50;

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string }> }) {
  const { supabase } = await requireAdmin();
  const { q = '', status = 'all', page = '1' } = await searchParams;
  const pageN = Math.max(1, Number.parseInt(page, 10) || 1);

  // Mes en curso según la hora del este de EE. UU.
  const now = new Date();
  const ny = new Date(now.toLocaleString('en-US', { timeZone: 'America/New_York' }));
  const offset = now.getTime() - ny.getTime();
  const from = new Date(new Date(ny.getFullYear(), ny.getMonth(), 1).getTime() + offset);
  const to = new Date(new Date(ny.getFullYear(), ny.getMonth() + 1, 1).getTime() + offset);
  const { data: mData, error: mErr } = await supabase.rpc('admin_billing_metrics', { p_from: from.toISOString(), p_to: to.toISOString() });
  const m = (mData ?? {}) as Metrics;
  const { data: mmData } = await supabase.rpc('admin_manual_metrics', { p_from: from.toISOString(), p_to: to.toISOString() });
  const mm = (mmData ?? {}) as { active_members?: number; expiring_7d?: number; expired_30d?: number; revenue_cents?: number; payments?: number; pending_requests?: number };
  const manualMode = paymentsMode() === 'manual';
  const rev = revenue({ gross_cents: m.gross_cents ?? 0, refunded_cents: m.refunded_cents ?? 0, fee_cents: m.fee_cents ?? 0 });

  // Búsqueda paginada en el servidor (escala a miles de clientes).
  const nowIso = now.toISOString();
  const manualFilter = status === 'manual';
  const statuses = manualFilter ? null : status === 'pending' ? ['past_due', 'unpaid'] : status === 'all' ? null : [status];
  let profilesQ = supabase.from('profiles')
    .select(manualFilter ? '*, manual_memberships!inner(ends_at)' : statuses ? '*, subscriptions!inner(status)' : '*', { count: 'exact' })
    .eq('role', 'member').order('created_at', { ascending: false });
  if (statuses) profilesQ = profilesQ.in('subscriptions.status', statuses);
  if (manualFilter) profilesQ = profilesQ.gt('manual_memberships.ends_at', nowIso).lte('manual_memberships.starts_at', nowIso).is('manual_memberships.revoked_at', null);
  const needle = q.trim().replace(/[%,()*]/g, ' ').slice(0, 80);
  if (needle) profilesQ = profilesQ.or(`email.ilike.%${needle}%,first_name.ilike.%${needle}%,last_name.ilike.%${needle}%`);
  const { data: people, count } = await profilesQ.range((pageN - 1) * PAGE, pageN * PAGE - 1);
  const list = (people ?? []) as unknown as Profile[];
  const { data: subs } = list.length ? await supabase.from('subscriptions').select('*').in('user_id', list.map((p) => p.id)).order('stripe_created_at', { ascending: false }) : { data: [] };
  const subBy = new Map<string, Subscription>();
  for (const s of (subs ?? []) as Subscription[]) if (!subBy.has(s.user_id)) subBy.set(s.user_id, s);
  const { data: manualRows } = list.length ? await supabase.from('manual_memberships').select('*').in('user_id', list.map((p) => p.id)).is('revoked_at', null).order('ends_at', { ascending: false }) : { data: [] };
  const manualBy = new Map<string, ManualMembership>();
  for (const r of (manualRows ?? []) as ManualMembership[]) if (!manualBy.has(r.user_id)) manualBy.set(r.user_id, r);
  const { data: plans } = await supabase.from('membership_plans').select('id, name, amount_cents');
  const planName = new Map((plans ?? []).map((p) => [p.id, p.name]));
  const planPrice = new Map((plans ?? []).map((p) => [p.id, p.amount_cents as number]));

  const manualStats: [string, string, string?][] = [
    ['Pagos manuales del mes', money(mm.revenue_cents ?? 0), `${mm.payments ?? 0} ${mm.payments === 1 ? 'pago registrado' : 'pagos registrados'}`],
    ['Membresías activas (Zelle)', String(mm.active_members ?? 0)],
    ['Vencen en 7 días', String(mm.expiring_7d ?? 0), mm.expired_30d ? `${mm.expired_30d} vencidas en 30 días` : undefined],
    ['Avisos por confirmar', String(mm.pending_requests ?? 0)],
  ];
  const stripeStats: [string, string, string?][] = [
    ['MRR', money(m.mrr_cents)],
    ['Ingresos netos del mes', money(rev.net), `Bruto ${money(rev.gross)} · Reembolsos ${money(rev.refunded)} · Comisiones ${money(rev.fees)}`],
    ['Suscripciones activas', String(m.active_subscriptions ?? 0), m.trialing ? `${m.trialing} en prueba` : undefined],
    ['Canceladas este mes', String(m.canceled_in_period ?? 0), m.scheduled_cancellations ? `${m.scheduled_cancellations} programadas al final del ciclo` : undefined],
    ['Nuevos clientes', String(m.new_customers ?? 0)],
    ['Pagos exitosos', String(m.successful_payments ?? 0)],
    ['Pagos fallidos', String(m.failed_payments ?? 0)],
    ['Con pagos pendientes', String(m.customers_past_due ?? 0)],
  ];
  // En modo manual van primero las métricas de Zelle; las de Stripe solo si hay historial con tarjeta.
  const hasStripe = (m.active_subscriptions ?? 0) + (m.successful_payments ?? 0) + (m.failed_payments ?? 0) + (m.canceled_in_period ?? 0) > 0;
  const stats = manualMode ? [...manualStats, ...(hasStripe ? stripeStats : [])] : [...stripeStats, ...((mm.active_members ?? 0) > 0 ? manualStats : [])];
  const filters = [['all', 'Todos'], ['manual', 'Zelle activos'], ['active', 'Activos (tarjeta)'], ['trialing', 'En prueba'], ['pending', 'Pagos pendientes'], ['canceled', 'Cancelados']];
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const qs = (o: Record<string, string>) => `/admin?${new URLSearchParams({ q, status, ...o }).toString()}`;

  return (
    <div className="stack">
      <div className="pagehead"><div><p className="eyebrow">Mes en curso</p><h1>SUBSCRIPTION MANAGEMENT</h1></div></div>
      <div className="row"><AddClientForm /></div>
      {mErr && <p className="alert bad">No se pudieron calcular las métricas.</p>}
      <div className="grid g4">
        {stats.map(([l, v, sub]) => (
          <div key={l} className="card stat"><span className="v">{v}</span><span className="l">{l}</span>{sub && <span className="tiny dim">{sub}</span>}</div>
        ))}
      </div>
      <p className="tiny dim">{manualMode ? 'Pagos manuales: lo que registraste como recibido este mes (hora del este), sin incluir periodos anulados. ' : ''}{!manualMode || hasStripe ? 'Ingresos de Stripe: cargos reales del mes. Neto = bruto − reembolsos − comisiones de Stripe. El MRR suma las suscripciones activas y con pago atrasado.' : ''}</p>
      {(mm.pending_requests ?? 0) > 0 && <p className="alert info">Tienes {mm.pending_requests} {mm.pending_requests === 1 ? 'aviso de pago' : 'avisos de pago'} por confirmar. <Link href="/admin/payments" style={{ textDecoration: 'underline' }}>Revisar</Link></p>}

      <div className="card stack">
        <form className="row" role="search">
          <input className="input grow" style={{ flex: '1 1 240px' }} name="q" defaultValue={q} placeholder="Buscar por nombre o correo…" aria-label="Buscar cliente" />
          <input type="hidden" name="status" value={status} />
          <button className="btn">Buscar</button>
        </form>
        <div className="tabs" role="tablist">
          {filters.map(([k, l]) => <Link key={k} role="tab" aria-selected={status === k} className="tab" href={qs({ status: k, page: '1' })}>{l}</Link>)}
        </div>
        {list.length === 0 ? <div className="empty">{needle || status !== 'all' ? 'Ningún cliente coincide.' : 'Todavía no tienes clientes. Usa "+ Agregar cliente" o comparte tu página de registro.'}</div> : (
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>Cliente</th><th>Membresía</th><th>Estado</th><th>Renovación / vence</th><th className="r">Precio</th></tr></thead>
              <tbody>
                {list.map((p) => {
                  const s = subBy.get(p.id);
                  const mmRow = manualBy.get(p.id);
                  const useManual = !!mmRow && (!s || !['active', 'trialing', 'past_due'].includes(s.status));
                  if (useManual && mmRow) {
                    const live = mmRow.ends_at > nowIso;
                    return (
                      <tr key={p.id}>
                        <td><Link href={`/admin/clients/${p.id}`} style={{ fontWeight: 700 }}>{fullName(p)}</Link><div className="tiny muted">{p.email}</div></td>
                        <td>{planName.get(mmRow.plan_id) ?? mmRow.plan_id}</td>
                        <td><span className={`chip ${live ? 'ok' : 'bad'}`}>{live ? 'Activa · Zelle' : 'Vencida'}</span>{p.access_suspended && <span className="chip bad" style={{ marginLeft: 4 }}>Suspendido</span>}</td>
                        <td>{live ? `Vence ${date(mmRow.ends_at)}` : date(mmRow.ends_at)}</td>
                        <td className="r num">{money(planPrice.get(mmRow.plan_id) ?? null)}</td>
                      </tr>
                    );
                  }
                  const st = statusLabel(s?.status);
                  return (
                    <tr key={p.id}>
                      <td><Link href={`/admin/clients/${p.id}`} style={{ fontWeight: 700 }}>{fullName(p)}</Link><div className="tiny muted">{p.email}</div></td>
                      <td>{s?.plan_id ? planName.get(s.plan_id) ?? s.plan_id : '—'}</td>
                      <td><span className={`chip ${st.tone}`}>{st.label}</span>{p.access_suspended && <span className="chip bad" style={{ marginLeft: 4 }}>Suspendido</span>}</td>
                      <td>{s && s.status !== 'canceled' ? date(s.current_period_end) : '—'}{s?.cancel_at_period_end ? <div className="tiny muted">no se renovará</div> : null}</td>
                      <td className="r num">{s ? money(s.amount_cents) : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <div className="row between small">
            <span className="muted">Página {pageN} de {pages} · {count} clientes</span>
            <div className="row">
              {pageN > 1 && <Link className="btn sm" href={qs({ page: String(pageN - 1) })}>Anterior</Link>}
              {pageN < pages && <Link className="btn sm" href={qs({ page: String(pageN + 1) })}>Siguiente</Link>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
