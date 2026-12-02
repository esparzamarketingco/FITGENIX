import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Exercise, Food } from './types';

export type MealPlanFull = {
  id: string; title: string; notes: string; status: 'draft' | 'published'; published_at: string | null; updated_at: string;
  meals: { id: string; position: number; name: string; time: string; comment: string;
    items: { id: string; quantity: number; comment: string; position: number; food: Food }[] }[];
};

export type RoutineFull = {
  id: string; days_per_week: number; notes: string; status: 'draft' | 'published'; published_at: string | null; updated_at: string;
  days: { id: string; day_number: number; name: string; comment: string;
    exercises: { id: string; position: number; sets: number; reps: string; suggested_weight: string; rest: string; comment: string; exercise: Exercise }[];
    cardio: { cardio_type: string; duration_min: number; intensity: string; comment: string }[] }[];
};

/** Último plan alimenticio del cliente. RLS decide qué puede ver quien consulta (el cliente solo lo publicado). */
export async function loadMealPlan(supabase: SupabaseClient, clientId: string): Promise<MealPlanFull | null> {
  const { data } = await supabase
    .from('meal_plans')
    .select('id,title,notes,status,published_at,updated_at, meals(id,position,name,time,comment, items:meal_items(id,quantity,comment,position, food:foods(*)))')
    .eq('client_id', clientId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  const plan = data as unknown as MealPlanFull;
  plan.meals.sort((a, b) => a.position - b.position);
  plan.meals.forEach((m) => {
    m.items = m.items.filter((it) => it.food).sort((a, b) => a.position - b.position);
  });
  return plan;
}

export async function loadRoutine(supabase: SupabaseClient, clientId: string): Promise<RoutineFull | null> {
  const { data } = await supabase
    .from('routines')
    .select('id,days_per_week,notes,status,published_at,updated_at, days:routine_days(id,day_number,name,comment, exercises:routine_exercises(id,position,sets,reps,suggested_weight,rest,comment, exercise:exercises(*)), cardio:cardio_sessions(cardio_type,duration_min,intensity,comment))')
    .eq('client_id', clientId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  const r = data as unknown as RoutineFull;
  r.days.sort((a, b) => a.day_number - b.day_number);
  r.days.forEach((d) => {
    d.exercises = d.exercises.filter((e) => e.exercise).sort((a, b) => a.position - b.position);
  });
  return r;
}
