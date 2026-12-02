import { DeleteExercise, ExerciseForm } from '@/components/admin/ExerciseEditor';
import { requireAdmin } from '@/lib/auth';
import { LEVEL_LABEL, muscleLabel, type Exercise } from '@/lib/types';
import { youtubeThumb } from '@/lib/youtube';

export const metadata = { title: 'Ejercicios' };
export const dynamic = 'force-dynamic';

export default async function AdminExercisesPage() {
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from('exercises').select('*').order('muscle_group').order('position').order('name');
  const list = (data ?? []) as Exercise[];
  const withVideo = list.filter((e) => e.youtube_id).length;
  return (
    <div className="stack">
      <div className="pagehead">
        <div><p className="eyebrow">Biblioteca</p><h1>Ejercicios</h1></div>
        <p className="small muted">{list.length} ejercicios · {withVideo} con video</p>
      </div>
      <p className="small muted">Pega el enlace de YouTube del video que muestra la técnica (watch, youtu.be o shorts). Los miembros con plan activo lo ven dentro de su cuenta; YouTube no recibe nada hasta que le dan play.</p>
      <details className="card lime" open={list.length === 0}>
        <summary style={{ cursor: 'pointer', fontWeight: 700 }}>+ Agregar ejercicio</summary>
        <div style={{ marginTop: 14 }}><ExerciseForm /></div>
      </details>
      <div className="stack-sm">
        {list.map((e) => (
          <details key={e.id} className="card">
            <summary className="row" style={{ cursor: 'pointer', gap: 12, flexWrap: 'nowrap' }}>
              <span className="video" style={{ display: 'block', width: 96, flex: 'none', borderRadius: 8 }}>
                {e.youtube_id
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={youtubeThumb(e.youtube_id)} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  : <span className="video-empty tiny muted" style={{ position: 'absolute', inset: 0 }}>Sin video</span>}
              </span>
              <span className="grow" style={{ minWidth: 0 }}>
                <b style={{ display: 'block' }}>{e.name}</b>
                <span className="tiny muted">{muscleLabel(e.muscle_group)} · {LEVEL_LABEL[e.level] ?? e.level}{e.equipment ? ` · ${e.equipment}` : ''}</span>
              </span>
              {!e.active && <span className="chip warn">Oculto</span>}
              {e.youtube_id ? <span className="chip ok hide-sm">Con video</span> : <span className="chip hide-sm">Sin video</span>}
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
