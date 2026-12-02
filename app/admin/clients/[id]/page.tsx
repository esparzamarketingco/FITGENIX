import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm } from '@/components/admin/ActionForm';
import { GrantForm } from '@/components/admin/ManualForms';
import { changeMemberPlan, grantManualMembership, revokeManualMembership, setMemberCancellation, setSuspended } from '@/app/admin/actions';
import { requireAdmin } from '@/lib/auth';
import { cardLabel, date, money, statusLabel } from '@/lib/billing/format';
import { fullName, METHOD_LABEL, type ManualMembership, type ManualRequest, type Invoice, type Membership, type Payment, type Plan, type Profile, type Subscription } from '@/lib/types';

export const metadata = { title: 'Cliente' };
export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function AdminClient({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase } = await requireAdmin();
  const { data: prof } = await supabase.from('profiles').select('*').eq('id', id).eq('role', 'member').maybeSingle();
  if (!prof) notFound();
  const p = prof as Profile;
  const [{ data: subs }, { data: pays }, { data: invs }, { data: events }, { data: plans }, { data: mem }, { data: audit }, { data: manualRows }, { data: reqRows }] = await Promise.all([
    supabase.from('subscriptions').select('*').eq('user_id', id).order('stripe_created_at', { ascending: false }),
    supabase.from('payments').select('*').eq('user_id', id).order('stripe_created_at', { ascending: false }).limit(50),
    supabase.from('invoices').select('*').eq('user_id', id).order('stripe_created_at', { ascending: false }).limit(50),
    supabase.from('subscription_events').select('*').eq('user_id', id).order('created_at', { ascending: false }).limit(100),
    supabase.from('membership_plans').select('*').order('rank'),
    supabase.rpc('membership_for', { p_user: id }).maybeSingle(),
    supabase.from('admin_audit_log').select('*').eq('target_user', id).order('created_at', { ascending: false }).limit(50),
    supabase.from('manual_memberships').select('*').eq('user_id', id).order('created_at', { ascending: false }).limit(50),
    supabase.from('manual_payment_requests').select('*').eq('user_id', id).order('created_at', { ascending: false }).limit(20),
  ]);
  const manuals = (manualRows ?? []) as ManualMembership[];
  const requests = (reqRows ?? []) as ManualRequest[];
  const pendingReq = requests.find((r) => r.status === 'pending');
  const membership = mem as Membership | null;
  const all = (subs ?? []) as Subscription[];
  const current = all.find((s) => s.id === membership?.subscription_id) ?? all[0];
  const planList = (plans ?? []) as Plan[];
  const planName = new Map(planList.map((x) => [x.id, x.name]));
  const open = current && ['active', 'trialing', 'past_due', 'unpaid', 'paused'].includes(current.status);

  return (
    <div className="stack">
      <div className="pagehead">
        <div><Link href="/admin" className="small muted">← Clientes</Link><h1>{fullName(p)}</h1><p className="muted small">{p.email} · cliente desde {date(p.created_at)}</p></div>
        <div className="row">
          <span className={`chip ${membership?.has_access ? 'ok' : 'bad'}`}>{membership?.has_access ? 'Con acceso premium' : 'Sin acceso premium'}</span>
          {p.access_suspended && <span className="chip bad">Suspendido: {p.suspended_reason}</span>}
        </div>
      </div>

      <div className="grid g2">
        <div className="card stack">
          <h2>Pagos manuales (Zelle)</h2>
          {membership?.reason === 'manual' && <p className="small">Acceso activo con {planName.get(membership.plan_id ?? '') ?? membership.plan_id} hasta el <strong>{date(membership.current_period_end)}</strong>.</p>}
          {membership?.reason === 'manual_expired' && <p className="small">Venció el <strong>{date(membership.current_period_end)}</strong>.</p>}
          {pendingReq && <p className="alert info small">Tiene un aviso de pago pendiente ({money(pendingReq.amount_cents)}, ref. {pendingReq.reference || '—'}). <Link href="/admin/payments" style={{ textDecoration: 'underline' }}>Confirmarlo en Pagos manuales</Link></p>}
          {manuals.length === 0 ? <div className="empty">Sin pagos manuales.</div> : (
            <div className="stack-sm">{manuals.map((x) => (
              <div key={x.id} className="stack-sm" style={x.revoked_at ? { opacity: 0.55 } : undefined}>
                <div className="row between small">
                  <span><strong>{planName.get(x.plan_id) ?? x.plan_id}</strong> · {x.months} {x.months === 1 ? 'mes' : 'meses'} · {money(x.amount_cents)} · {METHOD_LABEL[x.method]}</span>
                  <span className="muted">{date(x.starts_at)} – {date(x.ends_at)}</span>
                </div>
                {x.reference && <span className="tiny muted">Ref: {x.reference}</span>}
                {x.revoked_at
                  ? <span className="tiny"><span className="chip bad">Anulado</span> {x.revoke_reason}</span>
                  : <details><summary className="tiny muted" style={{ cursor: 'pointer' }}>Anular este periodo</summary>
                      <ActionForm action={revokeManualMembership.bind(null, x.id, id)} label="Anular periodo" danger confirmText="El cliente pierde los días de este periodo. Úsalo solo si se registró por error o el pago se revirtió. ¿Continuar?" />
                    </details>}
              </div>
            ))}</div>
          )}
        </div>
        <div className="card stack">
          <h2>Registrar pago recibido</h2>
          <p className="tiny dim">Para pagos que recibiste sin aviso en la app, o una cortesía. Si el cliente ya tiene el mismo plan vigente, los meses se suman al final.</p>
          <GrantForm action={grantManualMembership.bind(null, id)} plans={planList.filter((x) => x.active).map((x) => ({ id: x.id, name: x.name, amount_cents: x.amount_cents }))}
            defaultPlan={membership?.plan_id ?? planList.find((x) => x.recommended)?.id ?? planList[0]?.id ?? ''} label="Registrar pago y activar" />
        </div>
      </div>

      <div className="grid g2">
        {all.length > 0 && <div className="card stack">
          <h2>Membresía</h2>
          {!current ? <div className="empty">Sin suscripción.</div> : (
            <dl className="kv">
              <dt>Plan</dt><dd>{current.plan_id ? planName.get(current.plan_id) : '—'}</dd>
              <dt>Estado</dt><dd><span className={`chip ${statusLabel(current.status).tone}`}>{statusLabel(current.status).label}</span></dd>
              <dt>Precio</dt><dd>{money(current.amount_cents)} / mes</dd>
              <dt>Inicio</dt><dd>{date(current.started_at)}</dd>
              <dt>Renovación</dt><dd>{current.cancel_at_period_end ? `No se renovará (termina ${date(current.cancel_at ?? current.current_period_end)})` : date(current.current_period_end)}</dd>
              {current.grace_until && <><dt>Gracia hasta</dt><dd>{date(current.grace_until)}</dd></>}
              <dt>Tarjeta</dt><dd>{cardLabel(current.pm_brand, current.pm_last4) ?? '—'}</dd>
              <dt>Stripe</dt><dd className="mono tiny">{current.id} · {current.stripe_customer_id}</dd>
            </dl>
          )}
        </div>}
        <div className="card stack">
          <h2>Acciones</h2>
          {open && current && (
            <>
              <ActionForm action={changeMemberPlan.bind(null, id)} label="Cambiar membresía (con prorrateo)" confirmText="¿Cambiar la membresía en Stripe? Se prorrateará en la próxima factura.">
                <label className="field">Nuevo plan
                  <select className="input sm" name="plan_id" defaultValue={current.plan_id ?? ''}>
                    {planList.filter((x) => x.stripe_price_id).map((x) => <option key={x.id} value={x.id}>{x.name} · {money(x.amount_cents)}</option>)}
                  </select>
                </label>
              </ActionForm>
              <hr className="divider" />
              {current.cancel_at_period_end
                ? <ActionForm action={setMemberCancellation.bind(null, id, 'resume')} label="Reanudar renovación" />
                : <ActionForm action={setMemberCancellation.bind(null, id, 'period_end')} label="Cancelar al final del periodo" danger confirmText="El cliente conservará el acceso hasta el final del periodo pagado. ¿Continuar?" />}
              <ActionForm action={setMemberCancellation.bind(null, id, 'now')} label="Cancelar de inmediato (sin reembolso)" danger confirmText="Se cancelará YA y perderá el acceso premium. Los reembolsos se hacen en Stripe. ¿Continuar?" />
              <hr className="divider" />
            </>
          )}
          {p.access_suspended
            ? <ActionForm action={setSuspended.bind(null, id, false)} label="Restablecer acceso" reasonRequired={false} reasonLabel="Nota (opcional)" />
            : <ActionForm action={setSuspended.bind(null, id, true)} label="Suspender acceso premium" danger confirmText="Bloquea el acceso premium sin borrar datos ni cancelar pagos. ¿Continuar?" />}
          <p className="tiny dim">Suspender bloquea el acceso premium sin borrar la cuenta, fotos o historial{all.length > 0 ? ' y sin cancelar la suscripción en Stripe' : ''}.</p>
        </div>
      </div>


      {(pays ?? []).length > 0 && <div className="card">
        <div className="card-head"><h2>Pagos</h2></div>
        {(pays ?? []).length === 0 ? <div className="empty">Sin pagos.</div> : (
          <div className="table-wrap"><table className="t">
            <thead><tr><th>Fecha</th><th className="r">Bruto</th><th className="r">Reembolso</th><th className="r">Comisión</th><th className="r">Neto</th><th>Estado</th></tr></thead>
            <tbody>{((pays ?? []) as Payment[]).map((x) => (
              <tr key={x.id}><td>{date(x.stripe_created_at)}</td><td className="r num">{money(x.amount)}</td><td className="r num">{money(x.amount_refunded)}</td><td className="r num">{money(x.fee)}</td>
                <td className="r num">{x.status === 'succeeded' ? money(x.amount - x.amount_refunded - x.fee) : '—'}</td>
                <td><span className={`chip ${x.status === 'succeeded' ? 'ok' : x.status === 'failed' ? 'bad' : 'warn'}`}>{x.status}</span>{x.failure_message && <div className="tiny muted">{x.failure_message}</div>}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </div>}

      {(all.length > 0 || (invs ?? []).length > 0) && <div className="grid g2">
        <div className="card">
          <div className="card-head"><h2>Facturas</h2></div>
          {(invs ?? []).length === 0 ? <div className="empty">Sin facturas.</div> : (
            <div className="stack-sm">{((invs ?? []) as Invoice[]).map((i) => (
              <div key={i.id} className="row between small"><span>{date(i.stripe_created_at)} · {i.number ?? i.id}</span>
                <span className="row">{money(i.total)}{i.tax ? <span className="tiny muted">(imp. {money(i.tax)})</span> : null}<span className="chip">{i.status}</span>{i.hosted_invoice_url && <a className="gold-text" href={i.hosted_invoice_url} target="_blank" rel="noreferrer">Ver</a>}</span></div>
            ))}</div>
          )}
        </div>
        <div className="card">
          <div className="card-head"><h2>Historial de suscripción</h2></div>
          {(events ?? []).length === 0 ? <div className="empty">Sin eventos.</div> : (
            <div className="stack-sm">{(events ?? []).map((e) => (
              <div key={e.id} className="small"><span className="muted">{date(e.created_at)}</span> · <strong>{e.kind}</strong>
                {e.from_status || e.to_status ? ` ${e.from_status ?? ''} → ${e.to_status ?? ''}` : ''}
                {e.from_plan || e.to_plan ? ` ${e.from_plan ?? '—'} → ${e.to_plan ?? '—'}` : ''}
                {e.details?.reason ? <span className="muted"> · {String(e.details.reason)}</span> : null}</div>
            ))}</div>
          )}
          {(audit ?? []).length > 0 && <><hr className="divider" /><p className="tiny dim">{audit!.length} operaciones administrativas registradas para este cliente.</p></>}
        </div>
      </div>}
    </div>
  );
}
