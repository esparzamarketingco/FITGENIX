'use client';
import { useState } from 'react';
import type { RoutineFull } from '@/lib/plans';
import { LEVEL_LABEL, muscleLabel } from '@/lib/types';
import { Muscle3D } from './Muscle3D';
import { DoneButton } from '@/components/progress/DoneButton';
import { useToday } from '@/components/progress/useToday';
import { weeklyCounts, type WorkoutLog } from '@/lib/progress';

type Logs = Pick<WorkoutLog, 'done_on' | 'day_number'>[];

/** tracking: solo en la vista del cliente, para marcar días como hechos. */
export function RoutineView({ routine, tracking }: { routine: RoutineFull; tracking?: { logs: Logs } }) {
  const [active, setActive] = useState(0);
  const [logs, setLogs] = useState<Logs>(tracking?.logs ?? []);
  const today = useToday();
  const week = today ? weeklyCounts(logs, today, 1)[0].count : 0;
  function onDone(doneOn: string, done: boolean, dayNumber: number) {
    setLogs((prev) => done ? [...prev, { done_on: doneOn, day_number: dayNumber }]
      : prev.filter((l) => !(l.done_on === doneOn && l.day_number === dayNumber)));
  }
  const day = routine.days[active];
  if (!routine.days.length) return <div className="empty">Esta rutina aún no tiene días.</div>;
  return (
    <div className="stack">
      {tracking && today && (
        <div className="row between card" style={{ padding: '12px 16px' }}>
          <span className="small">Esta semana llevas <b className="mono" style={{ color: 'var(--lime-hi)' }}>{week} de {routine.days_per_week}</b> entrenamientos</span>
          <a href="/dashboard/progreso" className="small lime-text">Ver mi progreso →</a>
        </div>
      )}
      {routine.notes && <p className="alert info small" style={{ whiteSpace: 'pre-wrap' }}>{routine.notes}</p>}
      <div className="tabs" role="tablist" aria-label="Días">
        {routine.days.map((d, i) => (
          <button key={d.id} role="tab" aria-selected={i === active} className="tab" onClick={() => setActive(i)}>
            {tracking && today && logs.some((l) => l.done_on === today && l.day_number === d.day_number) ? '✓ ' : ''}Día {d.day_number}{d.name ? ` · ${d.name}` : ''}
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
          {tracking && <DoneButton day={day} logs={logs} today={today} onChange={(d, done) => onDone(d, done, day.day_number)} />}
        </div>
      )}
    </div>
  );
}
