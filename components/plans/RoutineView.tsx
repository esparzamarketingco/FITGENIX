'use client';
import { useState } from 'react';
import type { RoutineFull } from '@/lib/plans';
import { LEVEL_LABEL, muscleLabel } from '@/lib/types';
import { Muscle3D } from './Muscle3D';

export function RoutineView({ routine }: { routine: RoutineFull }) {
  const [active, setActive] = useState(0);
  const day = routine.days[active];
  if (!routine.days.length) return <div className="empty">Esta rutina aún no tiene días.</div>;
  return (
    <div className="stack">
      {routine.notes && <p className="alert info small" style={{ whiteSpace: 'pre-wrap' }}>{routine.notes}</p>}
      <div className="tabs" role="tablist" aria-label="Días">
        {routine.days.map((d, i) => (
          <button key={d.id} role="tab" aria-selected={i === active} className="tab" onClick={() => setActive(i)}>
            Día {d.day_number}{d.name ? ` · ${d.name}` : ''}
          </button>
        ))}
      </div>
      {day && (
        <div className="card stack">
          <div className="card-head" style={{ marginBottom: 0 }}>
            <div><p className="eyebrow">Día {day.day_number}</p><h3 style={{ marginTop: 4 }}>{day.name || 'Entrenamiento'}</h3></div>
            <span className="chip">{day.exercises.length} ejercicios</span>
          </div>
          {day.comment && <p className="muted small" style={{ whiteSpace: 'pre-wrap' }}>{day.comment}</p>}
          <div className="stack-sm">
            {day.exercises.map((e, i) => (
              <div key={e.id} className="ex-row">
                <div style={{ position: 'relative' }}>
                  <span className="muscle-thumb" style={{ width: 124, height: 134 }}><Muscle3D group={e.exercise.muscle_group} size={116} /></span>
                  <span className="ex-num">{i + 1}</span>
                </div>
                <div className="grow stack-sm" style={{ gap: 6, minWidth: 0 }}>
                  <strong style={{ fontSize: 16, lineHeight: 1.25 }}>{e.exercise.name}</strong>
                  <div className="ex-tags">
                    <span className="chip lime">{muscleLabel(e.exercise.muscle_group)}</span>
                    {e.exercise.equipment && <span className="chip">{e.exercise.equipment}</span>}
                    <span className="chip hide-sm">{LEVEL_LABEL[e.exercise.level] ?? e.exercise.level}</span>
                  </div>
                  <div className="row small" style={{ gap: 14 }}>
                    <span><span className="dim">Series</span> <b className="mono">{e.sets}</b></span>
                    <span><span className="dim">Reps</span> <b className="mono">{e.reps}</b></span>
                    {e.suggested_weight && <span><span className="dim">Peso</span> <b className="mono">{e.suggested_weight}</b></span>}
                    <span><span className="dim">Descanso</span> <b className="mono">{e.rest}</b></span>
                  </div>
                  {e.comment && <p className="tiny muted">💬 {e.comment}</p>}
                  {e.exercise.instructions && (
                    <details className="tiny muted"><summary style={{ cursor: 'pointer' }}>Cómo hacerlo</summary><p style={{ marginTop: 4 }}>{e.exercise.instructions}</p></details>
                  )}
                </div>
              </div>
            ))}
          </div>
          {day.cardio.map((c, i) => (
            <div key={i} className="alert ok small">
              <b>Cardio:</b> {c.cardio_type} · {c.duration_min} min · intensidad {c.intensity.toLowerCase()}{c.comment ? ` · ${c.comment}` : ''}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
