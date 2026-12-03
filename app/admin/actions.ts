'use server';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { unstable_rethrow } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import { getStripe } from '@/lib/stripe';
import { createAdminClient } from '@/lib/supabase/admin';
import { syncPlanToStripe, syncPortalConfiguration } from '@/lib/billing/catalog';
import { cleanPlanInput } from '@/lib/billing/logic';
import { FEATURE_KEYS } from '@/lib/billing/plans';
import { syncSubscription } from '@/lib/billing/sync';
import { notify, sendEmail } from '@/lib/notify';
import { SITE_URL } from '@/lib/supabase/env';
import { cleanNewClient } from '@/lib/validate';
import { date as fmtDate, money } from '@/lib/billing/format';
import { paymentsMode } from '@/lib/billing/mode';
import type { Plan } from '@/lib/types';
import type { FormState } from '@/components/ui';
import { cleanExerciseInput } from '@/lib/exercises';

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
    if (paymentsMode() === 'manual') {
      revalidatePath('/admin/plans'); revalidatePath('/');
      return { ok: true, message: 'Guardado. Los nuevos pagos usarán este precio; lo ya pagado no cambia.' };
    }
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

// ---------------- Pagos manuales (Zelle) ----------------
const METHODS = ['zelle', 'cash', 'other', 'courtesy'] as const;

function parseGrant(form: FormData) {
  const months = Number(form.get('months'));
  if (!Number.isInteger(months) || months < 1 || months > 12) throw new Error('Los meses deben ser de 1 a 12.');
  const rawAmount = String(form.get('amount') ?? '').trim().replace(/[$,\s]/g, '');
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(rawAmount)) throw new Error('Escribe el monto recibido en dólares, por ejemplo 39.99 (0 si es cortesía).');
  const amount = Math.round(Number(rawAmount) * 100);
  const m = String(form.get('method') ?? 'zelle');
  const method = (METHODS as readonly string[]).includes(m) ? m : 'zelle';
  if (method === 'courtesy' && amount !== 0) throw new Error('Una cortesía va con monto 0.');
  if (method !== 'courtesy' && amount === 0) throw new Error('Si no hubo pago, elige "Cortesía".');
  const reference = String(form.get('reference') ?? '').trim().slice(0, 200);
  const planId = String(form.get('plan_id') ?? '');
  return { months, amount, method, reference, planId };
}

async function grantAndNotify(actorId: string, userId: string, g: ReturnType<typeof parseGrant>, requestId: string | null) {
  const db = createAdminClient();
  const { data, error } = await db.rpc('grant_manual_membership', {
    p_actor: actorId, p_user: userId, p_plan: g.planId, p_months: g.months, p_method: g.method,
    p_reference: g.reference, p_amount: g.amount, p_request: requestId,
  }).single();
  if (error || !data) throw new Error(error?.message ?? 'No se pudo registrar el pago.');
  const row = data as { id: string; ends_at: string };
  await audit(actorId, 'member.manual_payment', userId, { membership: row.id, request: requestId, plan: g.planId, months: g.months, amount_cents: g.amount, method: g.method, reference: g.reference });
  const { data: plan } = await db.from('membership_plans').select('name').eq('id', g.planId).single();
  const { data: end } = await db.rpc('manual_access_end', { p_user: userId, p_plan: g.planId });
  await notify(db, userId, 'manual_payment_confirmed', `manual_paid:${row.id}`, {
    plan: plan?.name, amount: g.amount ? money(g.amount) : undefined, date: fmtDate((end as string | null) ?? row.ends_at),
  }).catch((e) => console.error('[manual] aviso', e instanceof Error ? e.message : e));
  return row;
}

/** Confirma un aviso de pago del cliente después de verlo en el banco. Activa o extiende su membresía. */
export async function confirmManualRequest(requestId: string, _: FormState, form: FormData): Promise<FormState> {
  const { user } = await requireAdmin();
  if (!UUID.test(requestId)) return { error: 'Aviso inválido.' };
  let userId = '';
  try {
    const db = createAdminClient();
    const { data: req } = await db.from('manual_payment_requests').select('user_id, status').eq('id', requestId).single();
    if (!req) throw new Error('Aviso no encontrado.');
    userId = req.user_id;
    await grantAndNotify(user.id, req.user_id, parseGrant(form), requestId);
  } catch (e) {
    return { error: msg(e) };
  }
  revalidatePath('/admin/payments'); revalidatePath(`/admin/clients/${userId}`); revalidatePath('/admin');
  return { ok: true, message: 'Pago confirmado. La membresía quedó activa y el cliente recibió el aviso.' };
}

export async function rejectManualRequest(requestId: string, _: FormState, form: FormData): Promise<FormState> {
  const { user } = await requireAdmin();
  if (!UUID.test(requestId)) return { error: 'Aviso inválido.' };
  const reason = String(form.get('reason') ?? '').trim().slice(0, 300);
  if (!reason) return { error: 'Escribe el motivo (el cliente lo verá).' };
  const db = createAdminClient();
  const { data: req } = await db.from('manual_payment_requests')
    .update({ status: 'rejected', review_note: reason, reviewed_by: user.id, reviewed_at: new Date().toISOString() })
    .eq('id', requestId).eq('status', 'pending').select('user_id, plan_id').maybeSingle();
  if (!req) return { error: 'Ese aviso ya fue revisado.' };
  await audit(user.id, 'member.manual_reject', req.user_id, { request: requestId, reason });
  const { data: plan } = await db.from('membership_plans').select('name').eq('id', req.plan_id).single();
  await notify(db, req.user_id, 'manual_request_rejected', `manual_rej:${requestId}`, { plan: plan?.name, note: reason }).catch(() => {});
  revalidatePath('/admin/payments'); revalidatePath(`/admin/clients/${req.user_id}`);
  return { ok: true, message: 'Aviso rechazado. El cliente recibió el motivo.' };
}

/** Registra un pago recibido sin aviso previo (o una cortesía) directamente desde la ficha del cliente. */
export async function grantManualMembership(userId: string, _: FormState, form: FormData): Promise<FormState> {
  const { user } = await requireAdmin();
  if (!UUID.test(userId)) return { error: 'Cliente inválido.' };
  try {
    await grantAndNotify(user.id, userId, parseGrant(form), null);
  } catch (e) {
    return { error: msg(e) };
  }
  revalidatePath(`/admin/clients/${userId}`); revalidatePath('/admin/payments'); revalidatePath('/admin');
  return { ok: true, message: 'Pago registrado. La membresía quedó activa y el cliente recibió el aviso.' };
}

/** Anula un periodo registrado por error (no borra nada: queda marcado y en el registro). */
export async function revokeManualMembership(membershipId: string, userId: string, _: FormState, form: FormData): Promise<FormState> {
  const { user } = await requireAdmin();
  if (!UUID.test(membershipId) || !UUID.test(userId)) return { error: 'Registro inválido.' };
  const reason = String(form.get('reason') ?? '').trim().slice(0, 300);
  if (!reason) return { error: 'Escribe el motivo (queda en el registro).' };
  const db = createAdminClient();
  const { data: row } = await db.from('manual_memberships')
    .update({ revoked_at: new Date().toISOString(), revoked_by: user.id, revoke_reason: reason })
    .eq('id', membershipId).eq('user_id', userId).is('revoked_at', null).select('plan_id').maybeSingle();
  if (!row) return { error: 'Ese periodo ya estaba anulado.' };
  await audit(user.id, 'member.manual_revoke', userId, { membership: membershipId, reason });
  const { data: plan } = await db.from('membership_plans').select('name').eq('id', row.plan_id).single();
  await notify(db, userId, 'manual_access_revoked', `manual_rev:${membershipId}`, { plan: plan?.name, note: reason }).catch(() => {});
  revalidatePath(`/admin/clients/${userId}`); revalidatePath('/admin/payments');
  return { ok: true, message: 'Periodo anulado.' };
}

export async function saveManualSettings(_: FormState, form: FormData): Promise<FormState> {
  const { user } = await requireAdmin();
  const next = {
    manual_payee_name: String(form.get('manual_payee_name') ?? '').trim().slice(0, 100),
    manual_payee_contact: String(form.get('manual_payee_contact') ?? '').trim().slice(0, 100),
    manual_instructions: String(form.get('manual_instructions') ?? '').trim().slice(0, 1000),
  };
  if (!next.manual_payee_contact) return { error: 'Escribe el correo o teléfono registrado en Zelle.' };
  const db = createAdminClient();
  const { data: before } = await db.from('billing_settings').select('manual_payee_name, manual_payee_contact, manual_instructions').eq('id', true).single();
  const { error } = await db.from('billing_settings').update({ ...next, updated_by: user.id, updated_at: new Date().toISOString() }).eq('id', true);
  if (error) return { error: 'No se pudo guardar.' };
  await audit(user.id, 'settings.manual_payee', null, { before, after: next });
  revalidatePath('/admin/payments');
  return { ok: true, message: 'Datos de pago guardados. Los clientes los verán al elegir un plan.' };
}

// ---------------- Biblioteca de ejercicios ----------------
function exerciseFields(form: FormData) {
  return cleanExerciseInput({
    name: form.get('name'), muscle_group: form.get('muscle_group'), level: form.get('level'), equipment: form.get('equipment'),
    instructions: form.get('instructions'), position: form.get('position'), active: form.get('active'),
  });
}

function dbError(message: string) {
  return /exercises_name_unique|duplicate key/i.test(message) ? 'Ya existe un ejercicio con ese nombre.' : message;
}

/** Crea (id vacío) o actualiza un ejercicio. El enlace de YouTube se guarda solo como id de 11 caracteres. */
export async function saveExercise(exerciseId: string | null, _: FormState, form: FormData): Promise<FormState> {
  const { user } = await requireAdmin();
  try {
    if (exerciseId && !UUID.test(exerciseId)) throw new Error('Ejercicio no válido.');
    const clean = exerciseFields(form);
    const db = createAdminClient();
    if (exerciseId) {
      const { data: before } = await db.from('exercises').select('*').eq('id', exerciseId).single();
      if (!before) throw new Error('Ejercicio no encontrado.');
      const { error } = await db.from('exercises').update({ ...clean, updated_at: new Date().toISOString() }).eq('id', exerciseId);
      if (error) throw new Error(dbError(error.message));
      await audit(user.id, 'exercise.update', null, { exercise_id: exerciseId, before, after: clean });
    } else {
      const { data: saved, error } = await db.from('exercises').insert(clean).select('id').single();
      if (error) throw new Error(dbError(error.message));
      await audit(user.id, 'exercise.create', null, { exercise_id: saved.id, after: clean });
    }
    revalidatePath('/admin/ejercicios'); revalidatePath('/dashboard/ejercicios');
    return { ok: true, message: exerciseId ? 'Ejercicio guardado.' : 'Ejercicio agregado.' };
  } catch (e) {
    return { error: msg(e) };
  }
}

export async function deleteExercise(exerciseId: string, _: FormState): Promise<FormState> {
  const { user } = await requireAdmin();
  try {
    if (!UUID.test(exerciseId)) throw new Error('Ejercicio no válido.');
    const db = createAdminClient();
    const { data: before } = await db.from('exercises').select('*').eq('id', exerciseId).single();
    if (!before) throw new Error('Ejercicio no encontrado.');
    const { error } = await db.from('exercises').delete().eq('id', exerciseId);
    if (error) throw new Error(/foreign key|violates/i.test(error.message)
      ? 'Este ejercicio está en la rutina de un cliente. Ocúltalo (desmarca "Visible para los miembros") en lugar de borrarlo.'
      : 'No se pudo eliminar el ejercicio.');
    await audit(user.id, 'exercise.delete', null, { exercise_id: exerciseId, before });
    revalidatePath('/admin/ejercicios'); revalidatePath('/dashboard/ejercicios');
    return { ok: true, message: 'Ejercicio eliminado.' };
  } catch (e) {
    return { error: msg(e) };
  }
}

// ---------------- Alta de clientes por el coach ----------------

export type AddClientState = (NonNullable<FormState> & { clientId?: string; link?: string; emailed?: boolean; name?: string }) | null;

/**
 * El coach da de alta a un cliente: se crea su cuenta (rol member) y un enlace de invitación de un solo uso
 * para que elija su contraseña. El enlace se envía por correo si hay proveedor configurado y además se le
 * muestra al coach para que lo mande por WhatsApp o mensaje. No activa ninguna membresía.
 */
export async function addClient(state: AddClientState, form: FormData): Promise<AddClientState> {
  try {
    return await createClientAccount(state, form);
  } catch (e) {
    unstable_rethrow(e); // deja pasar las redirecciones de requireAdmin()
    const m = e instanceof Error ? e.message : String(e);
    if (/SUPABASE_SERVICE_ROLE_KEY/.test(m)) {
      return { error: 'Falta configurar la llave SUPABASE_SERVICE_ROLE_KEY en Vercel (Settings › Environment Variables). Agrégala, vuelve a publicar el sitio e inténtalo de nuevo.' };
    }
    return { error: msg(e) };
  }
}

async function createClientAccount(_: AddClientState, form: FormData): Promise<AddClientState> {
  const { user } = await requireAdmin();
  let input;
  try {
    input = cleanNewClient(Object.fromEntries(form));
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Datos inválidos.' };
  }
  const db = createAdminClient();
  const { data: existing } = await db.from('profiles').select('id, role').eq('email', input.email).maybeSingle();
  if (existing) {
    return existing.role === 'member'
      ? { error: 'Ese correo ya tiene cuenta de cliente. Búscalo en la lista para abrir su ficha.', clientId: existing.id }
      : { error: 'Ese correo pertenece a una cuenta de administrador.' };
  }

  const { data, error } = await db.auth.admin.generateLink({
    type: 'invite',
    email: input.email,
    options: { data: { first_name: input.first_name, last_name: input.last_name } },
  });
  if (error || !data?.user || !data.properties?.hashed_token) {
    const taken = error && ((error as { code?: string }).code === 'email_exists' || /already been registered/i.test(error.message));
    return { error: taken ? 'Ese correo ya tiene una cuenta. Búscalo en la lista de clientes.' : msg(error ?? new Error('Supabase no devolvió el enlace.')) };
  }

  // El enlace apunta a este mismo sitio (el dominio desde el que el coach trabaja), no a una URL fija.
  const origin = (await headers()).get('origin');
  const base = origin && /^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(origin) ? origin : SITE_URL;
  const link = `${base}/auth/callback?token_hash=${encodeURIComponent(data.properties.hashed_token)}&type=invite`;

  await audit(user.id, 'member.invite', data.user.id, { email: input.email });
  const emailed = await sendEmail(
    input.email,
    'Te invitaron a FITGENIX',
    `Hola ${input.first_name},\n\nTu coach te creó una cuenta en FITGENIX. Abre este enlace para elegir tu contraseña (vale 24 horas y se usa una sola vez):\n\n${link}\n\nDespués entra con tu correo ${input.email} en ${base}/login\n\n— FITGENIX`,
  );
  revalidatePath('/admin');
  return {
    ok: true,
    clientId: data.user.id,
    link,
    emailed,
    name: `${input.first_name} ${input.last_name}`.trim(),
    message: emailed ? 'Cliente creado. Le enviamos la invitación por correo.' : 'Cliente creado. Mándale el enlace para que elija su contraseña.',
  };
}
