import { macroSplit, macrosFor, quantityLabel, round1, sumMacros } from '@/lib/nutrition';
import type { MealPlanFull } from '@/lib/plans';
import { Food3D } from './Food3D';

export function MealPlanView({ plan }: { plan: MealPlanFull }) {
  const meals = plan.meals.map((m) => {
    const rows = m.items.map((it) => ({ ...it, macros: macrosFor(it.food, Number(it.quantity)) }));
    return { ...m, rows, total: sumMacros(rows.map((r) => r.macros)) };
  });
  const day = sumMacros(meals.map((m) => m.total));
  const split = macroSplit(day);
  return (
    <div className="stack">
      <div className="card lime stack">
        <div className="card-head" style={{ marginBottom: 0 }}><h2>Total diario</h2><span className="chip lime mono">{Math.round(day.kcal)} kcal</span></div>
        <div className="macros">
          <div className="macro"><div className="v lime-text">{Math.round(day.kcal)}</div><div className="l">Calorías</div></div>
          <div className="macro"><div className="v">{round1(day.protein)}<small className="small"> g</small></div><div className="l">Proteína · {split.protein}%</div></div>
          <div className="macro"><div className="v">{round1(day.carbs)}<small className="small"> g</small></div><div className="l">Carbohidratos · {split.carbs}%</div></div>
          <div className="macro"><div className="v">{round1(day.fat)}<small className="small"> g</small></div><div className="l">Grasas · {split.fat}%</div></div>
        </div>
        <div className="bar" aria-hidden>
          <span style={{ width: `${split.protein}%`, background: 'var(--lime)' }} />
          <span style={{ width: `${split.carbs}%`, background: 'var(--info)' }} />
          <span style={{ width: `${split.fat}%`, background: 'var(--ok)' }} />
        </div>
        {plan.notes && <p className="muted small" style={{ whiteSpace: 'pre-wrap' }}>{plan.notes}</p>}
      </div>
      {meals.length === 0 && <div className="empty">Este plan aún no tiene comidas.</div>}
      {meals.map((m, i) => (
        <div key={m.id} className="card">
          <div className="card-head">
            <div><p className="eyebrow">Comida {i + 1}{m.time ? ` · ${m.time}` : ''}</p><h3 style={{ marginTop: 4 }}>{m.name}</h3></div>
            <span className="chip mono">{Math.round(m.total.kcal)} kcal · P {round1(m.total.protein)} · C {round1(m.total.carbs)} · G {round1(m.total.fat)}</span>
          </div>
          <div className="table-wrap">
            <table className="t">
              <thead><tr><th>Alimento</th><th>Cantidad</th><th className="r">Kcal</th><th className="r">P</th><th className="r">C</th><th className="r">G</th></tr></thead>
              <tbody>
                {m.rows.map((r) => (
                  <tr key={r.id}>
                    <td><div className="row" style={{ gap: 10, flexWrap: 'nowrap' }}><Food3D food={r.food} size={54} /><div><div style={{ fontWeight: 600 }}>{r.food.name}</div>{r.comment && <div className="tiny muted">{r.comment}</div>}</div></div></td>
                    <td className="muted small">{quantityLabel(r.food, Number(r.quantity))}</td>
                    <td className="r mono">{Math.round(r.macros.kcal)}</td>
                    <td className="r mono">{round1(r.macros.protein)}</td>
                    <td className="r mono">{round1(r.macros.carbs)}</td>
                    <td className="r mono">{round1(r.macros.fat)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {m.comment && <p className="alert info small" style={{ marginTop: 12, whiteSpace: 'pre-wrap' }}>💬 {m.comment}</p>}
        </div>
      ))}
    </div>
  );
}
