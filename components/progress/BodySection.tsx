'use client';
import { useState, useTransition } from 'react';
import { deleteBodyLog, saveBodyLog, type ActionResult } from '@/app/dashboard/progreso/actions';
import { METRICS, change, fmt, series, shortDate, signed, type BodyLog, type MetricKey } from '@/lib/progress';
import { LineChart } from './LineChart';

export function BodySection({ logs, canLog, today, readOnly }: { logs: BodyLog[]; canLog: boolean; today: string | null; readOnly: boolean }) {
  const available = METRICS.filter((m) => logs.some((l) => l[m.key] != null));
  const [metric, setMetric] = useState<MetricKey>(available[0]?.key ?? 'weight_lb');
  const m = METRICS.find((x) => x.key === metric)!;
  const points = series(logs, metric);
  const c = change(logs, metric);

  return (
    <section className="stack" aria-labelledby="body-h">
      <div className="card stack">
        <div className="card-head" style={{ marginBottom: 0 }}>
          <div><p className="eyebrow">Peso y medidas</p><h2 id="body-h" style={{ marginTop: 4 }}>{m.label}{c ? ` · ${fmt(c.last.value)} ${m.unit}` : ''}</h2></div>
          {c && c.count > 1 && (
            <span className={`chip ${c.diff === 0 ? '' : 'lime'}`}>{signed(c.diff)} {m.unit} desde {shortDate(c.first.date)}</span>
          )}
        </div>
        {available.length > 1 && (
          <div className="row" style={{ gap: 6 }} role="group" aria-label="Medida que ves en la gráfica">
            {available.map((x) => <button key={x.key} type="button" className="chip" aria-pressed={x.key === metric} onClick={() => setMetric(x.key)}>{x.label}</button>)}
          </div>
        )}
        {points.length ? (
          <>
            <LineChart points={points} unit={m.unit} label={m.label} />
            {points.length === 1 && <p className="tiny muted">Con tu siguiente registro verás la línea de tu avance.</p>}
          </>
        ) : (
          <div className="empty">{readOnly ? 'Este cliente aún no registra su peso ni sus medidas.' : 'Aún no hay registros. Anota tu peso de hoy para empezar tu gráfica.'}</div>
        )}
      </div>

      {!readOnly && (canLog ? <BodyForm today={today} /> : (
        <div className="card lime"><p className="small">El registro de peso y medidas viene incluido en todos los planes. Activa tu membresía para seguir anotando tu progreso. Tu historial se conserva.</p></div>
      ))}

      {logs.length > 0 && <History logs={logs} readOnly={readOnly} />}
    </section>
  );
}

function BodyForm({ today }: { today: string | null }) {
  const [state, setState] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();
  const [more, setMore] = useState(false);
  // onSubmit (no action=) para que un error no borre lo que el cliente escribió.
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    start(async () => {
      const r = await saveBodyLog(null, fd);
      setState(r);
      if (r.ok) form.reset();
    });
  }
  return (
    <form onSubmit={submit} className="card stack" onChange={() => state && setState(null)}>
      <div className="card-head" style={{ marginBottom: 0 }}><h3>Anotar mi progreso</h3><span className="tiny muted">Libras (lb) y pulgadas (in)</span></div>
      <div className="grid g3">
        <label className="field">Fecha<input className="input" type="date" name="logged_on" defaultValue={today ?? ''} max={today ?? undefined} required /></label>
        <label className="field">Peso (lb)<input className="input" name="weight_lb" inputMode="decimal" placeholder="Ej. 182.5" autoComplete="off" /></label>
        <label className="field">Cintura (in)<input className="input" name="waist_in" inputMode="decimal" placeholder="Ej. 34" autoComplete="off" /></label>
      </div>
      {more ? (
        <div className="grid g3">
          <label className="field">Cadera (in)<input className="input" name="hip_in" inputMode="decimal" autoComplete="off" /></label>
          <label className="field">Pecho (in)<input className="input" name="chest_in" inputMode="decimal" autoComplete="off" /></label>
          <label className="field">Brazo (in)<input className="input" name="arm_in" inputMode="decimal" autoComplete="off" /></label>
          <label className="field">Muslo (in)<input className="input" name="thigh_in" inputMode="decimal" autoComplete="off" /></label>
          <label className="field" style={{ gridColumn: 'span 2' }}>Nota (opcional)<input className="input" name="note" maxLength={500} placeholder="Ej. en ayunas" /></label>
        </div>
      ) : (
        <button type="button" className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => setMore(true)}>+ Más medidas (cadera, pecho, brazo, muslo)</button>
      )}
      {state && !state.ok && <p className="alert bad" role="alert">{state.error}</p>}
      {state?.ok && <p className="alert ok" role="status">{state.message}</p>}
      <div className="row"><button className="btn primary" disabled={pending || !today}>{pending ? 'Guardando…' : 'Guardar'}</button></div>
    </form>
  );
}

function History({ logs, readOnly }: { logs: BodyLog[]; readOnly: boolean }) {
  const [all, setAll] = useState(false);
  const cols = METRICS.filter((m) => logs.some((l) => l[m.key] != null));
  const shown = all ? logs : logs.slice(0, 8);
  return (
    <div className="card">
      <div className="card-head"><h3>Historial</h3><span className="tiny muted">{logs.length} {logs.length === 1 ? 'registro' : 'registros'}</span></div>
      <div className="table-wrap">
        <table className="t">
          <thead><tr><th>Fecha</th>{cols.map((m) => <th key={m.key} className="r">{m.label} ({m.unit})</th>)}<th>Nota</th>{!readOnly && <th />}</tr></thead>
          <tbody>
            {shown.map((l) => (
              <tr key={l.id}>
                <td style={{ whiteSpace: 'nowrap' }}>{shortDate(l.logged_on, true)}</td>
                {cols.map((m) => <td key={m.key} className="r mono">{l[m.key] == null ? <span className="dim">—</span> : fmt(Number(l[m.key]))}</td>)}
                <td className="small muted">{l.note}</td>
                {!readOnly && <td className="r"><DeleteButton onDelete={() => deleteBodyLog(l.id)} /></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {logs.length > 8 && <button type="button" className="btn ghost sm" style={{ marginTop: 10 }} onClick={() => setAll(!all)}>{all ? 'Ver menos' : `Ver los ${logs.length}`}</button>}
    </div>
  );
}

/** Borrar en dos toques (sin ventanas del navegador). */
export function DeleteButton({ onDelete, label = 'Borrar' }: { onDelete: () => Promise<ActionResult>; label?: string }) {
  const [ask, setAsk] = useState(false);
  const [pending, start] = useTransition();
  const [err, setErr] = useState('');
  if (!ask) return <button type="button" className="btn ghost sm" onClick={() => setAsk(true)}>{label}</button>;
  return (
    <span className="row" style={{ gap: 6, justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
      <button type="button" className="btn danger sm" disabled={pending}
        onClick={() => start(async () => { const r = await onDelete(); if (!r.ok) setErr(r.error); })}>{pending ? 'Borrando…' : '¿Borrar?'}</button>
      <button type="button" className="btn ghost sm" onClick={() => setAsk(false)} aria-label="Cancelar">✕</button>
      {err && <span className="tiny" style={{ color: 'var(--bad)' }}>{err}</span>}
    </span>
  );
}
