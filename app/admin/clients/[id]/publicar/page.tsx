import Link from 'next/link';
import { PublishPanel } from '@/components/coach/PublishPanel';
import { MealPlanView } from '@/components/plans/MealPlanView';
import { RoutineView } from '@/components/plans/RoutineView';
import { requireAdmin } from '@/lib/auth';
import { loadMealPlan, loadRoutine } from '@/lib/plans';

export const metadata = { title: 'Vista previa y publicar' };
export const dynamic = 'force-dynamic';

function Status({ s, at, updated }: { s?: string; at?: string | null; updated?: string }) {
  if (!s) return <span className="chip">Sin crear</span>;
  if (s !== 'published') return <span className="chip lime">Borrador</span>;
  const edited = at && updated && new Date(updated).getTime() - new Date(at).getTime() > 2000;
  return <span className={`chip ${edited ? 'warn' : 'ok'}`}>{edited ? 'Publicado · con cambios sin publicar' : 'Publicado'}</span>;
}

export default async function PublishPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireAdmin();
  const [plan, routine] = await Promise.all([loadMealPlan(supabase, id), loadRoutine(supabase, id)]);
  return (
    <div className="stack">
      <PublishPanel clientId={id} hasMeal={!!plan} hasRoutine={!!routine} />
      <div className="grid g2" style={{ alignItems: 'start' }}>
        <section className="stack">
          <div className="row"><h2 style={{ fontFamily: 'var(--display)', fontSize: 24 }}>Plan alimenticio</h2><Status s={plan?.status} at={plan?.published_at} updated={plan?.updated_at} /></div>
          {plan ? <MealPlanView plan={plan} /> : <div className="empty">Aún no hay plan. <Link className="lime-text" href={`/admin/clients/${id}/nutricion`}>Crear plan alimenticio</Link></div>}
        </section>
        <section className="stack">
          <div className="row"><h2 style={{ fontFamily: 'var(--display)', fontSize: 24 }}>Rutina</h2><Status s={routine?.status} at={routine?.published_at} updated={routine?.updated_at} /></div>
          {routine ? <RoutineView routine={routine} /> : <div className="empty">Aún no hay rutina. <Link className="lime-text" href={`/admin/clients/${id}/rutina`}>Crear rutina</Link></div>}
        </section>
      </div>
    </div>
  );
}
