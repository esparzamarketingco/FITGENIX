'use client';
import { useState, useTransition } from 'react';
import { publishPlans } from '@/app/admin/plan-actions';

export function PublishPanel({ clientId, hasMeal, hasRoutine }: { clientId: string; hasMeal: boolean; hasRoutine: boolean }) {
  const [meal, setMeal] = useState(hasMeal);
  const [routine, setRoutine] = useState(hasRoutine);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="card lime stack" style={{ alignItems: 'stretch' }}>
      <div className="row" style={{ gap: 18 }}>
        <label className="check"><input type="checkbox" checked={meal} disabled={!hasMeal} onChange={(e) => setMeal(e.target.checked)} /> Plan alimenticio</label>
        <label className="check"><input type="checkbox" checked={routine} disabled={!hasRoutine} onChange={(e) => setRoutine(e.target.checked)} /> Rutina de entrenamiento</label>
      </div>
      <button className="btn primary xl block" disabled={pending || (!meal && !routine)}
        onClick={() => start(async () => {
          const r = await publishPlans(clientId, { meal, routine });
          setMsg(r.ok ? { kind: 'ok', text: r.message ?? 'Publicado.' } : { kind: 'bad', text: r.error });
        })}>
        {pending ? 'PUBLICANDO…' : 'PUBLICAR Y ENVIAR PLAN AL CLIENTE'}
      </button>
      {msg && <p className={`alert ${msg.kind}`} role="status">{msg.text}</p>}
      <p className="tiny muted">Tu cliente lo ve en su app y recibe un aviso. Si vuelves a publicar después de editar, se le avisa que su plan se actualizó. El plan alimenticio lo ven los planes PRO y ELITE; la rutina, todos los planes.</p>
    </div>
  );
}
