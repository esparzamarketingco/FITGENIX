import 'server-only';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { createClient } from './supabase/server';
import type { Membership, Profile } from './types';

export const getSession = cache(async () => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const id = auth?.claims?.sub;
  if (!id) return { supabase, user: null, profile: null as Profile | null };
  const user = { id, email: typeof auth.claims.email === 'string' ? auth.claims.email : undefined };
  const { data } = await supabase.from('profiles').select('*').eq('id', user.id).single();
  return { supabase, user, profile: data as Profile | null };
});

/** Estado de membresía calculado por la base de datos (misma regla que usa RLS). */
export const getMembership = cache(async (userId: string): Promise<Membership> => {
  const { supabase } = await getSession();
  const { data, error } = await supabase.rpc('membership_for', { p_user: userId }).maybeSingle();
  if (error || !data) {
    return { plan_id: null, plan_rank: null, features: [], status: null, has_access: false, reason: 'no_subscription', subscription_id: null, current_period_end: null, grace_until: null, cancel_at_period_end: false };
  }
  return data as Membership;
});

export async function requireUser(next = '/dashboard') {
  const s = await getSession();
  if (!s.user || !s.profile) redirect(`/login?next=${encodeURIComponent(next)}`);
  return { supabase: s.supabase, user: s.user, profile: s.profile };
}

export async function requireAdmin() {
  const s = await requireUser('/admin');
  if (s.profile.role !== 'admin') redirect('/dashboard');
  return s;
}

export function homeFor(profile: Profile | null) {
  if (!profile) return '/login';
  return profile.role === 'admin' ? '/admin' : '/dashboard';
}
