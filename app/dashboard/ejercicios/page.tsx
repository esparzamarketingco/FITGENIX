import Link from 'next/link';
import { getMembership, requireUser } from '@/lib/auth';
import { ExerciseVideo } from '@/components/ExerciseVideo';
import { LEVEL_LABEL, MUSCLE_GROUPS, muscleLabel, type Exercise } from '@/lib/types';

export const metadata = { title: 'Ejercicios' };

export default async function ExercisesPage({ searchParams }: { searchParams: Promise<{ grupo?: string }> }) {
  const { user, supabase } = await requireUser('/dashboard/ejercicios');
  const m = await getMembership(user.id);
  const allowed = m.has_access && m.features.includes('workouts');
  const { grupo } = await searchParams;

  if (!allowed) {
    return (
      <div className="stack">
        <div className="pagehead"><div><p className="eyebrow">Biblioteca</p><h1>Ejercicios</h1></div></div>
        <div className="card lime stack">
          <p>La biblioteca de ejercicios con video viene incluida en todos los planes. Activa tu membresía para verla.</p>
          <div className="row"><Link href="/#pricing" className="btn primary">VER PLANES</Link></div>
        </div>
      </div>
    );
  }

  const { data } = await supabase.from('exercises').select('*').eq('active', true).order('muscle_group').order('position').order('name');
  const all = (data ?? []) as Exercise[];
  const groups = MUSCLE_GROUPS.filter((g) => all.some((e) => e.muscle_group === g.key));
  const current = groups.some((g) => g.key === grupo) ? grupo : undefined;
  const list = current ? all.filter((e) => e.muscle_group === current) : all;

  return (
    <div className="stack">
      <div className="pagehead">
        <div><p className="eyebrow">Biblioteca</p><h1>Ejercicios</h1></div>
        <p className="small muted">{all.length} ejercicios · toca un video para ver la técnica</p>
      </div>
      <nav className="tabs" aria-label="Grupo muscular">
        <Link href="/dashboard/ejercicios" className="tab" aria-selected={!current}>Todos</Link>
        {groups.map((g) => (
          <Link key={g.key} href={`/dashboard/ejercicios?grupo=${g.key}`} className="tab" aria-selected={current === g.key}>{g.label}</Link>
        ))}
      </nav>
      {list.length === 0 ? (
        <div className="empty">Todavía no hay ejercicios aquí. Tu entrenador los está agregando.</div>
      ) : (
        <div className="grid g3">
          {list.map((e) => (
            <article key={e.id} className="glass exercise">
              <ExerciseVideo id={e.youtube_id} title={e.name} />
              <div className="stack-sm">
                <div className="row" style={{ gap: 6 }}>
                  <span className="chip lime">{muscleLabel(e.muscle_group)}</span>
                  <span className="chip">{LEVEL_LABEL[e.level] ?? e.level}</span>
                </div>
                <h3 className="exercise-name">{e.name}</h3>
                {e.equipment && <p className="tiny muted">Equipo: {e.equipment}</p>}
                {e.instructions && <p className="small" style={{ color: 'var(--fg-soft)' }}>{e.instructions}</p>}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
