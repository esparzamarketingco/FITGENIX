import Link from 'next/link';
import { MealPlanView } from '@/components/plans/MealPlanView';
import { getMembership, requireUser } from '@/lib/auth';
import { loadMealPlan } from '@/lib/plans';

export const metadata = { title: 'Mi Nutrición' };
export const dynamic = 'force-dynamic';

export default async function MyNutrition() {
  const { supabase, user } = await requireUser('/dashboard/nutricion');
  const m = await getMembership(user.id);
  const allowed = m.has_access && m.features.includes('nutrition');
  if (!allowed) {
    return (
      <div className="stack">
        <div className="pagehead"><div><p className="eyebrow">Mi Nutrición</p><h1>Plan alimenticio</h1></div></div>
        <div className="card lime stack">
          <p>Tu plan alimenticio personalizado, con las cantidades y macros de cada comida, está incluido en los planes PRO y ELITE. Actívalo o cambia de plan desde tu membresía.</p>
          <div className="row"><Link href="/dashboard/membership" className="btn primary">MY MEMBERSHIP</Link></div>
        </div>
      </div>
    );
  }
  const plan = await loadMealPlan(supabase, user.id);
  return (
    <div className="stack">
      <div className="pagehead">
        <div><p className="eyebrow">Mi Nutrición</p><h1>{plan?.title ?? 'Plan alimenticio'}</h1></div>
        {plan?.published_at && <p className="small muted">Actualizado el {new Date(plan.published_at).toLocaleDateString('es-MX', { day: 'numeric', month: 'long' })}</p>}
      </div>
      {plan ? <MealPlanView plan={plan} /> : <div className="empty">Tu coach aún no publica tu plan alimenticio. Te avisaremos en cuanto esté listo.</div>}
    </div>
  );
}
