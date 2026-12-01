import 'server-only';
import { createClient } from './supabase/server';
import type { Plan } from './types';

/** Planes visibles para la página de precios (RLS: solo activos). */
export async function getPublicPlans() {
  const supabase = await createClient();
  const { data } = await supabase.from('membership_plans').select('*').eq('active', true).order('rank');
  return (data ?? []) as Plan[];
}
