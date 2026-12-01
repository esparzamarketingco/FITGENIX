import Link from 'next/link';
import { ActionForm } from '@/components/admin/ActionForm';
import { GrantForm, PayeeForm } from '@/components/admin/ManualForms';
import { confirmManualRequest, rejectManualRequest } from '@/app/admin/actions';
import { requireAdmin } from '@/lib/auth';
import { date, money } from '@/lib/billing/format';
import { fullName, METHOD_LABEL, type ManualMembership, type ManualRequest, type Plan, type Profile } from '@/lib/types';

export const metadata = { title: 'Pagos manuales' };
export const dynamic = 'force-dynamic';

type Who = Pick<Profile, 'id' | 'first_name' | 'last_name' | 'email'>;

export default async function ManualPaymentsPage() {
  const { supabase } = await requireAdmin();
  const now = new Date();
  const in7 = new Date(now.getTime() + 7 * 86_400_000).toISOString();
  const ago30 = new Date(now.getTime() - 30 * 86_400_000).toISOString();
  const [{ data: settings }, { data: reqs }, { data: plans }, { data: recent }, { data: ending }] = await Promise.all([
    supabase.from('billing_settings').select('manual_payee_name, manual_payee_contact, manual_instructions').eq('id', true).single(),
    supabase.from('manual_payment_requests').select('*').eq('status', 'pending').order('created_at').limit(100),
    supabase.from('membership_plans').select('*').order('rank'),
    supabase.from('manual_memberships').select('*').order('created_at', { ascending: false }).limit(30),
    // Periodos que terminan entre hace 30 días y dentro de 7: candidatos a "por vencer" o "vencidos".
    supabase.from('manual_memberships').select('user_id, plan_id, ends_at').is('revoked_at', null).gte('ends_at', ago30).lte('ends_at', in7),
  ]);
  const requests = (reqs ?? []) as ManualRequest[];
  const planList = (plans ?? []) as Plan[];
  const planName = new Map(planList.map((p) => [p.id, p.name]));
  const planOpts = planList.filter((p) => p.active).map((p) => ({ id: p.id, name: p.name, amount_cents: p.amount_cents }));

  // Un cliente está "por vencer" o "vencido" solo si no tiene un periodo posterior que lo cubra.
  const candidateIds = [...new Set((ending ?? []).map((e) => e.user_id))];
  const { data: latestRows } = candidateIds.length
    ? await supabase.from('manual_memberships').select('user_id, plan_id, ends_at').is('revoked_at', null).in('user_id', candidateIds).order('ends_at', { ascending: false })
    : { data: [] };
  const latest = new Map<string, { plan_id: string; ends_at: string }>();
  for (const r of latestRows ?? []) if (!latest.has(r.user_id)) latest.set(r.user_id, r);
  const expiring = [...latest.entries()].filter(([, r]) => r.ends_at > now.toISOString() && r.ends_at <= in7).sort((a, b) => a[1].ends_at.localeCompare(b[1].ends_at));
  const expired = [...latest.entries()].filter(([, r]) => r.ends_at <= now.toISOString()).sort((a, b) => b[1].ends_at.localeCompare(a[1].ends_at));

  const ids = [...new Set([...requests.map((r) => r.user_id), ...latest.keys(), ...((recent ?? []) as ManualMembership[]).map((r) => r.user_id)])];
  const { data: people } = ids.length ? await supabase.from('profiles').select('id, first_name, last_name, email').in('id', ids) : { data: [] };
  const who = new Map(((people ?? []) as Who[]).map((p) => [p.id, p]));
  const person = (id: string) => {
    const p = who.get(id);
    return <><Link href={`/admin/clients/${id}`} style={{ fontWeight: 700 }}>{p ? fullName(p) : 'Cliente'}</Link><div className="tiny muted">{p?.email}</div></>;
  };

  return (
    <div className="stack">
      <div className="pagehead"><div><p className="eyebrow">Zelle y otros medios</p><h1>Pagos manuales</h1></div></div>
      <p className="small muted">Cuando un cliente avisa que pagó, revisa en tu banco que el dinero llegó y luego confírmalo aquí. Solo al confirmar se activa su membresía, por los meses que registres.</p>
      {!settings?.manual_payee_contact && <p className="alert bad">Aún no configuras tus datos de Zelle: los clientes no pueden ver a dónde pagar. Complétalos abajo.</p>}

      <div className="card stack">
        <div className="card-head"><h2>Avisos por confirmar ({requests.length})</h2></div>
        {requests.length === 0 ? <div className="empty">No hay avisos pendientes.</div> : requests.map((r) => (
          <div key={r.id} className="card stack-sm" style={{ background: 'transparent' }}>
            <div className="row between">
              <div>{person(r.user_id)}</div>
              <div className="small" style={{ textAlign: 'right' }}>
                <strong>{money(r.amount_cents)}</strong> · {planName.get(r.plan_id) ?? r.plan_id} · {METHOD_LABEL[r.method]}
                <div className="tiny muted">Avisó el {date(r.created_at)} · Ref: {r.reference || '—'}</div>
              </div>
            </div>
            <div className="grid g2">
              <GrantForm action={confirmManualRequest.bind(null, r.id)} plans={planOpts} defaultPlan={r.plan_id} defaultReference={r.reference} defaultMethod={r.method} />
              <ActionForm action={rejectManualRequest.bind(null, r.id)} label="No encontré el pago" danger reasonLabel="Motivo (el cliente lo verá)" confirmText="¿Rechazar este aviso? El cliente recibirá el motivo." />
            </div>
          </div>
        ))}
      </div>

      <div className="grid g2">
        <div className="card">
          <div className="card-head"><h2>Vencen en 7 días ({expiring.length})</h2></div>
          {expiring.length === 0 ? <div className="empty">Nadie vence esta semana.</div> : (
            <div className="stack-sm">{expiring.map(([id, r]) => (
              <div key={id} className="row between small"><div>{person(id)}</div><span>{planName.get(r.plan_id)} · {date(r.ends_at)}</span></div>
            ))}</div>
          )}
        </div>
        <div className="card">
          <div className="card-head"><h2>Vencidos en los últimos 30 días ({expired.length})</h2></div>
          {expired.length === 0 ? <div className="empty">Ninguno.</div> : (
            <div className="stack-sm">{expired.map(([id, r]) => (
              <div key={id} className="row between small"><div>{person(id)}</div><span className="muted">{planName.get(r.plan_id)} · venció {date(r.ends_at)}</span></div>
            ))}</div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-head"><h2>Últimos pagos registrados</h2></div>
        {(recent ?? []).length === 0 ? <div className="empty">Aún no hay pagos registrados.</div> : (
          <div className="table-wrap"><table className="t">
            <thead><tr><th>Registrado</th><th>Cliente</th><th>Plan</th><th className="r">Monto</th><th>Forma</th><th>Periodo</th></tr></thead>
            <tbody>{((recent ?? []) as ManualMembership[]).map((x) => (
              <tr key={x.id} style={x.revoked_at ? { opacity: 0.5 } : undefined}>
                <td>{date(x.created_at)}</td><td>{person(x.user_id)}</td><td>{planName.get(x.plan_id)}</td>
                <td className="r num">{money(x.amount_cents)}</td><td>{METHOD_LABEL[x.method]}</td>
                <td>{date(x.starts_at)} – {date(x.ends_at)}{x.revoked_at && <span className="chip bad" style={{ marginLeft: 6 }}>Anulado</span>}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </div>

      <PayeeForm name={settings?.manual_payee_name ?? ''} contact={settings?.manual_payee_contact ?? ''} instructions={settings?.manual_instructions ?? ''} />
    </div>
  );
}
