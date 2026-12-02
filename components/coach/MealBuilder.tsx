'use client';
import { useMemo, useState, useTransition } from 'react';
import { createFood, saveMealPlan } from '@/app/admin/plan-actions';
import { macroSplit, macrosFor, mealTotals, round1, sumMacros } from '@/lib/nutrition';
import { Food3D } from '@/components/plans/Food3D';
import { FOOD_CATEGORIES, type Food, type MealDraft } from '@/lib/types';

type Msg = { kind: 'ok' | 'bad'; text: string } | null;

export function MealBuilder({ clientId, foods: initialFoods, initial }: {
  clientId: string;
  foods: Food[];
  initial: { title: string; notes: string; meals: MealDraft[]; status: string | null };
}) {
  const [foods, setFoods] = useState(initialFoods);
  const [title, setTitle] = useState(initial.title);
  const [notes, setNotes] = useState(initial.notes);
  const [meals, setMeals] = useState<MealDraft[]>(initial.meals.length ? initial.meals : [{ name: 'Desayuno', time: '07:30', comment: '', items: [] }]);
  const [target, setTarget] = useState(0);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string>('');
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, start] = useTransition();
  const [newFood, setNewFood] = useState(false);

  const foodMap = useMemo(() => new Map(foods.map((f) => [f.id, f])), [foods]);
  const filtered = foods.filter((f) => (!cat || f.category === cat) && f.name.toLowerCase().includes(q.trim().toLowerCase()));
  const totals = meals.map((m) => mealTotals(m.items, foodMap));
  const day = sumMacros(totals);
  const split = macroSplit(day);

  function update(fn: (m: MealDraft[]) => MealDraft[]) {
    setMeals((prev) => fn(structuredClone(prev)));
    setDirty(true);
    setMsg(null);
  }
  function addFood(f: Food) {
    const t = Math.min(target, meals.length - 1);
    update((ms) => {
      ms[t].items.push({ food_id: f.id, quantity: f.unit_grams ? 1 : 100, comment: '' });
      return ms;
    });
  }
  function move(i: number, d: -1 | 1) {
    update((ms) => { const [m] = ms.splice(i, 1); ms.splice(i + d, 0, m); return ms; });
    if (target === i) setTarget(i + d);
  }
  function save() {
    start(async () => {
      const r = await saveMealPlan(clientId, { title, notes, meals });
      setMsg(r.ok ? { kind: 'ok', text: r.message ?? 'Guardado.' } : { kind: 'bad', text: r.error });
      if (r.ok) setDirty(false);
    });
  }

  return (
    <div className="stack">
      <div className="card lime" style={{ position: 'sticky', top: 8, zIndex: 20 }}>
        <div className="row between">
          <div className="row" style={{ gap: 18 }}>
            <div className="stat"><span className="v lime-text" style={{ fontSize: 28 }}>{Math.round(day.kcal)}</span><span className="l">kcal / día</span></div>
            <div className="stat"><span className="v" style={{ fontSize: 22 }}>{round1(day.protein)} g</span><span className="l">Proteína {split.protein}%</span></div>
            <div className="stat"><span className="v" style={{ fontSize: 22 }}>{round1(day.carbs)} g</span><span className="l">Carbohidratos {split.carbs}%</span></div>
            <div className="stat"><span className="v" style={{ fontSize: 22 }}>{round1(day.fat)} g</span><span className="l">Grasas {split.fat}%</span></div>
          </div>
          <div className="row" style={{ gap: 8 }}>
            {initial.status === 'published' && <span className="chip ok">Publicado</span>}
            {dirty && <span className="chip warn">Cambios sin guardar</span>}
            <button className="btn primary" onClick={save} disabled={pending}>{pending ? 'Guardando…' : 'Guardar plan'}</button>
          </div>
        </div>
        {msg && <p className={`alert ${msg.kind}`} style={{ marginTop: 12 }} role="status">{msg.text}</p>}
      </div>

      <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 320px) minmax(0, 1fr)', alignItems: 'start' }} data-builder>
        <aside className="card stack" style={{ position: 'sticky', top: 120 }}>
          <div className="card-head" style={{ marginBottom: 0 }}>
            <h2>Biblioteca de alimentos</h2>
            <button className="btn ghost sm" onClick={() => setNewFood((v) => !v)}>{newFood ? 'Cerrar' : '+ Nuevo'}</button>
          </div>
          {newFood && <NewFoodForm onCreated={(f) => { setFoods((fs) => [...fs, f].sort((a, b) => a.name.localeCompare(b.name))); setNewFood(false); }} />}
          <input className="input sm" placeholder="Buscar alimento…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar alimento" />
          <div className="row" style={{ gap: 6 }}>
            <button className="chip" aria-pressed={!cat} onClick={() => setCat('')}>Todos</button>
            {FOOD_CATEGORIES.map((c) => <button key={c} className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>)}
          </div>
          <p className="tiny muted">Se agrega a: <b className="lime-text">{meals[target]?.name || `Comida ${target + 1}`}</b></p>
          <div className="stack-sm lib-list">
            {filtered.map((f) => (
              <button key={f.id} type="button" className="lib-item" onClick={() => addFood(f)}>
                <Food3D food={f} size={42} />
                <div className="grow">
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{f.name}</div>
                  <div className="tiny dim mono">{Math.round(f.kcal)} kcal · P{f.protein} C{f.carbs} G{f.fat} /100 g{f.unit_grams ? ` · 1 ${f.unit_label} = ${f.unit_grams} g` : ''}</div>
                </div>
                <span className="iconbtn" aria-hidden>+</span>
              </button>
            ))}
            {filtered.length === 0 && <p className="small muted">Sin resultados.</p>}
          </div>
        </aside>

        <div className="stack">
          <div className="card grid g2">
            <label className="field">Nombre del plan<input className="input" value={title} onChange={(e) => { setTitle(e.target.value); setDirty(true); }} maxLength={120} /></label>
            <label className="field">Indicaciones generales<input className="input" value={notes} onChange={(e) => { setNotes(e.target.value); setDirty(true); }} maxLength={4000} placeholder="Agua: 3 L al día…" /></label>
          </div>

          {meals.map((m, i) => (
            <div key={i} className={`card stack ${target === i ? 'lime' : ''}`} onClick={() => setTarget(i)}>
              <div className="row between">
                <div className="row grow" style={{ gap: 8 }}>
                  <span className="eyebrow">Comida {i + 1}</span>
                  <input className="input sm" style={{ maxWidth: 220 }} value={m.name} aria-label="Nombre de la comida"
                    onChange={(e) => update((ms) => { ms[i].name = e.target.value; return ms; })} />
                  <input className="input sm" style={{ maxWidth: 136 }} type="time" value={m.time} aria-label="Hora"
                    onChange={(e) => update((ms) => { ms[i].time = e.target.value; return ms; })} />
                </div>
                <div className="row" style={{ gap: 6 }}>
                  <button className="iconbtn" disabled={i === 0} onClick={(e) => { e.stopPropagation(); move(i, -1); }} aria-label="Subir comida">↑</button>
                  <button className="iconbtn" disabled={i === meals.length - 1} onClick={(e) => { e.stopPropagation(); move(i, 1); }} aria-label="Bajar comida">↓</button>
                  <button className="btn danger sm" onClick={(e) => {
                    e.stopPropagation();
                    if (confirm(`¿Eliminar "${m.name || `Comida ${i + 1}`}"?`)) { update((ms) => { ms.splice(i, 1); return ms; }); setTarget(0); }
                  }}>Eliminar</button>
                </div>
              </div>

              {m.items.length === 0 ? (
                <p className="empty small">Selecciona esta comida y agrega alimentos desde la biblioteca.</p>
              ) : (
                <div className="table-wrap">
                  <table className="t">
                    <thead><tr><th>Alimento</th><th>Cantidad</th><th className="r">Kcal</th><th className="r">P</th><th className="r">C</th><th className="r">G</th><th /></tr></thead>
                    <tbody>
                      {m.items.map((it, j) => {
                        const f = foodMap.get(it.food_id);
                        if (!f) return null;
                        const mm = macrosFor(f, it.quantity);
                        return (
                          <tr key={j}>
                            <td style={{ minWidth: 150 }}>
                              <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}><Food3D food={f} size={34} /><div style={{ fontWeight: 600 }}>{f.name}</div></div>
                              <input className="input sm" style={{ marginTop: 4, height: 28, fontSize: 12 }} placeholder="Nota (opcional)" value={it.comment}
                                onChange={(e) => update((ms) => { ms[i].items[j].comment = e.target.value; return ms; })} />
                            </td>
                            <td style={{ minWidth: 120 }}>
                              <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                                <input className="input sm mono" style={{ width: 76 }} type="number" min={0.1} step={f.unit_grams ? 0.5 : 5} value={it.quantity}
                                  aria-label={`Cantidad de ${f.name}`}
                                  onChange={(e) => update((ms) => { ms[i].items[j].quantity = Number(e.target.value); return ms; })} />
                                <span className="tiny muted">{f.unit_grams ? f.unit_label ?? 'pzas' : 'g'}</span>
                              </div>
                            </td>
                            <td className="r mono">{Math.round(mm.kcal)}</td>
                            <td className="r mono">{round1(mm.protein)}</td>
                            <td className="r mono">{round1(mm.carbs)}</td>
                            <td className="r mono">{round1(mm.fat)}</td>
                            <td className="r"><button className="iconbtn" aria-label={`Quitar ${f.name}`} onClick={(e) => { e.stopPropagation(); update((ms) => { ms[i].items.splice(j, 1); return ms; }); }}>×</button></td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot><tr><td colSpan={2}>Total comida</td><td className="r mono">{Math.round(totals[i].kcal)}</td><td className="r mono">{round1(totals[i].protein)}</td><td className="r mono">{round1(totals[i].carbs)}</td><td className="r mono">{round1(totals[i].fat)}</td><td /></tr></tfoot>
                  </table>
                </div>
              )}
              <label className="field">Comentario de la comida
                <textarea className="input" rows={2} value={m.comment} placeholder="Ej. Puedes cambiar la avena por pan integral."
                  onChange={(e) => update((ms) => { ms[i].comment = e.target.value; return ms; })} />
              </label>
            </div>
          ))}

          <button className="btn xl block" style={{ borderStyle: 'dashed' }} disabled={meals.length >= 12}
            onClick={() => { update((ms) => [...ms, { name: `Comida ${ms.length + 1}`, time: '', comment: '', items: [] }]); setTarget(meals.length); }}>
            + AGREGAR COMIDA {meals.length + 1}
          </button>
        </div>
      </div>
      <style>{`@media (max-width: 900px){ [data-builder]{ grid-template-columns: minmax(0,1fr) !important; } [data-builder] aside{ position: static !important; } }`}</style>
    </div>
  );
}

function NewFoodForm({ onCreated }: { onCreated: (f: Food) => void }) {
  const [err, setErr] = useState('');
  const [pending, start] = useTransition();
  const [byUnit, setByUnit] = useState(false);
  return (
    <form className="stack-sm" style={{ background: 'var(--panel)', padding: 12, borderRadius: 12, border: '1px solid var(--line)' }}
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const n = (k: string) => Number(String(f.get(k) ?? '').replace(',', '.') || 0);
        start(async () => {
          const r = await createFood({
            name: String(f.get('name') ?? ''), category: String(f.get('category') ?? ''),
            kcal: n('kcal'), protein: n('protein'), carbs: n('carbs'), fat: n('fat'), fiber: n('fiber'),
            unit_grams: byUnit ? n('unit_grams') : null, unit_label: byUnit ? String(f.get('unit_label') || 'pieza') : null,
          });
          if (r.ok && r.data) onCreated(r.data); else if (!r.ok) setErr(r.error);
        });
      }}>
      <input className="input sm" name="name" placeholder="Nombre" required />
      <select className="input sm" name="category" required defaultValue="">
        <option value="" disabled>Categoría</option>
        {FOOD_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
      </select>
      <p className="tiny muted">Valores por 100 g</p>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(5, minmax(0,1fr))', gap: 6 }}>
        {[['kcal', 'Kcal'], ['protein', 'P'], ['carbs', 'C'], ['fat', 'G'], ['fiber', 'Fibra']].map(([k, l]) => (
          <input key={k} className="input sm mono" name={k} placeholder={l} inputMode="decimal" aria-label={l} required={k !== 'fiber'} />
        ))}
      </div>
      <label className="check small"><input type="checkbox" checked={byUnit} onChange={(e) => setByUnit(e.target.checked)} /> Se mide por unidad (pieza, rebanada…)</label>
      {byUnit && (
        <div className="grid g2" style={{ gap: 6 }}>
          <input className="input sm" name="unit_label" placeholder="pieza" />
          <input className="input sm mono" name="unit_grams" placeholder="g por unidad" inputMode="decimal" required />
        </div>
      )}
      {err && <p className="tiny" style={{ color: 'var(--bad)' }}>{err}</p>}
      <button className="btn primary sm" disabled={pending}>{pending ? 'Creando…' : 'Crear alimento'}</button>
    </form>
  );
}
