'use server';
import { redirect } from 'next/navigation';
import type Stripe from 'stripe';
import { requireUser } from '@/lib/auth';
import { billingFlags, getStripe } from '@/lib/stripe';
import { paymentsMode } from '@/lib/billing/mode';
import { createAdminClient } from '@/lib/supabase/admin';
import { SITE_URL } from '@/lib/supabase/env';
import { fullName, type Plan, type Profile } from '@/lib/types';
import type { FormState } from '@/components/ui';

/** Busca o crea el customer de Stripe del usuario y guarda el vínculo (lo usa el webhook para verificar identidad). */
async function ensureCustomer(profile: Profile) {
  const db = createAdminClient();
  const stripe = getStripe();
  const { data: existing } = await db.from('billing_customers').select('stripe_customer_id').eq('user_id', profile.id).maybeSingle();
  if (existing) return existing.stripe_customer_id as string;
  const customer = await stripe.customers.create(
    { email: profile.email, name: fullName(profile), metadata: { user_id: profile.id } },
    { idempotencyKey: `fitgenix-customer-${profile.id}` },
  );
  const { error } = await db.from('billing_customers').insert({ user_id: profile.id, stripe_customer_id: customer.id });
  if (error) {
    // Otra pestaña lo creó al mismo tiempo: usamos el que quedó guardado.
    const { data } = await db.from('billing_customers').select('stripe_customer_id').eq('user_id', profile.id).single();
    if (!data) throw new Error('No se pudo registrar el cliente de pago.');
    return data.stripe_customer_id as string;
  }
  return customer.id;
}

const OPEN_STATUSES = ['active', 'trialing', 'past_due', 'unpaid', 'incomplete', 'paused'];

export async function startCheckout(planId: string, _: FormState, form: FormData): Promise<FormState> {
  const { profile } = await requireUser(`/subscribe/${planId}`);
  if (paymentsMode() !== 'stripe') return { error: 'El pago con tarjeta no está habilitado por ahora.' };
  if (profile.role === 'admin') return { error: 'Las cuentas de administrador no se suscriben.' };
  if (profile.access_suspended) return { error: 'Tu cuenta está suspendida. Escríbenos para revisarla.' };
  if (form.get('accept') !== 'on') return { error: 'Para continuar acepta el cobro recurrente y los términos de suscripción.' };

  const db = createAdminClient();
  const { data: plan } = await db.from('membership_plans').select('*').eq('id', planId).eq('active', true).maybeSingle();
  const p = plan as Plan | null;
  if (!p?.stripe_price_id) return { error: 'Este plan todavía no está disponible. Inténtalo más tarde.' };

  // Sin suscripciones duplicadas: si ya tiene una abierta, se gestiona desde MY MEMBERSHIP.
  const { data: open } = await db.from('subscriptions').select('id').eq('user_id', profile.id).in('status', OPEN_STATUSES).limit(1);
  if (open?.length) redirect('/dashboard/membership?notice=already');

  const { data: settings } = await db.from('billing_settings').select('trial_days').eq('id', true).single();
  const trialDays = settings?.trial_days ?? 0;

  let url: string | null = null;
  try {
    const stripe = getStripe();
    const customer = await ensureCustomer(profile);
    const params: Stripe.Checkout.SessionCreateParams = {
      mode: 'subscription',
      customer,
      client_reference_id: profile.id,
      line_items: [{ price: p.stripe_price_id, quantity: 1 }],
      payment_method_types: ['card'],
      billing_address_collection: 'required',
      customer_update: { address: 'auto', name: 'auto' },
      automatic_tax: { enabled: billingFlags.automaticTax },
      metadata: { user_id: profile.id, plan_id: p.id },
      subscription_data: {
        metadata: { user_id: profile.id, plan_id: p.id },
        ...(trialDays > 0 ? { trial_period_days: trialDays } : {}),
      },
      ...(billingFlags.requireTerms ? { consent_collection: { terms_of_service: 'required' as const } } : {}),
      custom_text: {
        submit: { message: `Se te cobrará ${(p.amount_cents / 100).toFixed(2)} USD cada mes${trialDays > 0 ? ` al terminar tu prueba de ${trialDays} días` : ''}, más impuestos si aplican, hasta que canceles. Cancela cuando quieras desde MY MEMBERSHIP.` },
      },
      locale: 'auto',
      success_url: `${SITE_URL}/dashboard/membership?checkout=success`,
      cancel_url: `${SITE_URL}/subscribe/${p.id}?checkout=canceled`,
    };
    const session = await stripe.checkout.sessions.create(params);
    url = session.url;
  } catch (e) {
    console.error('[checkout]', e instanceof Error ? e.message : e);
    return { error: 'No pudimos abrir el pago seguro. Inténtalo de nuevo en unos minutos.' };
  }
  if (!url) return { error: 'No pudimos abrir el pago seguro.' };
  redirect(url);
}

export type PortalFlow = 'home' | 'payment_method_update' | 'subscription_update' | 'subscription_cancel';

/** Abre el portal de clientes de Stripe (tarjeta, cambio de plan, cancelación, facturas). */
export async function openPortal(flow: PortalFlow) {
  const { profile } = await requireUser('/dashboard/membership');
  const db = createAdminClient();
  // El portal también sirve para clientes que ya tenían tarjeta aunque hoy se cobre de forma manual.
  const { data: cust } = await db.from('billing_customers').select('stripe_customer_id').eq('user_id', profile.id).maybeSingle();
  if (!cust) redirect('/#pricing');
  const { data: sub } = await db.from('subscriptions').select('id, status').eq('user_id', profile.id)
    .in('status', OPEN_STATUSES).order('stripe_created_at', { ascending: false }).limit(1).maybeSingle();
  const { data: settings } = await db.from('billing_settings').select('stripe_portal_configuration_id').eq('id', true).single();

  const return_url = `${SITE_URL}/dashboard/membership`;
  let flow_data: Stripe.BillingPortal.SessionCreateParams.FlowData | undefined;
  if (flow === 'payment_method_update') flow_data = { type: 'payment_method_update' };
  if (flow === 'subscription_update' && sub) flow_data = { type: 'subscription_update', subscription_update: { subscription: sub.id } };
  if (flow === 'subscription_cancel' && sub && sub.status !== 'canceled') flow_data = { type: 'subscription_cancel', subscription_cancel: { subscription: sub.id } };
  if (flow_data && flow !== 'home') flow_data.after_completion = { type: 'redirect', redirect: { return_url } };

  let url: string;
  try {
    const session = await getStripe().billingPortal.sessions.create({
      customer: cust.stripe_customer_id,
      return_url,
      ...(settings?.stripe_portal_configuration_id ? { configuration: settings.stripe_portal_configuration_id } : {}),
      ...(flow_data ? { flow_data } : {}),
    });
    url = session.url;
  } catch (e) {
    console.error('[portal]', e instanceof Error ? e.message : e);
    redirect('/dashboard/membership?notice=portal_error');
  }
  redirect(url);
}
