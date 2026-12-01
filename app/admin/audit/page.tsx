import { requireAdmin } from '@/lib/auth';
import { date } from '@/lib/billing/format';

export const metadata = { title: 'Registro de operaciones' };
export const dynamic = 'force-dynamic';

export default async function AuditPage() {
  const { supabase } = await requireAdmin();
  const [{ data: rows }, { data: failed }] = await Promise.all([
    supabase.from('admin_audit_log').select('id, action, details, created_at, actor:profiles!admin_audit_log_actor_id_fkey(email), target:profiles!admin_audit_log_target_user_fkey(email)').order('created_at', { ascending: false }).limit(200),
    supabase.from('stripe_events').select('id, type, attempts, error, received_at').eq('status', 'failed').order('received_at', { ascending: false }).limit(20),
  ]);
  return (
    <div className="stack">
      <div className="pagehead"><div><p className="eyebrow">Seguridad</p><h1>Registro de operaciones</h1></div></div>
      {(failed ?? []).length > 0 && (
        <div className="card stack-sm">
          <h2>Webhooks de Stripe con error</h2>
          <p className="tiny dim">Stripe los reintenta automáticamente hasta 3 días.</p>
          {(failed ?? []).map((f) => <div key={f.id} className="small"><span className="mono tiny">{f.id}</span> · {f.type} · intentos {f.attempts} · <span className="muted">{f.error}</span></div>)}
        </div>
      )}
      <div className="card">
        {(rows ?? []).length === 0 ? <div className="empty">Aún no hay operaciones.</div> : (
          <div className="table-wrap"><table className="t">
            <thead><tr><th>Fecha</th><th>Administrador</th><th>Acción</th><th>Cliente</th><th>Detalle</th></tr></thead>
            <tbody>{(rows ?? []).map((r) => {
              const actor = r.actor as unknown as { email: string } | null;
              const target = r.target as unknown as { email: string } | null;
              return (
                <tr key={r.id}><td>{date(r.created_at)}</td><td>{actor?.email ?? '—'}</td><td className="mono tiny">{r.action}</td><td>{target?.email ?? '—'}</td>
                  <td className="tiny muted" style={{ maxWidth: 360, overflowWrap: 'anywhere' }}>{JSON.stringify(r.details)}</td></tr>
              );
            })}</tbody>
          </table></div>
        )}
      </div>
    </div>
  );
}
