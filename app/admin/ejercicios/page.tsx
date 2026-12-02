import Link from 'next/link';
import { DeleteExercise, ExerciseForm } from '@/components/admin/ExerciseEditor';
import { Muscle3D } from '@/components/plans/Muscle3D';
import { requireAdmin } from '@/lib/auth';
import { LEVEL_LABEL, MUSCLE_GROUPS, muscleLabel, type Exercise } from '@/lib/types';

export const metadata = { title: 'Ejercicios' };
export const dynamic = 'force-dynamic';

export default async function AdminExercisesPage({ searchParams }: { searchParams: Promise<{ grupo?: string }> }) {
  const { supabase } = await requireAdmin();
  const { grupo } = await searchParams;
  const { data } = await supabase.from('exercises').select('*').order('muscle_group').order('position').order('name');
  const all = (data ?? []) as Exercise[];
  const groups = MUSCLE_GROUPS.filter((g) => all.some((e) => e.muscle_group === g.key));
  const current = groups.some((g) => g.key === grupo) ? grupo : groups[0]?.key;
  const list = all.filter((e) => e.muscle_group === current);
  const hidden = all.filter((e) => !e.active).length;
  return (
    <div className="stack">
      <div className="pagehead">
        <div><p className="eyebrow">Biblioteca</p><h1>Ejercicios</h1></div>
        <p className="small muted">{all.length} ejercicios{hidden ? ` · ${hidden} ocultos` : ''}</p>
      </div>
      <p className="small muted">Cada ejercicio muestra en 3D el músculo que trabaja según su grupo muscular. Estos son los ejercicios que eliges al armar la rutina de cada cliente. Si uno ya está en una rutina, ocúltalo en lugar de borrarlo.</p>
      <details className="card lime" open={list.length === 0}>
        <summary style={{ cursor: 'pointer', fontWeight: 700 }}>+ Agregar ejercicio</summary>
        <div style={{ marginTop: 14 }}><ExerciseForm /></div>
      </details>
      <nav className="tabs" aria-label="Grupo muscular">
        {groups.map((g) => (
          <Link key={g.key} href={`/admin/ejercicios?grupo=${g.key}`} className="tab" aria-selected={current === g.key}>
            {g.label} <span className="dim">({all.filter((e) => e.muscle_group === g.key).length})</span>
          </Link>
        ))}
      </nav>
      <div className="stack-sm">
        {list.map((e) => (
          <details key={e.id} className="card">
            <summary className="row" style={{ cursor: 'pointer', gap: 12, flexWrap: 'nowrap' }}>
              <span className="muscle-thumb" style={{ width: 76, height: 82 }}><Muscle3D group={e.muscle_group} size={70} /></span>
              <span className="grow" style={{ minWidth: 0 }}>
                <b style={{ display: 'block' }}>{e.name}</b>
                <span className="tiny muted">{muscleLabel(e.muscle_group)} · {LEVEL_LABEL[e.level] ?? e.level}{e.equipment ? ` · ${e.equipment}` : ''}</span>
              </span>
              {!e.active && <span className="chip warn">Oculto</span>}
            </summary>
            <div className="stack" style={{ marginTop: 14 }}>
              <ExerciseForm exercise={e} />
              <hr className="divider" />
              <DeleteExercise id={e.id} name={e.name} />
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
