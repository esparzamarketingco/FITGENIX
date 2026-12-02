import { RoutineBuilder } from '@/components/coach/RoutineBuilder';
import { requireAdmin } from '@/lib/auth';
import { loadRoutine } from '@/lib/plans';
import type { Exercise } from '@/lib/types';

export const metadata = { title: 'Rutina' };
export const dynamic = 'force-dynamic';

export default async function RoutineBuilderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireAdmin();
  const [{ data: exercises }, routine] = await Promise.all([
    supabase.from('exercises').select('*').order('muscle_group').order('position').order('name'),
    loadRoutine(supabase, id),
  ]);
  const initial = {
    days_per_week: routine?.days_per_week ?? 4,
    notes: routine?.notes ?? '',
    status: routine?.status ?? null,
    days: (routine?.days ?? []).map((d) => ({
      day_number: d.day_number, name: d.name, comment: d.comment,
      exercises: d.exercises.map((e) => ({ exercise_id: e.exercise.id, sets: e.sets, reps: e.reps, suggested_weight: e.suggested_weight, rest: e.rest, comment: e.comment })),
      cardio: d.cardio[0] ? { ...d.cardio[0] } : null,
    })),
  };
  return <RoutineBuilder key={routine?.updated_at ?? 'new'} clientId={id} exercises={(exercises ?? []) as Exercise[]} initial={initial} />;
}
