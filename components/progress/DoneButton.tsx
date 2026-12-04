'use client';
import { useState, useTransition } from 'react';
import { toggleWorkout } from '@/app/dashboard/progreso/actions';
import { shortDate, weekStart, type WorkoutLog } from '@/lib/progress';

/** "Marcar como hecho" de un día de la rutina. Se guarda con la fecha del teléfono del cliente. */
export function DoneButton({ day, logs, today, onChange }: {
  day: { day_number: number; name: string }; logs: Pick<WorkoutLog, 'done_on' | 'day_number'>[]; today: string | null;
  onChange: (doneOn: string, done: boolean) => void;
}) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState('');
  if (!today) return null;
  const doneToday = logs.some((l) => l.done_on === today && l.day_number === day.day_number);
  const thisWeek = logs.filter((l) => l.day_number === day.day_number && l.done_on >= weekStart(today) && l.done_on !== today)
    .sort((a, b) => b.done_on.localeCompare(a.done_on))[0];
  function toggle() {
    setErr('');
    onChange(today!, !doneToday); // se ve al instante; si falla, se regresa
    start(async () => {
      const r = await toggleWorkout(day.day_number, day.name, today!);
      if (!r.ok) { onChange(today!, doneToday); setErr(r.error); }
    });
  }
  return (
    <div className="row" style={{ gap: 10 }}>
      <button type="button" className={`btn ${doneToday ? 'done-btn' : 'primary'}`} aria-pressed={doneToday} disabled={pending} onClick={toggle}>
        {doneToday ? '✓ Hecho hoy' : 'Marcar como hecho'}
      </button>
      {doneToday && <span className="tiny muted">¿Te equivocaste? Toca otra vez para desmarcar.</span>}
      {!doneToday && thisWeek && <span className="tiny muted">Ya lo hiciste el {shortDate(thisWeek.done_on)} esta semana</span>}
      {err && <span className="small" style={{ color: 'var(--bad)' }} role="alert">{err}</span>}
    </div>
  );
}
