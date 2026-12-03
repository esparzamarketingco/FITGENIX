import 'server-only';
import type Stripe from 'stripe';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SITE_URL } from '../supabase/env';
import type { Plan } from '../types';
import { LEGAL_PAGES_PUBLIC } from '@/lib/legal';

const lookupKey = (planId: string) => `fitgenix_${planId}_monthly`;

/**
 * Asegura que el plan exista en Stripe con su precio actual. Los precios de Stripe no se pueden editar:
 * si cambia el monto se crea un precio nuevo y se archiva el anterior. Los suscriptores actuales conservan
 * el precio que contrataron; los nuevos pagan el nuevo.
 */
export async function syncPlanToStripe(db: SupabaseClient, stripe: Stripe, plan: Plan): Promise<Plan> {
  let productId = plan.stripe_product_id;
  if (!productId) {
    const found = await stripe.prices.list({ lookup_keys: [lookupKey(plan.id)], limit: 1 });
    productId = found.data[0] ? (typeof found.data[0].product === 'string' ? found.data[0].product : found.data[0].product.id) : null;
  }
  const productFields = {
    name: plan.name,
    description: plan.tagline || undefined,
    active: plan.active,
    metadata: { plan_id: plan.id },
    tax_code: 'txcd_10000000', // Servicios digitales genéricos (Electronically Supplied Services). Confírmalo con tu contador.
  };
  if (productId) await stripe.products.update(productId, productFields);
  else productId = (await stripe.products.create(productFields, { idempotencyKey: `fitgenix-product-${plan.id}` })).id;

  let priceId = plan.stripe_price_id;
  let current: Stripe.Price | null = null;
  if (priceId) current = await stripe.prices.retrieve(priceId);
  else {
    const found = await stripe.prices.list({ lookup_keys: [lookupKey(plan.id)], limit: 1 });
    current = found.data[0] ?? null;
  }
  const upToDate = current && current.active && current.unit_amount === plan.amount_cents && current.currency === 'usd'
    && current.recurring?.interval === 'month' && (typeof current.product === 'string' ? current.product : current.product.id) === productId;

  if (upToDate && current) priceId = current.id;
  else {
    const created = await stripe.prices.create({
      product: productId,
      currency: 'usd',
      unit_amount: plan.amount_cents,
      recurring: { interval: 'month' },
      lookup_key: lookupKey(plan.id),
      transfer_lookup_key: true,
      tax_behavior: 'exclusive', // el impuesto se suma al precio (práctica común en EE. UU.)
      nickname: `${plan.name} mensual`,
      metadata: { plan_id: plan.id },
    }, { idempotencyKey: `fitgenix-price-${plan.id}-${plan.amount_cents}-${current?.id ?? 'none'}` });
    priceId = created.id;
    await stripe.products.update(productId, { default_price: priceId });
    if (current && current.id !== priceId && current.active) await stripe.prices.update(current.id, { active: false });
  }

  await db.from('membership_prices').upsert({ stripe_price_id: priceId, plan_id: plan.id, amount_cents: plan.amount_cents, currency: 'usd', active: true });
  await db.from('membership_prices').update({ active: false }).eq('plan_id', plan.id).neq('stripe_price_id', priceId);
  const { data, error } = await db.from('membership_plans')
    .update({ stripe_product_id: productId, stripe_price_id: priceId, synced_at: new Date().toISOString() })
    .eq('id', plan.id).select('*').single();
  if (error) throw new Error(`No se pudo guardar el plan: ${error.message}`);
  return data as Plan;
}

/** Configura el portal de clientes: tarjeta, facturas, cambio de plan (entre planes activos) y cancelación al final del ciclo. */
export async function syncPortalConfiguration(db: SupabaseClient, stripe: Stripe, plans: Plan[]) {
  const products = plans
    .filter((p) => p.active && p.stripe_product_id && p.stripe_price_id)
    .map((p) => ({ product: p.stripe_product_id!, prices: [p.stripe_price_id!] }));
  const https = SITE_URL.startsWith('https://');
  const params: Stripe.BillingPortal.ConfigurationCreateParams = {
    business_profile: {
      headline: 'FITGENIX: administra tu membresía',
      ...(https && LEGAL_PAGES_PUBLIC ? { privacy_policy_url: `${SITE_URL}/legal/privacy`, terms_of_service_url: `${SITE_URL}/legal/terms` } : {}),
    },
    ...(https ? { default_return_url: `${SITE_URL}/dashboard/membership` } : {}),
    features: {
      customer_update: { enabled: true, allowed_updates: ['name', 'address'] },
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      subscription_cancel: {
        enabled: true,
        mode: 'at_period_end',
        proration_behavior: 'none',
        cancellation_reason: { enabled: true, options: ['too_expensive', 'missing_features', 'switched_service', 'unused', 'other'] },
      },
      subscription_update: {
        enabled: products.length > 1,
        default_allowed_updates: ['price'],
        proration_behavior: 'create_prorations',
        products,
      },
    },
  };
  const { data: settings } = await db.from('billing_settings').select('stripe_portal_configuration_id').eq('id', true).single();
  let id = settings?.stripe_portal_configuration_id as string | null;
  if (id) await stripe.billingPortal.configurations.update(id, params as Stripe.BillingPortal.ConfigurationUpdateParams);
  else id = (await stripe.billingPortal.configurations.create(params)).id;
  await db.from('billing_settings').update({ stripe_portal_configuration_id: id }).eq('id', true);
  return id;
}
