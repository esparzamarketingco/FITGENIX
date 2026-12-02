import { MealBuilder } from '@/components/coach/MealBuilder';
import { requireAdmin } from '@/lib/auth';
import { loadMealPlan } from '@/lib/plans';
import type { Food } from '@/lib/types';

export const metadata = { title: 'Plan alimenticio' };
export const dynamic = 'force-dynamic';

export default async function NutritionBuilderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireAdmin();
  const [{ data: foods }, plan] = await Promise.all([
    supabase.from('foods').select('*').order('name'),
    loadMealPlan(supabase, id),
  ]);
  const initial = {
    title: plan?.title ?? 'Plan alimenticio',
    notes: plan?.notes ?? '',
    status: plan?.status ?? null,
    meals: (plan?.meals ?? []).map((m) => ({
      name: m.name, time: m.time, comment: m.comment,
      items: m.items.map((it) => ({ food_id: it.food.id, quantity: Number(it.quantity), comment: it.comment })),
    })),
  };
  return <MealBuilder key={plan?.updated_at ?? 'new'} clientId={id} foods={(foods ?? []) as Food[]} initial={initial} />;
}
