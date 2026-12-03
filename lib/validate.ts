// Validación de lo que envían los constructores del coach antes de guardarlo (sin dependencias: se prueba con node --test).
import { CARDIO_TYPES, FOOD_CATEGORIES, INTENSITIES } from './types.ts';
import type { MealDraft, RoutineDayDraft } from './types.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: unknown): s is string => typeof s === 'string' && UUID.test(s);

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export function cleanMeals(input: unknown): MealDraft[] {
  if (!Array.isArray(input) || input.length > 12) throw new Error('Máximo 12 comidas por plan.');
  return input.map((m, i) => {
    const items = Array.isArray(m?.items) ? m.items : [];
    if (items.length > 40) throw new Error('Demasiados alimentos en una comida (máximo 40).');
    return {
      name: str(m?.name, 120) || `Comida ${i + 1}`,
      time: str(m?.time, 20),
      comment: str(m?.comment, 2000),
      items: items.map((it: any) => {
        const q = Number(it?.quantity);
        if (!isUuid(it?.food_id)) throw new Error('Alimento inválido.');
        if (!Number.isFinite(q) || q <= 0 || q > 5000) throw new Error('Revisa las cantidades: deben ser mayores que 0.');
        return { food_id: it.food_id, quantity: Math.round(q * 10) / 10, comment: str(it?.comment, 500) };
      }),
    };
  });
}

export function cleanDays(input: unknown, daysPerWeek: number): RoutineDayDraft[] {
  if (!Number.isInteger(daysPerWeek) || daysPerWeek < 2 || daysPerWeek > 7) throw new Error('Elige de 2 a 7 días por semana.');
  if (!Array.isArray(input)) throw new Error('Formato inválido.');
  return input.slice(0, daysPerWeek).map((d, i) => {
    const exercises = Array.isArray(d?.exercises) ? d.exercises : [];
    if (exercises.length > 30) throw new Error('Demasiados ejercicios en un día (máximo 30).');
    const c = d?.cardio;
    let cardio = null;
    if (c && typeof c === 'object') {
      const dur = Number(c.duration_min);
      if (!(CARDIO_TYPES as readonly string[]).includes(c.cardio_type)) throw new Error('Tipo de cardio inválido.');
      if (!Number.isInteger(dur) || dur < 1 || dur > 300) throw new Error('Duración de cardio: 1 a 300 minutos.');
      const intensity = (INTENSITIES as readonly string[]).includes(c.intensity) ? c.intensity : 'Moderada';
      cardio = { cardio_type: c.cardio_type, duration_min: dur, intensity, comment: str(c.comment, 500) };
    }
    return {
      day_number: i + 1,
      name: str(d?.name, 120),
      comment: str(d?.comment, 2000),
      exercises: exercises.map((e: any) => {
        const sets = Number(e?.sets);
        if (!isUuid(e?.exercise_id)) throw new Error('Ejercicio inválido.');
        if (!Number.isInteger(sets) || sets < 1 || sets > 20) throw new Error('Series: 1 a 20.');
        return {
          exercise_id: e.exercise_id,
          sets,
          reps: str(e?.reps, 30) || '12',
          suggested_weight: str(e?.suggested_weight, 30),
          rest: str(e?.rest, 30) || '60 s',
          comment: str(e?.comment, 500),
        };
      }),
      cardio,
    };
  });
}

export type FoodInput = { name: string; category: string; kcal: number; protein: number; carbs: number; fat: number; fiber: number; unit_grams: number | null; unit_label: string | null };

/** Alimento nuevo que agrega el coach (valores por 100 g). */
export function cleanFood(raw: Record<string, unknown>): FoodInput {
  const name = str(raw.name, 200).replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 80) throw new Error('Escribe el nombre del alimento (2 a 80 caracteres).');
  const category = str(raw.category, 40);
  if (!(FOOD_CATEGORIES as readonly string[]).includes(category)) throw new Error('Elige una categoría.');
  const num = (v: unknown, max: number, label: string) => {
    const s = typeof v === 'number' ? String(v) : str(v, 20).replace(',', '.');
    const n = s === '' ? 0 : Number(s);
    if (!Number.isFinite(n) || n < 0 || n > max) throw new Error(`Revisa ${label} (0 a ${max} por 100 g).`);
    return Math.round(n * 10) / 10;
  };
  const kcal = num(raw.kcal, 1000, 'las calorías');
  const protein = num(raw.protein, 100, 'la proteína');
  const carbs = num(raw.carbs, 100, 'los carbohidratos');
  const fat = num(raw.fat, 100, 'las grasas');
  const fiber = num(raw.fiber, 100, 'la fibra');
  if (protein + carbs + fat + fiber > 100.5) throw new Error('Proteína, carbohidratos, grasas y fibra no pueden sumar más de 100 g por cada 100 g.');
  const unitRaw = typeof raw.unit_grams === 'number' ? String(raw.unit_grams) : str(raw.unit_grams, 20).replace(',', '.');
  let unit_grams: number | null = null;
  if (unitRaw) {
    unit_grams = Number(unitRaw);
    if (!Number.isFinite(unit_grams) || unit_grams <= 0 || unit_grams > 2000) throw new Error('Gramos por pieza: de 1 a 2000.');
  }
  const unit_label = unit_grams ? str(raw.unit_label, 30) || 'pieza' : null;
  return { name, category, kcal, protein, carbs, fat, fiber, unit_grams, unit_label };
}

export type NewClientInput = { first_name: string; last_name: string; email: string };

/** Cliente que el coach da de alta desde Admin › Clientes. */
export function cleanNewClient(raw: Record<string, unknown>): NewClientInput {
  const name = (v: unknown) => str(v, 200).replace(/\s+/g, ' ');
  const first_name = name(raw.first_name);
  const last_name = name(raw.last_name);
  if (first_name.length < 1 || first_name.length > 60) throw new Error('Escribe el nombre del cliente (máximo 60 caracteres).');
  if (last_name.length > 60) throw new Error('El apellido admite máximo 60 caracteres.');
  const email = str(raw.email, 320).toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new Error('Escribe un correo válido.');
  return { first_name, last_name, email };
}
