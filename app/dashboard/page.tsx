import Link from 'next/link';
import { getMembership, requireUser } from '@/lib/auth';
import { MembershipBanner } from '@/components/member/MembershipBanner';
import { FEATURES } from '@/lib/billing/plans';

export const metadata = { title: 'Inicio' };

export default async function DashboardHome() {
  const { user, profile, supabase } = await requireUser('/dashboard');
  const m = await getMembership(user.id);
  const { data: plan } = m.plan_id ? await supabase.from('membership_plans').select('name').eq('id', m.plan_id).maybeSingle() : { data: null };
  return (
    <div className="stack">
      <div className="pagehead"><div><p className="eyebrow">Hola, {profile.first_name || 'atleta'}</p><h1>{m.has_access ? plan?.name ?? 'Tu membresía' : 'Activa tu membresía'}</h1></div></div>
      <MembershipBanner reason={m.reason} graceUntil={m.grace_until} periodEnd={m.current_period_end} cancelAtEnd={m.cancel_at_period_end} planId={m.plan_id} />
      {!m.has_access && (
        <div className="card gold stack">
          <p>Tu cuenta está lista. Elige un plan para desbloquear tus funciones premium. Tus datos se conservan aunque no tengas una membresía activa.</p>
          <div className="row"><Link href="/#pricing" className="btn primary">VER PLANES</Link><Link href="/dashboard/membership" className="btn ghost">MY MEMBERSHIP</Link></div>
        </div>
      )}
      <div className="grid g3">
        {FEATURES.map((f) => {
          const on = m.has_access && m.features.includes(f.key);
          return (
            <div key={f.key} className={`card stack-sm${on ? ' gold' : ''}`} style={{ opacity: on ? 1 : 0.55 }}>
              <span className={`chip ${on ? 'ok' : ''}`} style={{ alignSelf: 'flex-start' }}>{on ? 'Incluido' : 'Bloqueado'}</span>
              <h3>{f.label}</h3>
              <p className="small muted">{on ? 'Disponible con tu plan.' : 'Disponible en un plan superior o con una membresía activa.'}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
