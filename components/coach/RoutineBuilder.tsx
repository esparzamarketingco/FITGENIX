'use client';
import { useMemo, useState, useTransition } from 'react';
import { saveRoutine } from '@/app/admin/plan-actions';
import { Muscle3D } from '@/components/plans/Muscle3D';
import { CARDIO_TYPES, INTENSITIES, MUSCLE_GROUPS, muscleLabel, type Exercise, type RoutineDayDraft } from '@/lib/types';

function blankDay(n: number): RoutineDayDraft {
  return { day_number: n, name: '', comment: '', exercises: [], cardio: null };
}

export function RoutineBuilder({ clientId, exercises, initial }: {
  clientId: string;
  exercises: Exercise[];
  initial: { days_per_week: number; notes: string; days: RoutineDayDraft[]; status: string | null };
}) {
  const [dpw, setDpw] = useState(initial.days_per_week);
  const [notes, setNotes] = useState(initial.notes);
  const [days, setDays] = useState<RoutineDayDraft[]>(() =>
    Array.from({ length: 7 }, (_, i) => initial.days.find((d) => d.day_number === i + 1) ?? blankDay(i + 1)));
  const [active, setActive] = useState(0);
  const [group, setGroup] = useState<string>('');
  const [q, setQ] = useState('');
  const [equip, setEquip] = useState<string>('');
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  const [pending, start] = useTransition();

  const exMap = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  // Equipos más comunes de la biblioteca (texto libre), para filtrar rápido.
  const equipment = useMemo(() => {
    const count = new Map<string, number>();
    for (const e of exercises) if (e.active && e.equipment) count.set(e.equipment, (count.get(e.equipment) ?? 0) + 1);
    return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 7).map(([k]) => k);
  }, [exercises]);
  const groups = useMemo(() => MUSCLE_GROUPS.filter((g) => exercises.some((e) => e.active && e.muscle_group === g.key)), [exercises]);
  const lib = exercises.filter((e) => e.active && (!group || e.muscle_group === group) && (!equip || e.equipment === equip) && e.name.toLowerCase().includes(q.trim().toLowerCase()));
  const day = days[Math.min(active, dpw - 1)];
  const di = Math.min(active, dpw - 1);

  function update(fn: (d: RoutineDayDraft) => void) {
    setDays((prev) => { const next = structuredClone(prev); fn(next[di]); return next; });
    setDirty(true); setMsg(null);
  }
  function save() {
    start(async () => {
      const r = await saveRoutine(clientId, { days_per_week: dpw, notes, days: days.slice(0, dpw) });
      setMsg(r.ok ? { kind: 'ok', text: r.message ?? 'Guardado.' } : { kind: 'bad', text: r.error });
      if (r.ok) setDirty(false);
    });
  }

  return (
    <div className="stack">
      <div className="card lime" style={{ position: 'sticky', top: 8, zIndex: 20 }}>
        <div className="row between">
          <div className="row">
            <span className="small muted">Días por semana</span>
            <div className="row" style={{ gap: 6 }}>
              {[2, 3, 4, 5, 6, 7].map((n) => (
                <button key={n} className="chip mono" aria-pressed={dpw === n} onClick={() => { setDpw(n); setDirty(true); if (active >= n) setActive(n - 1); }}>{n}</button>
              ))}
            </div>
          </div>
          <div className="row" style={{ gap: 8 }}>
            {initial.status === 'published' && <span className="chip ok">Publicada</span>}
            {dirty && <span className="chip warn">Cambios sin guardar</span>}
            <button className="btn primary" onClick={save} disabled={pending}>{pending ? 'Guardando…' : 'Guardar rutina'}</button>
          </div>
        </div>
        {msg && <p className={`alert ${msg.kind}`} style={{ marginTop: 12 }} role="status">{msg.text}</p>}
      </div>

      <label className="field card">Indicaciones generales de la rutina
        <textarea className="input" rows={2} value={notes} onChange={(e) => { setNotes(e.target.value); setDirty(true); }} placeholder="Calienta 10 minutos antes de cada sesión…" />
      </label>

      <div className="tabs" role="tablist" aria-label="Días">
        {days.slice(0, dpw).map((d, i) => (
          <button key={i} role="tab" className="tab" aria-selected={i === di} onClick={() => setActive(i)}>
            Día {i + 1}{d.name ? ` · ${d.name}` : ''} <span className="dim">({d.exercises.length})</span>
          </button>
        ))}
      </div>

      <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 320px)', alignItems: 'start' }} data-builder>
        <div className="stack">
          <div className="card grid g2">
            <label className="field">Nombre del día<input className="input" value={day.name} placeholder="Pecho y tríceps" maxLength={120} onChange={(e) => update((d) => { d.name = e.target.value; })} /></label>
            <label className="field">Comentario del día<input className="input" value={day.comment} placeholder="Enfócate en la técnica" maxLength={2000} onChange={(e) => update((d) => { d.comment = e.target.value; })} /></label>
          </div>

          {day.exercises.length === 0 && <div className="empty">Agrega ejercicios desde la biblioteca.</div>}
          {day.exercises.map((ex, i) => {
            const info = exMap.get(ex.exercise_id);
            return (
              <div key={i} className="card stack-sm">
                <div className="row between">
                  <div className="row" style={{ gap: 10, flexWrap: 'nowrap', minWidth: 0 }}>
                    <div style={{ position: 'relative' }}>
                      <span className="muscle-thumb" style={{ width: 96, height: 104 }}><Muscle3D group={info?.muscle_group ?? ''} size={88} /></span>
                      <span className="ex-num">{i + 1}</span>
                    </div>
                    <div style={{ minWidth: 0 }}><strong>{info?.name ?? 'Ejercicio'}</strong><div className="tiny muted">{muscleLabel(info?.muscle_group ?? '')}{info?.equipment ? ` · ${info.equipment}` : ''}{info && !info.active ? ' · oculto en la biblioteca' : ''}</div></div>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <button className="iconbtn" disabled={i === 0} aria-label="Subir" onClick={() => update((d) => { const [x] = d.exercises.splice(i, 1); d.exercises.splice(i - 1, 0, x); })}>↑</button>
                    <button className="iconbtn" disabled={i === day.exercises.length - 1} aria-label="Bajar" onClick={() => update((d) => { const [x] = d.exercises.splice(i, 1); d.exercises.splice(i + 1, 0, x); })}>↓</button>
                    <button className="iconbtn" aria-label="Quitar" onClick={() => update((d) => { d.exercises.splice(i, 1); })}>×</button>
                  </div>
                </div>
                <div className="grid g4" style={{ gap: 8 }}>
                  <label className="field">Series<input className="input sm mono" type="number" min={1} max={20} value={ex.sets} onChange={(e) => update((d) => { d.exercises[i].sets = Math.max(1, Math.min(20, Math.round(Number(e.target.value) || 1))); })} /></label>
                  <label className="field">Repeticiones<input className="input sm mono" value={ex.reps} maxLength={30} placeholder="10-12" onChange={(e) => update((d) => { d.exercises[i].reps = e.target.value; })} /></label>
                  <label className="field">Peso sugerido<input className="input sm mono" value={ex.suggested_weight} maxLength={30} placeholder="20 kg" onChange={(e) => update((d) => { d.exercises[i].suggested_weight = e.target.value; })} /></label>
                  <label className="field">Descanso<input className="input sm mono" value={ex.rest} maxLength={30} placeholder="90 s" onChange={(e) => update((d) => { d.exercises[i].rest = e.target.value; })} /></label>
                </div>
                <input className="input sm" value={ex.comment} maxLength={500} placeholder="Comentario (opcional)" aria-label="Comentario del ejercicio" onChange={(e) => update((d) => { d.exercises[i].comment = e.target.value; })} />
              </div>
            );
          })}

          <div className="card stack-sm">
            <div className="row between">
              <h3>Cardio del día</h3>
              {day.cardio
                ? <button className="btn danger sm" onClick={() => update((d) => { d.cardio = null; })}>Quitar cardio</button>
                : <button className="btn sm" onClick={() => update((d) => { d.cardio = { cardio_type: CARDIO_TYPES[0], duration_min: 20, intensity: 'Moderada', comment: '' }; })}>+ Agregar cardio</button>}
            </div>
            {day.cardio ? (
              <div className="grid g4" style={{ gap: 8 }}>
                <label className="field">Tipo<select className="input sm" value={day.cardio.cardio_type} onChange={(e) => update((d) => { d.cardio!.cardio_type = e.target.value; })}>{CARDIO_TYPES.map((c) => <option key={c}>{c}</option>)}</select></label>
                <label className="field">Minutos<input className="input sm mono" type="number" min={1} max={300} value={day.cardio.duration_min} onChange={(e) => update((d) => { d.cardio!.duration_min = Math.max(1, Math.min(300, Math.round(Number(e.target.value) || 1))); })} /></label>
                <label className="field">Intensidad<select className="input sm" value={day.cardio.intensity} onChange={(e) => update((d) => { d.cardio!.intensity = e.target.value; })}>{INTENSITIES.map((c) => <option key={c}>{c}</option>)}</select></label>
                <label className="field">Comentario<input className="input sm" value={day.cardio.comment} maxLength={500} onChange={(e) => update((d) => { d.cardio!.comment = e.target.value; })} /></label>
              </div>
            ) : <p className="small muted">Opcional. Sin cardio este día.</p>}
          </div>
        </div>

        <aside className="card stack" style={{ position: 'sticky', top: 120 }}>
          <h2>Biblioteca de ejercicios</h2>
          <input className="input sm" placeholder="Buscar ejercicio…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar ejercicio" />
          <select className="input sm" value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Grupo muscular">
            <option value="">Todos los grupos musculares</option>
            {groups.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
          </select>
          <div className="row" style={{ gap: 6 }} role="group" aria-label="Equipo">
            <button className="chip" aria-pressed={!equip} onClick={() => setEquip('')}>Todo</button>
            {equipment.map((e) => <button key={e} className="chip" aria-pressed={equip === e} onClick={() => setEquip(e)}>{e}</button>)}
          </div>
          <p className="tiny dim">{lib.length} ejercicios</p>
          <div className="stack-sm lib-list">
            {lib.map((e) => (
              <button key={e.id} type="button" className="lib-item" title={e.instructions}
                onClick={() => update((d) => { d.exercises.push({ exercise_id: e.id, sets: 3, reps: '12', suggested_weight: '', rest: '60 s', comment: '' }); })}>
                <span className="muscle-thumb" style={{ width: 66, height: 72 }}><Muscle3D group={e.muscle_group} size={60} /></span>
                <div className="grow"><div style={{ fontWeight: 600, fontSize: 14 }}>{e.name}</div><div className="tiny dim">{muscleLabel(e.muscle_group)}{e.equipment ? ` · ${e.equipment}` : ''}</div></div>
                <span className="iconbtn" aria-hidden>+</span>
              </button>
            ))}
            {lib.length === 0 && <p className="small muted">Sin resultados.</p>}
          </div>
        </aside>
      </div>
      <style>{`@media (max-width: 900px){ [data-builder]{ grid-template-columns: minmax(0,1fr) !important; } [data-builder] aside{ position: static !important; order: -1; } }`}</style>
    </div>
  );
}
