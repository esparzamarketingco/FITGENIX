'use server';
// Acciones del coach para armar el plan alimenticio y la rutina de cada cliente.
// Usan la sesión del administrador y funciones de la base de datos que revisan que sea admin y dejan registro,
// así que no necesitan la llave de servicio.
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import type { Food } from '@/lib/types';
import { cleanDays, cleanFood, cleanMeals, isUuid } from '@/lib/validate';

type Result<T = undefined> = { ok: true; data?: T; message?: string } | { ok: false; error: string };

const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Ocurrió un error inesperado.');

function refresh(clientId: string) {
  revalidatePath(`/admin/clients/${clientId}`, 'layout');
  revalidatePath('/dashboard/nutricion');
  revalidatePath('/dashboard/entrenamiento');
}

export async function saveMealPlan(clientId: string, payload: { title: string; notes: string; meals: unknown }): Promise<Result> {
  const { supabase } = await requireAdmin();
  try {
    if (!isUuid(clientId)) throw new Error('Cliente inválido.');
    const meals = cleanMeals(payload.meals);
    const { error } = await supabase.rpc('save_meal_plan', {
      p_client: clientId,
      p_title: String(payload.title ?? '').slice(0, 120),
      p_notes: String(payload.notes ?? '').slice(0, 4000),
      p_meals: meals,
    });
    if (error) throw new Error('No se pudo guardar el plan. Intenta de nuevo.');
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
  refresh(clientId);
  return { ok: true, message: 'Plan alimenticio guardado. Cuando esté listo, publícalo en la pestaña Publicar.' };
}

export async function saveRoutine(clientId: string, payload: { days_per_week: number; notes: string; days: unknown }): Promise<Result> {
  const { supabase } = await requireAdmin();
  try {
    if (!isUuid(clientId)) throw new Error('Cliente inválido.');
    const dpw = Number(payload.days_per_week);
    const days = cleanDays(payload.days, dpw);
    const { error } = await supabase.rpc('save_routine', {
      p_client: clientId,
      p_days_per_week: dpw,
      p_notes: String(payload.notes ?? '').slice(0, 4000),
      p_days: days,
    });
    if (error) throw new Error('No se pudo guardar la rutina. Intenta de nuevo.');
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
  refresh(clientId);
  return { ok: true, message: 'Rutina guardada. Cuando esté lista, publícala en la pestaña Publicar.' };
}

export async function createFood(input: Record<string, unknown>): Promise<Result<Food>> {
  const { supabase } = await requireAdmin();
  try {
    const f = cleanFood(input);
    const { data: id, error } = await supabase.rpc('coach_create_food', {
      p_name: f.name, p_category: f.category, p_kcal: f.kcal, p_protein: f.protein, p_carbs: f.carbs,
      p_fat: f.fat, p_fiber: f.fiber, p_unit_grams: f.unit_grams, p_unit_label: f.unit_label,
    });
    if (error) throw new Error(/duplicate|unique/i.test(error.message) ? 'Ya existe un alimento con ese nombre.' : 'No se pudo crear el alimento.');
    const { data } = await supabase.from('foods').select('*').eq('id', id as string).single();
    if (!data) throw new Error('No se pudo crear el alimento.');
    return { ok: true, data: data as Food };
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
}

export async function publishPlans(clientId: string, opts: { meal: boolean; routine: boolean }): Promise<Result> {
  const { supabase } = await requireAdmin();
  if (!isUuid(clientId)) return { ok: false, error: 'Cliente inválido.' };
  if (!opts.meal && !opts.routine) return { ok: false, error: 'Elige qué quieres publicar.' };
  const [{ data: client }, { data: mem }] = await Promise.all([
    supabase.from('profiles').select('first_name').eq('id', clientId).single(),
    supabase.rpc('membership_for', { p_user: clientId }).maybeSingle(),
  ]);
  const { error } = await supabase.rpc('publish_plans', { p_client: clientId, p_meal: !!opts.meal, p_routine: !!opts.routine });
  if (error) return { ok: false, error: /Primero guarda/.test(error.message) ? error.message.replace(/^.*?(Primero guarda[^.]*).*$/, '$1.') : 'No se pudo publicar.' };
  refresh(clientId);
  const name = client?.first_name || 'Tu cliente';
  const m = mem as { has_access: boolean; features: string[] } | null;
  const notes: string[] = [];
  if (!m?.has_access) notes.push(`${name} no tiene una membresía activa: lo verá en cuanto la active.`);
  else {
    if (opts.meal && !m.features.includes('nutrition')) notes.push(`Su plan actual no incluye nutrición (es de PRO en adelante): no verá el plan alimenticio hasta que suba de plan.`);
    if (opts.routine && !m.features.includes('workouts')) notes.push('Su plan actual no incluye rutinas.');
  }
  return { ok: true, message: [`Publicado. ${name} ya lo puede ver en su app y recibió un aviso.`, ...notes].join(' ') };
}
