import Link from 'next/link';
import { MembershipBanner } from '@/components/member/MembershipBanner';
import { PortalButtons } from '@/components/member/PortalButtons';
import { getMembership, requireUser } from '@/lib/auth';
import { cardLabel, date, money, statusLabel } from '@/lib/billing/format';
import { paymentsMode } from '@/lib/billing/mode';
import { cancelManualRequest } from '@/app/billing/manual-actions';
import { METHOD_LABEL, type Invoice, type ManualMembership, type ManualRequest, type Payment, type Plan, type Subscription } from '@/lib/types';

export const metadata = { title: 'MY MEMBERSHIP' };
export const dynamic = 'force-dynamic';

export default async function MembershipPage({ searchParams }: { searchParams: Promise<{ checkout?: string; notice?: string }> }) {
  const { checkout, notice } = await searchParams;
  const { supabase, user } = await requireUser('/dashboard/membership');
  const m = await getMembership(user.id);
  const [{ data: subs }, { data: payments }, { data: invoices }, { data: customer }, { data: manualRows }, { data: pendingRow }, { data: planRows }] = await Promise.all([
    supabase.from('subscriptions').select('*').eq('user_id', user.id).order('stripe_created_at', { ascending: false }),
    supabase.from('payments').select('*').eq('user_id', user.id).order('stripe_created_at', { ascending: false }).limit(24),
    supabase.from('invoices').select('*').eq('user_id', user.id).order('stripe_created_at', { ascending: false }).limit(24),
    supabase.from('billing_customers').select('user_id').eq('user_id', user.id).maybeSingle(),
    supabase.from('manual_memberships').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(36),
    supabase.from('manual_payment_requests').select('*').eq('user_id', user.id).eq('status', 'pending').maybeSingle(),
    supabase.from('membership_plans').select('*'),
  ]);
  const manuals = (manualRows ?? []) as ManualMembership[];
  const pending = pendingRow as ManualRequest | null;
  const plans = new Map(((planRows ?? []) as Plan[]).map((x) => [x.id, x]));
  const manualMode = paymentsMode() === 'manual';
  const manualPlan = m.plan_id ? plans.get(m.plan_id) ?? null : null;
  const showManual = m.reason === 'manual' || m.reason === 'manual_expired' || (manualMode && !m.subscription_id);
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
      {notice === 'request_sent' && <p className="alert ok" role="status">¡Gracias! Recibimos tu aviso de pago. Lo verificamos y activamos tu membresía en cuanto lo confirmemos; te llegará un aviso.</p>}
      {pending && (
        <div className="alert info stack-sm">
          <span>Estamos verificando tu pago de {money(pending.amount_cents)} para {plans.get(pending.plan_id)?.name ?? pending.plan_id} (avisado el {date(pending.created_at)}). Tu acceso se activa en cuanto lo confirmemos.</span>
          <form action={cancelManualRequest}><button className="btn sm ghost" type="submit">Cancelar este aviso</button></form>
        </div>
      )}
      {notice === 'portal_error' && <p className="alert bad">No pudimos abrir el portal de pagos. Inténtalo de nuevo en unos minutos.</p>}
      <MembershipBanner reason={m.reason} graceUntil={m.grace_until} periodEnd={m.current_period_end} cancelAtEnd={m.cancel_at_period_end} planId={m.plan_id} />

      {showManual && (
        m.reason === 'manual' || m.reason === 'manual_expired' ? (
          <div className="card gold stack">
            <div className="card-head" style={{ marginBottom: 0 }}>
              <h2 className="display" style={{ fontSize: 28 }}>{manualPlan?.name ?? 'Membresía'}</h2>
              <span className={`chip ${m.has_access ? 'ok' : 'bad'}`}>{m.has_access ? 'Activa' : 'Vencida'}</span>
            </div>
            <dl className="kv">
              <dt>Membresía actual</dt><dd>{manualPlan?.name ?? '—'}</dd>
              <dt>Precio</dt><dd>{manualPlan ? `${money(manualPlan.amount_cents)} USD / mes` : '—'}</dd>
              <dt>Estado</dt><dd>{m.has_access ? 'Activa (pago manual)' : 'Vencida'}</dd>
              <dt>{m.has_access ? 'Acceso hasta' : 'Venció el'}</dt><dd>{date(m.current_period_end)}</dd>
              <dt>Forma de pago</dt><dd>{manuals[0] ? METHOD_LABEL[manuals[0].method] : 'Zelle'} · sin cobro automático</dd>
            </dl>
            {manualMode && (
              <div className="row">
                {m.plan_id && !pending && <Link href={`/subscribe/${m.plan_id}`} className="btn primary">{m.has_access ? 'PAGAR OTRO MES' : 'RENOVAR MEMBRESÍA'}</Link>}
                <Link href="/#pricing" className="btn ghost">CHANGE PLAN</Link>
              </div>
            )}
            <p className="tiny dim">No hay cobros automáticos. Para seguir sin interrupciones, envía tu siguiente pago antes de la fecha de vencimiento. Si tu membresía vence, tus datos, fotos e historial se conservan.</p>
          </div>
        ) : !current && (
          <div className="card gold stack">
            <h2>Aún no tienes una membresía</h2>
            <p className="muted">Elige STARTER, PRO o ELITE para comenzar.</p>
            <Link href="/#pricing" className="btn primary" style={{ alignSelf: 'flex-start' }}>VER PLANES</Link>
          </div>
        )
      )}

      {manuals.length > 0 && (
        <div className="card">
          <div className="card-head"><h2>Pagos registrados</h2></div>
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>Registrado</th><th>Plan</th><th>Monto</th><th>Forma de pago</th><th>Periodo</th></tr></thead>
              <tbody>{manuals.map((x) => (
                <tr key={x.id} style={x.revoked_at ? { opacity: 0.5 } : undefined}>
                  <td>{date(x.created_at)}</td>
                  <td>{plans.get(x.plan_id)?.name ?? x.plan_id}</td>
                  <td className="num">{money(x.amount_cents)}</td>
                  <td>{METHOD_LABEL[x.method]}</td>
                  <td>{date(x.starts_at)} – {date(x.ends_at)}{x.revoked_at && <span className="chip bad" style={{ marginLeft: 6 }}>Anulado</span>}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </div>
      )}

      {showManual ? null : !current ? (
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

      {(!manualMode || (payments ?? []).length > 0) && <div className="card">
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
      </div>}
    </div>
  );
}
