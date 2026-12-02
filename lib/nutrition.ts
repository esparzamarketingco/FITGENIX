// Cálculo de macros. Los valores del alimento son por 100 g.
// Si el alimento tiene unit_grams, la cantidad se expresa en unidades (piezas); si no, en gramos.

export type Macros = { kcal: number; protein: number; carbs: number; fat: number; fiber: number };
export type FoodValues = Macros & { unit_grams: number | null };

export const ZERO: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };

export function gramsFor(food: Pick<FoodValues, 'unit_grams'>, quantity: number): number {
  if (!Number.isFinite(quantity) || quantity <= 0) return 0;
  return food.unit_grams ? quantity * Number(food.unit_grams) : quantity;
}

export function macrosFor(food: FoodValues, quantity: number): Macros {
  const f = gramsFor(food, quantity) / 100;
  return {
    kcal: Number(food.kcal) * f,
    protein: Number(food.protein) * f,
    carbs: Number(food.carbs) * f,
    fat: Number(food.fat) * f,
    fiber: Number(food.fiber) * f,
  };
}

export function sumMacros(list: Macros[]): Macros {
  return list.reduce(
    (a, m) => ({ kcal: a.kcal + m.kcal, protein: a.protein + m.protein, carbs: a.carbs + m.carbs, fat: a.fat + m.fat, fiber: a.fiber + m.fiber }),
    { ...ZERO },
  );
}

/** Totales de una comida a partir de sus renglones y del catálogo de alimentos. */
export function mealTotals(items: { food_id: string; quantity: number }[], foods: Map<string, FoodValues>): Macros {
  return sumMacros(items.map((it) => {
    const food = foods.get(it.food_id);
    return food ? macrosFor(food, Number(it.quantity)) : { ...ZERO };
  }));
}

/** Porcentaje de calorías que aporta cada macro (4/4/9 kcal por gramo). */
export function macroSplit(m: Macros): { protein: number; carbs: number; fat: number } {
  const p = m.protein * 4, c = m.carbs * 4, f = m.fat * 9;
  const t = p + c + f;
  if (t <= 0) return { protein: 0, carbs: 0, fat: 0 };
  return { protein: Math.round((p / t) * 100), carbs: Math.round((c / t) * 100), fat: Math.round((f / t) * 100) };
}

export function round1(n: number) {
  return Math.round(n * 10) / 10;
}

export function quantityLabel(food: { unit_grams: number | null; unit_label: string | null }, quantity: number) {
  if (food.unit_grams) {
    const label = food.unit_label || 'pieza';
    return `${round1(quantity)} ${label}${quantity === 1 ? '' : 's'} (${round1(quantity * Number(food.unit_grams))} g)`;
  }
  return `${round1(quantity)} g`;
}
