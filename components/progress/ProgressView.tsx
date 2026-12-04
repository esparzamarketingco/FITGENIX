'use client';
import Link from 'next/link';
import { change, fmt, shortDate, signed, streakWeeks, weeklyCounts, type WorkoutLog } from '@/lib/progress';
import type { ProgressData } from '@/lib/progress-data';
import { BodySection } from './BodySection';
import { PhotoSection } from './PhotoSection';
import { useToday } from './useToday';


export type ProgressAccess = { log: boolean; photos: boolean; workouts: boolean };

export function ProgressView({ data, daysPerWeek, access, readOnly = false }: {
  data: ProgressData; daysPerWeek: number | null; access: ProgressAccess; readOnly?: boolean;
}) {
  const today = useToday();
  const weight = change(data.logs, 'weight_lb');
  const week = today ? weeklyCounts(data.workouts, today, 1)[0].count : null;
  const streak = today && daysPerWeek ? streakWeeks(data.workouts, today, daysPerWeek) : 0;
  const photoDays = new Set(data.photos.map((p) => p.taken_on)).size;

  return (
    <div className="stack">
      <div className="stats">
        <div className="stat">
          <span className="stat-l">Peso actual</span>
          <span className="stat-v">{weight ? <>{fmt(weight.last.value)}<small> lb</small></> : '—'}</span>
          <span className="stat-s">{weight && weight.count > 1 ? `${signed(weight.diff)} lb desde ${shortDate(weight.first.date)}` : weight ? `el ${shortDate(weight.last.date)}` : 'sin registros'}</span>
        </div>
        <div className="stat">
          <span className="stat-l">Esta semana</span>
          <span className="stat-v">{week ?? '—'}{daysPerWeek ? <small> / {daysPerWeek}</small> : null}</span>
          <span className="stat-s">{daysPerWeek ? 'días de la rutina' : 'entrenamientos'}</span>
        </div>
        <div className="stat">
          <span className="stat-l">Racha</span>
          <span className="stat-v">{streak}<small> {streak === 1 ? 'semana' : 'semanas'}</small></span>
          <span className="stat-s">{daysPerWeek ? 'con la rutina completa' : 'sin rutina publicada'}</span>
        </div>
        <div className="stat">
          <span className="stat-l">Fotos</span>
          <span className="stat-v">{photoDays}<small> {photoDays === 1 ? 'sesión' : 'sesiones'}</small></span>
          <span className="stat-s">{data.photos.length ? `última: ${shortDate(data.photos[0].taken_on)}` : 'frente, lado y espalda'}</span>
        </div>
      </div>

      <BodySection logs={data.logs} canLog={access.log} today={today} readOnly={readOnly} />
      <WorkoutSection workouts={data.workouts} daysPerWeek={daysPerWeek} today={today} readOnly={readOnly} canTrack={access.workouts} />
      <PhotoSection photos={data.photos} canUpload={access.photos} today={today} readOnly={readOnly} />
    </div>
  );
}

function WorkoutSection({ workouts, daysPerWeek, today, readOnly, canTrack }: {
  workouts: WorkoutLog[]; daysPerWeek: number | null; today: string | null; readOnly: boolean; canTrack: boolean;
}) {
  const weeks = today ? weeklyCounts(workouts, today, 8) : [];
  const top = Math.max(daysPerWeek ?? 0, ...weeks.map((w) => w.count), 1);
  return (
    <section className="card stack" aria-labelledby="workouts-h">
      <div className="card-head" style={{ marginBottom: 0 }}>
        <div><p className="eyebrow">Entrenamientos completados</p><h2 id="workouts-h" style={{ marginTop: 4 }}>Últimas 8 semanas</h2></div>
        {!readOnly && canTrack && <Link href="/dashboard/entrenamiento" className="btn sm">Ir a mi rutina</Link>}
      </div>
      {weeks.length > 0 && (
        <div className="weekbars" role="img" aria-label={`Entrenamientos por semana: ${weeks.map((w) => w.count).join(', ')}${daysPerWeek ? `. Meta: ${daysPerWeek} por semana` : ''}`}>
          {daysPerWeek ? <div className="weekbars-goal" style={{ bottom: 20 + (daysPerWeek / top) * 120 }}></div> : null}
          {weeks.map((w, i) => (
            <div key={w.start} className="weekbar" title={`Semana del ${shortDate(w.start)}: ${w.count}`}>
              <span className="weekbar-n mono">{w.count || ''}</span>
              <div className="weekbar-col"><div className={`weekbar-fill${daysPerWeek && w.count >= daysPerWeek ? ' full' : ''}`} style={{ height: `${(w.count / top) * 100}%` }} /></div>
              <span className={`weekbar-l${i % 2 === 0 ? ' alt' : ''}`}>{i === weeks.length - 1 ? 'Esta' : shortDate(w.start)}</span>
            </div>
          ))}
        </div>
      )}
      {weeks.length > 0 && daysPerWeek ? <p className="tiny muted">La línea punteada es la meta: {daysPerWeek} entrenamientos por semana. En verde brillante, las semanas en que se cumplió.</p> : null}
      {workouts.length ? (
        <div className="stack-sm">
          <p className="small muted">Recientes</p>
          <div className="row" style={{ gap: 6 }}>
            {workouts.slice(0, 10).map((w) => <span key={w.id} className="chip">✓ {shortDate(w.done_on)} · Día {w.day_number}{w.day_name ? ` ${w.day_name}` : ''}</span>)}
          </div>
        </div>
      ) : (
        <div className="empty">{readOnly ? 'Este cliente aún no marca entrenamientos como hechos.' : 'Cuando termines un día de tu rutina, toca "Marcar como hecho" en Rutina y aparecerá aquí.'}</div>
      )}
    </section>
  );
}
