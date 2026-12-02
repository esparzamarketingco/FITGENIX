import Link from 'next/link';
import { RoutineView } from '@/components/plans/RoutineView';
import { getMembership, requireUser } from '@/lib/auth';
import { loadRoutine } from '@/lib/plans';

export const metadata = { title: 'Mi Entrenamiento' };
export const dynamic = 'force-dynamic';

export default async function MyTraining() {
  const { supabase, user } = await requireUser('/dashboard/entrenamiento');
  const m = await getMembership(user.id);
  const allowed = m.has_access && m.features.includes('workouts');
  if (!allowed) {
    return (
      <div className="stack">
        <div className="pagehead"><div><p className="eyebrow">Mi Entrenamiento</p><h1>Rutina</h1></div></div>
        <div className="card lime stack">
          <p>Tu rutina personalizada viene incluida en todos los planes. Activa tu membresía para verla.</p>
          <div className="row"><Link href="/dashboard/membership" className="btn primary">MY MEMBERSHIP</Link></div>
        </div>
      </div>
    );
  }
  const routine = await loadRoutine(supabase, user.id);
  return (
    <div className="stack">
      <div className="pagehead">
        <div><p className="eyebrow">Mi Entrenamiento</p><h1>{routine ? `${routine.days_per_week} días por semana` : 'Rutina'}</h1></div>
        {routine && <p className="small muted">En verde, el músculo que trabaja cada ejercicio</p>}
      </div>
      {routine ? <RoutineView routine={routine} /> : <div className="empty">Tu coach aún no publica tu rutina. Te avisaremos en cuanto esté lista.</div>}
    </div>
  );
}
