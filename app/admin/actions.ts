'use server';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { getStripe } from '@/lib/stripe';
import { createAdminClient } from '@/lib/supabase/admin';
import { syncPlanToStripe, syncPortalConfiguration } from '@/lib/billing/catalog';
import { cleanPlanInput } from '@/lib/billing/logic';
import { FEATURE_KEYS } from '@/lib/billing/plans';
import { syncSubscription } from '@/lib/billing/sync';
import { notify } from '@/lib/notify';
import type { Plan } from '@/lib/types';
import type { FormState } from '@/components/ui';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function msg(e: unknown) {
  const m = e instanceof Error ? e.message : String(e);
  return /STRIPE_SECRET_KEY|SUPABASE_SERVICE_ROLE_KEY/.test(m) ? m : `No se pudo completar: ${m.slice(0, 300)}`;
}

/** Toda acción administrativa queda registrada. */
async function audit(actorId: string, action: string, targetUser: string | null, details: Record<string, unknown>) {
  const db = createAdminClient();
  const { error } = await db.from('admin_audit_log').insert({ actor_id: actorId, action, target_user: targetUser, details });
  if (error) throw new Error(`No se pudo registrar la operación: ${error.message}`);
}

// ---------------- Planes y precios ----------------
export async function savePlan(planId: string, _: FormState, form: FormData): Promise<FormState> {
  const { user } = await requireAdmin();
  try {
    const db = createAdminClient();
    const { data: before } = await db.from('membership_plans').select('*').eq('id', planId).single();
    if (!before) throw new Error('Plan no encontrado.');
    const clean = cleanPlanInput({
      name: form.get('name'), tagline: form.get('tagline'), benefits: form.get('benefits'),
      features: form.getAll('features'), price: form.get('price'), recommended: form.get('recommended'), active: form.get('active'),
    }, FEATURE_KEYS);
    if (clean.recommended) await db.from('membership_plans').update({ recommended: false }).neq('id', planId);
    const { data: saved, error } = await db.from('membership_plans').update(clean).eq('id', planId).select('*').single();
    if (error) throw new Error(error.message);
    await audit(user.id, 'plan.update', null, { plan_id: planId, before: pick(before as Plan), after: pick(saved as Plan) });
    const stripe = getStripe();
    const synced = await syncPlanToStripe(db, stripe, saved as Plan);
    const { data: all } = await db.from('membership_plans').select('*').order('rank');
    await syncPortalConfiguration(db, stripe, (all ?? []) as Plan[]);
    revalidatePath('/admin/plans'); revalidatePath('/');
    const priceChanged = (before as Plan).amount_cents !== synced.amount_cents;
    return { ok: true, message: priceChanged
      ? 'Guardado y sincronizado con Stripe. Los nuevos clientes pagarán el precio nuevo; los suscriptores actuales conservan su precio.'
      : 'Guardado y sincronizado con Stripe.' };
  } catch (e) {
    revalidatePath('/admin/plans');
    return { error: msg(e) };
  }
}

function pick(p: Plan) {
  return { name: p.name, amount_cents: p.amount_cents, features: p.features, active: p.active, recommended: p.recommended };
}

export async function syncAllPlans(): Promise<FormState> {
  const { user } = await requireAdmin();
  try {
    const db = createAdminClient();
    const stripe = getStripe();
    const { data } = await db.from('membership_plans').select('*').order('rank');
    const synced: Plan[] = [];
    for (const p of (data ?? []) as Plan[]) synced.push(await syncPlanToStripe(db, stripe, p));
    const portal = await syncPortalConfiguration(db, stripe, synced);
    await audit(user.id, 'plans.sync', null, { plans: synced.map((p) => ({ id: p.id, price: p.stripe_price_id })), portal });
    revalidatePath('/admin/plans'); revalidatePath('/');
    return { ok: true, message: `Sincronizados ${synced.length} planes y el portal de clientes con Stripe.` };
  } catch (e) {
    return { error: msg(e) };
  }
}

export async function saveSettings(_: FormState, form: FormData): Promise<FormState> {
  const { user } = await requireAdmin();
  const grace = Number(form.get('grace_period_days'));
  const trial = Number(form.get('trial_days'));
  if (!Number.isInteger(grace) || grace < 0 || grace > 30) return { error: 'El periodo de gracia debe ser de 0 a 30 días.' };
  if (!Number.isInteger(trial) || trial < 0 || trial > 30) return { error: 'La prueba gratuita debe ser de 0 a 30 días.' };
  const db = createAdminClient();
  const { data: before } = await db.from('billing_settings').select('grace_period_days, trial_days').eq('id', true).single();
  const { error } = await db.from('billing_settings').update({ grace_period_days: grace, trial_days: trial, updated_by: user.id, updated_at: new Date().toISOString() }).eq('id', true);
  if (error) return { error: 'No se pudo guardar.' };
  await audit(user.id, 'settings.update', null, { before, after: { grace_period_days: grace, trial_days: trial } });
  revalidatePath('/admin/plans');
  return { ok: true, message: 'Configuración guardada. Aplica a los próximos pagos fallidos y a las nuevas suscripciones.' };
}

// ---------------- Clientes ----------------
async function currentSub(userId: string) {
  const db = createAdminClient();
  const { data } = await db.from('subscriptions').select('id, plan_id, status, cancel_at_period_end').eq('user_id', userId)
    .in('status', ['active', 'trialing', 'past_due', 'unpaid', 'paused']).order('stripe_created_at', { ascending: false }).limit(1).maybeSingle();
  return data as { id: string; plan_id: string | null; status: string; cancel_at_period_end: boolean } | null;
}

/** Cambio de membresía controlado: se hace en Stripe con prorrateo y el estado vuelve sincronizado desde Stripe. */
export async function changeMemberPlan(userId: string, _: FormState, form: FormData): Promise<FormState> {
  const { user } = await requireAdmin();
  if (!UUID.test(userId)) return { error: 'Cliente inválido.' };
  const planId = String(form.get('plan_id') ?? '');
  const reason = String(form.get('reason') ?? '').trim().slice(0, 300);
  if (!reason) return { error: 'Escribe el motivo del cambio (queda en el registro).' };
  try {
    const db = createAdminClient();
    const sub = await currentSub(userId);
    if (!sub) throw new Error('El cliente no tiene una suscripción vigente.');
    if (sub.plan_id === planId) throw new Error('El cliente ya tiene ese plan.');
    const { data: plan } = await db.from('membership_plans').select('*').eq('id', planId).single();
    if (!plan?.stripe_price_id) throw new Error('Ese plan no está sincronizado con Stripe.');
    const stripe = getStripe();
    const s = await stripe.subscriptions.retrieve(sub.id);
    await stripe.subscriptions.update(sub.id, {
      items: [{ id: s.items.data[0].id, price: plan.stripe_price_id }],
      proration_behavior: 'create_prorations',
      metadata: { ...s.metadata, plan_id: planId },
    }, { idempotencyKey: `admin-plan-${sub.id}-${planId}-${Math.floor(Date.now() / 60_000)}` });
    await syncSubscription(db, stripe, sub.id);
    await audit(user.id, 'member.change_plan', userId, { subscription: sub.id, from: sub.plan_id, to: planId, reason });
    await db.from('subscription_events').insert({ subscription_id: sub.id, user_id: userId, kind: 'admin_change_plan', from_plan: sub.plan_id, to_plan: planId, details: { reason, by: user.id } });
  } catch (e) {
    return { error: msg(e) };
  }
  revalidatePath(`/admin/clients/${userId}`);
  return { ok: true, message: 'Plan cambiado en Stripe con prorrateo. El cliente recibirá el aviso.' };
}

export async function setMemberCancellation(userId: string, mode: 'period_end' | 'resume' | 'now', _: FormState, form: FormData): Promise<FormState> {
  const { user } = await requireAdmin();
  if (!UUID.test(userId)) return { error: 'Cliente inválido.' };
  const reason = String(form.get('reason') ?? '').trim().slice(0, 300);
  if (!reason) return { error: 'Escribe el motivo (queda en el registro).' };
  try {
    const db = createAdminClient();
    const sub = await currentSub(userId);
    if (!sub) throw new Error('El cliente no tiene una suscripción vigente.');
    const stripe = getStripe();
    if (mode === 'now') await stripe.subscriptions.cancel(sub.id, { prorate: false, cancellation_details: { comment: reason } });
    else await stripe.subscriptions.update(sub.id, { cancel_at_period_end: mode === 'period_end', ...(mode === 'period_end' ? { cancellation_details: { comment: reason } } : {}) });
    await syncSubscription(db, stripe, sub.id);
    await audit(user.id, `member.cancel_${mode}`, userId, { subscription: sub.id, reason });
    await db.from('subscription_events').insert({ subscription_id: sub.id, user_id: userId, kind: `admin_cancel_${mode}`, details: { reason, by: user.id } });
  } catch (e) {
    return { error: msg(e) };
  }
  revalidatePath(`/admin/clients/${userId}`);
  return { ok: true, message: mode === 'resume' ? 'La suscripción se renovará normalmente.' : mode === 'now' ? 'Suscripción cancelada de inmediato.' : 'Se cancelará al final del periodo pagado.' };
}

/** Suspender no toca Stripe ni borra datos: solo bloquea el acceso premium hasta que se restablezca. */
export async function setSuspended(userId: string, suspended: boolean, _: FormState, form: FormData): Promise<FormState> {
  const { user } = await requireAdmin();
  if (!UUID.test(userId) || userId === user.id) return { error: 'Cliente inválido.' };
  const reason = String(form.get('reason') ?? '').trim().slice(0, 300);
  if (suspended && !reason) return { error: 'Escribe el motivo de la suspensión.' };
  const db = createAdminClient();
  const { error } = await db.from('profiles').update({ access_suspended: suspended, suspended_reason: suspended ? reason : '' }).eq('id', userId).eq('role', 'member');
  if (error) return { error: 'No se pudo actualizar.' };
  await audit(user.id, suspended ? 'member.suspend' : 'member.unsuspend', userId, { reason });
  await notify(db, userId, suspended ? 'access_suspended' : 'access_restored', `${suspended ? 'suspend' : 'restore'}:${userId}:${Date.now()}`);
  revalidatePath(`/admin/clients/${userId}`);
  return { ok: true, message: suspended ? 'Acceso suspendido.' : 'Acceso restablecido.' };
}
