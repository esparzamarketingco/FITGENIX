'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireUser } from '@/lib/auth';
import { money } from '@/lib/billing/format';
import { paymentsMode } from '@/lib/billing/mode';
import { notify } from '@/lib/notify';
import { createAdminClient } from '@/lib/supabase/admin';
import { fullName, type Plan } from '@/lib/types';
import type { FormState } from '@/components/ui';

/**
 * El cliente avisa que ya envió su pago por Zelle (u otro medio). Esto NO da acceso: solo crea un aviso
 * pendiente que un administrador verifica contra su banco antes de activar la membresía.
 */
export async function requestManualPayment(planId: string, _: FormState, form: FormData): Promise<FormState> {
  const { profile } = await requireUser(`/subscribe/${planId}`);
  if (paymentsMode() !== 'manual') return { error: 'Los pagos manuales no están habilitados.' };
  if (profile.role === 'admin') return { error: 'Las cuentas de administrador no se suscriben.' };
  if (profile.access_suspended) return { error: 'Tu cuenta está suspendida. Escríbenos para revisarla.' };
  if (form.get('accept') !== 'on') return { error: 'Para continuar acepta los términos de la membresía.' };
  const method = form.get('method') === 'other' ? 'other' : 'zelle';
  const reference = String(form.get('reference') ?? '').trim().slice(0, 200);
  if (reference.length < 3) return { error: 'Escribe a nombre de quién se envió el pago o el número de confirmación, para poder ubicarlo.' };

  const db = createAdminClient();
  const { data: plan } = await db.from('membership_plans').select('*').eq('id', planId).eq('active', true).maybeSingle();
  const p = plan as Plan | null;
  if (!p) return { error: 'Este plan no está disponible.' };

  const { data: req, error } = await db.from('manual_payment_requests')
    .insert({ user_id: profile.id, plan_id: p.id, amount_cents: p.amount_cents, method, reference })
    .select('id').single();
  if (error) {
    if (error.code === '23505') return { error: 'Ya tienes un aviso de pago pendiente. Te avisaremos en cuanto lo confirmemos.' };
    console.error('[manual-request]', error.message);
    return { error: 'No pudimos registrar tu aviso. Inténtalo de nuevo.' };
  }
  const amount = money(p.amount_cents);
  try {
    await notify(db, profile.id, 'manual_request_received', `manual_req:${req.id}`, { plan: p.name, amount });
    const { data: admins } = await db.from('profiles').select('id').eq('role', 'admin');
    for (const a of admins ?? []) {
      await notify(db, a.id, 'manual_admin_pending', `manual_req:${req.id}:${a.id}`, { name: fullName(profile), plan: p.name, amount, note: reference });
    }
  } catch (e) {
    console.error('[manual-request] aviso', e instanceof Error ? e.message : e); // el aviso queda registrado aunque falle el correo
  }
  revalidatePath('/dashboard/membership');
  redirect('/dashboard/membership?notice=request_sent');
}

export async function cancelManualRequest(): Promise<void> {
  const { profile } = await requireUser('/dashboard/membership');
  const db = createAdminClient();
  await db.from('manual_payment_requests').update({ status: 'canceled', reviewed_at: new Date().toISOString() })
    .eq('user_id', profile.id).eq('status', 'pending');
  revalidatePath('/dashboard/membership');
  redirect('/dashboard/membership');
}
