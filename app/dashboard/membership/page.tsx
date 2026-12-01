import Link from 'next/link';
import { MembershipBanner } from '@/components/member/MembershipBanner';
import { PortalButtons } from '@/components/member/PortalButtons';
import { getMembership, requireUser } from '@/lib/auth';
import { cardLabel, date, money, statusLabel } from '@/lib/billing/format';
import type { Invoice, Payment, Plan, Subscription } from '@/lib/types';

export const metadata = { title: 'MY MEMBERSHIP' };
export const dynamic = 'force-dynamic';

export default async function MembershipPage({ searchParams }: { searchParams: Promise<{ checkout?: string; notice?: string }> }) {
  const { checkout, notice } = await searchParams;
  const { supabase, user } = await requireUser('/dashboard/membership');
  const m = await getMembership(user.id);
  const [{ data: subs }, { data: payments }, { data: invoices }, { data: customer }] = await Promise.all([
    supabase.from('subscriptions').select('*').eq('user_id', user.id).order('stripe_created_at', { ascending: false }),
    supabase.from('payments').select('*').eq('user_id', user.id).order('stripe_created_at', { ascending: false }).limit(24),
    supabase.from('invoices').select('*').eq('user_id', user.id).order('stripe_created_at', { ascending: false }).limit(24),
    supabase.from('billing_customers').select('user_id').eq('user_id', user.id).maybeSingle(),
  ]);
  const all = (subs ?? []) as Subscription[];
  const current = all.find((s) => s.id === m.subscription_id) ?? all[0] ?? null;
  const { data: planRow } = current?.plan_id ? await supabase.from('membership_plans').select('*').eq('id', current.plan_id).maybeSingle() : { data: null };
  const plan = planRow as Plan | null;
  const st = statusLabel(current?.status);
  const card = cardLabel(current?.pm_brand, current?.pm_last4);
  const open = !!current && !['canceled', 'incomplete_expired'].includes(current.status);
  const invByPayment = new Map(((invoices ?? []) as (Invoice & { id: string })[]).map((i) => [i.id, i]));

  return (
    <div className="stack">
      <div className="pagehead"><div><p className="eyebrow">Tu suscripción</p><h1>MY MEMBERSHIP</h1></div></div>

      {checkout === 'success' && !m.has_access && (
        <p className="alert info" role="status">¡Gracias! Estamos confirmando tu pago con Stripe. Tu acceso se activa automáticamente en cuanto llegue la confirmación (normalmente en segundos). <Link href="/dashboard/membership" style={{ textDecoration: 'underline' }}>Actualizar</Link></p>
      )}
      {checkout === 'success' && m.has_access && <p className="alert ok" role="status">Pago confirmado. Tu membresía está activa.</p>}
      {notice === 'already' && <p className="alert info">Ya tienes una suscripción. Usa CHANGE PLAN para cambiar de membresía.</p>}
      {notice === 'portal_error' && <p className="alert bad">No pudimos abrir el portal de pagos. Inténtalo de nuevo en unos minutos.</p>}
      <MembershipBanner reason={m.reason} graceUntil={m.grace_until} periodEnd={m.current_period_end} cancelAtEnd={m.cancel_at_period_end} />

      {!current ? (
        <div className="card gold stack">
          <h2>Aún no tienes una membresía</h2>
          <p className="muted">Elige STARTER, PRO o ELITE para comenzar.</p>
          <Link href="/#pricing" className="btn primary" style={{ alignSelf: 'flex-start' }}>VER PLANES</Link>
        </div>
      ) : (
        <div className="card gold stack">
          <div className="card-head" style={{ marginBottom: 0 }}>
            <h2 className="display" style={{ fontSize: 28 }}>{plan?.name ?? 'Membresía'}</h2>
            <span className={`chip ${st.tone}`}>{st.label}{current.cancel_at_period_end && open ? ' · no se renovará' : ''}</span>
          </div>
          <dl className="kv">
            <dt>Membresía actual</dt><dd>{plan?.name ?? '—'}</dd>
            <dt>Precio</dt><dd>{money(current.amount_cents, current.currency)} USD / mes{plan && current.amount_cents !== plan.amount_cents ? ' (tu precio contratado)' : ''}</dd>
            <dt>Estado</dt><dd>{st.label}</dd>
            <dt>Fecha de inicio</dt><dd>{date(current.started_at)}</dd>
            <dt>{current.cancel_at_period_end || current.status === 'canceled' ? 'Acceso hasta' : 'Próxima renovación'}</dt>
            <dd>{current.status === 'canceled' ? date(current.ended_at) : date(current.cancel_at ?? current.current_period_end)}</dd>
            {current.trial_end && current.status === 'trialing' && (<><dt>Fin de la prueba</dt><dd>{date(current.trial_end)}</dd></>)}
            <dt>Método de pago</dt><dd>{card ? `${card}${current.pm_exp_month ? ` · vence ${String(current.pm_exp_month).padStart(2, '0')}/${String(current.pm_exp_year).slice(-2)}` : ''}` : 'No disponible'}</dd>
          </dl>
          <PortalButtons hasCustomer={!!customer} canModify={open && current.status !== 'incomplete'} canCancel={open && !current.cancel_at_period_end} />
          <p className="tiny dim">Los cambios se hacen en el portal seguro de Stripe. Si cancelas, conservas el acceso hasta el final del periodo pagado y tus datos, fotos e historial se guardan.</p>
          {!open && <Link href="/#pricing" className="btn primary" style={{ alignSelf: 'flex-start' }}>VOLVER A SUSCRIBIRME</Link>}
        </div>
      )}

      <div className="card">
        <div className="card-head"><h2>Historial de pagos</h2></div>
        {(payments ?? []).length === 0 ? <div className="empty">Aún no hay pagos.</div> : (
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>Fecha</th><th>Monto</th><th>Estado</th><th>Tarjeta</th><th>Factura</th></tr></thead>
              <tbody>
                {((payments ?? []) as (Payment & { invoice_id: string | null })[]).map((p) => {
                  const inv = p.invoice_id ? invByPayment.get(p.invoice_id) : undefined;
                  return (
                    <tr key={p.id}>
                      <td>{date(p.stripe_created_at)}</td>
                      <td className="num">{money(p.amount, p.currency)}{p.amount_refunded > 0 && <span className="tiny muted"> · reembolsado {money(p.amount_refunded, p.currency)}</span>}</td>
                      <td><span className={`chip ${p.status === 'succeeded' ? 'ok' : p.status === 'failed' ? 'bad' : 'warn'}`}>{p.status === 'succeeded' ? (p.amount_refunded >= p.amount ? 'Reembolsado' : 'Pagado') : p.status === 'failed' ? 'Rechazado' : 'Pendiente'}</span></td>
                      <td>{cardLabel(p.pm_brand, p.pm_last4) ?? '—'}</td>
                      <td>{inv?.hosted_invoice_url ? <a href={inv.hosted_invoice_url} target="_blank" rel="noreferrer" className="gold-text">Ver</a> : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
