import 'server-only';
import type Stripe from 'stripe';
import type { SupabaseClient } from '@supabase/supabase-js';
import { chargeStatus, nextGrace, normalizeStatus, toIso } from './logic';
import type { Subscription } from '../types';

type Db = SupabaseClient;

function idOf(x: string | { id: string } | null | undefined) {
  return typeof x === 'string' ? x : x?.id ?? null;
}

async function must<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>, what: string): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
}

export async function userIdForCustomer(db: Db, customerId: string | null) {
  if (!customerId) return null;
  const row = await must(db.from('billing_customers').select('user_id').eq('stripe_customer_id', customerId).maybeSingle(), 'billing_customers');
  return (row as { user_id: string } | null)?.user_id ?? null;
}

/**
 * Comprueba la identidad del cliente: el usuario de FITGENIX dueño de un customer de Stripe.
 * El vínculo lo crea el servidor antes del Checkout; si falta, solo se acepta si el customer
 * de Stripe trae en sus metadatos el mismo usuario y ese usuario existe.
 */
export async function verifiedUserForCustomer(db: Db, stripe: Stripe, customerId: string, claimedUserId?: string | null) {
  const mapped = await userIdForCustomer(db, customerId);
  if (mapped) {
    if (claimedUserId && claimedUserId !== mapped) throw new Error(`Identidad no coincide para ${customerId}`);
    return mapped;
  }
  const customer = await stripe.customers.retrieve(customerId);
  if ('deleted' in customer && customer.deleted) throw new Error(`Customer ${customerId} eliminado`);
  const metaUser = (customer as Stripe.Customer).metadata?.user_id;
  if (!metaUser || (claimedUserId && claimedUserId !== metaUser)) throw new Error(`No se pudo verificar el usuario de ${customerId}`);
  const profile = await must(db.from('profiles').select('id').eq('id', metaUser).maybeSingle(), 'profiles');
  if (!profile) throw new Error(`Usuario ${metaUser} no existe`);
  await must(db.from('billing_customers').upsert({ user_id: metaUser, stripe_customer_id: customerId }, { onConflict: 'user_id', ignoreDuplicates: true }), 'billing_customers');
  return metaUser;
}

export async function resolvePlanId(db: Db, price: Stripe.Price | null) {
  if (!price) return null;
  const row = await must(db.from('membership_prices').select('plan_id').eq('stripe_price_id', price.id).maybeSingle(), 'membership_prices');
  if (row) return (row as { plan_id: string }).plan_id;
  const fromMeta = price.metadata?.plan_id;
  if (fromMeta) {
    const plan = await must(db.from('membership_plans').select('id').eq('id', fromMeta).maybeSingle(), 'membership_plans');
    if (plan) return fromMeta;
  }
  return null;
}

function cardOf(pm: string | Stripe.PaymentMethod | null | undefined) {
  if (!pm || typeof pm === 'string' || !pm.card) return null;
  return { pm_brand: pm.card.brand, pm_last4: pm.card.last4, pm_exp_month: pm.card.exp_month, pm_exp_year: pm.card.exp_year };
}

export type SyncResult = { userId: string; before: Subscription | null; row: Subscription; stripeSub: Stripe.Subscription; planName: string | null };

/**
 * Lee la suscripción directamente de Stripe (fuente de verdad) y la guarda. Como siempre se consulta el estado
 * actual, no importa si los eventos llegan desordenados o repetidos.
 */
export async function syncSubscription(db: Db, stripe: Stripe, subscriptionId: string, opts: { eventId?: string; failedNow?: Date | null } = {}): Promise<SyncResult> {
  const sub = await stripe.subscriptions.retrieve(subscriptionId, { expand: ['default_payment_method', 'items.data.price'] });
  const customerId = idOf(sub.customer)!;
  const userId = await verifiedUserForCustomer(db, stripe, customerId, sub.metadata?.user_id || null);
  const item = sub.items.data[0];
  const price = (item?.price ?? null) as Stripe.Price | null;
  const planId = await resolvePlanId(db, price);
  const status = normalizeStatus(sub.status);

  let card = cardOf(sub.default_payment_method);
  if (!card) {
    const c = await stripe.customers.retrieve(customerId, { expand: ['invoice_settings.default_payment_method'] });
    if (!('deleted' in c && c.deleted)) card = cardOf((c as Stripe.Customer).invoice_settings?.default_payment_method as Stripe.PaymentMethod | null);
  }

  const before = (await must(db.from('subscriptions').select('*').eq('id', sub.id).maybeSingle(), 'subscriptions')) as Subscription | null;
  const settings = (await must(db.from('billing_settings').select('grace_period_days').eq('id', true).single(), 'billing_settings')) as { grace_period_days: number };
  const grace = nextGrace(status, before, settings.grace_period_days, opts.failedNow ?? null);

  const row = {
    id: sub.id,
    user_id: userId,
    stripe_customer_id: customerId,
    plan_id: planId,
    stripe_price_id: price?.id ?? null,
    amount_cents: price?.unit_amount != null ? price.unit_amount * (item?.quantity ?? 1) : null,
    currency: price?.currency ?? 'usd',
    status,
    cancel_at_period_end: sub.cancel_at_period_end,
    cancel_at: toIso(sub.cancel_at),
    canceled_at: toIso(sub.canceled_at),
    ended_at: toIso(sub.ended_at),
    trial_start: toIso(sub.trial_start),
    trial_end: toIso(sub.trial_end),
    started_at: toIso(sub.start_date),
    current_period_start: toIso(item?.current_period_start),
    current_period_end: toIso(item?.current_period_end),
    ...grace,
    pm_brand: card?.pm_brand ?? before?.pm_brand ?? null,
    pm_last4: card?.pm_last4 ?? before?.pm_last4 ?? null,
    pm_exp_month: card?.pm_exp_month ?? before?.pm_exp_month ?? null,
    pm_exp_year: card?.pm_exp_year ?? before?.pm_exp_year ?? null,
    latest_invoice_id: idOf(sub.latest_invoice),
    stripe_created_at: toIso(sub.created),
  };
  const saved = (await must(db.from('subscriptions').upsert(row).select('*').single(), 'subscriptions upsert')) as Subscription;

  const history: Record<string, unknown>[] = [];
  if (!before) history.push({ kind: 'created', to_plan: planId, to_status: status });
  else {
    if (before.status !== status) history.push({ kind: 'status_changed', from_status: before.status, to_status: status });
    if (before.plan_id !== planId) history.push({ kind: 'plan_changed', from_plan: before.plan_id, to_plan: planId });
    if (before.cancel_at_period_end !== sub.cancel_at_period_end) history.push({ kind: sub.cancel_at_period_end ? 'cancel_scheduled' : 'cancel_reverted' });
  }
  if (history.length) {
    await must(db.from('subscription_events').insert(history.map((h) => ({ ...h, subscription_id: sub.id, user_id: userId, stripe_event_id: opts.eventId ?? null }))), 'subscription_events');
  }
  const plan = planId ? ((await must(db.from('membership_plans').select('name').eq('id', planId).maybeSingle(), 'plan')) as { name: string } | null) : null;
  return { userId, before, row: saved, stripeSub: sub, planName: plan?.name ?? null };
}

export function invoiceSubscriptionId(inv: Stripe.Invoice) {
  return idOf(inv.parent?.subscription_details?.subscription ?? null);
}

export async function upsertInvoice(db: Db, stripe: Stripe, inv: Stripe.Invoice) {
  if (!inv.id) return null; // las facturas "upcoming" no tienen id
  const customerId = idOf(inv.customer);
  if (!customerId) return null;
  const userId = await verifiedUserForCustomer(db, stripe, customerId);
  const line = inv.lines?.data?.[0];
  await must(db.from('invoices').upsert({
    id: inv.id,
    user_id: userId,
    subscription_id: invoiceSubscriptionId(inv),
    number: inv.number,
    status: inv.status,
    billing_reason: inv.billing_reason,
    currency: inv.currency,
    subtotal: inv.subtotal,
    tax: (inv.total_taxes ?? []).reduce((s, t) => s + t.amount, 0),
    total: inv.total,
    amount_due: inv.amount_due,
    amount_paid: inv.amount_paid,
    amount_remaining: inv.amount_remaining,
    hosted_invoice_url: inv.hosted_invoice_url ?? null,
    invoice_pdf: inv.invoice_pdf ?? null,
    period_start: toIso(line?.period?.start ?? inv.period_start),
    period_end: toIso(line?.period?.end ?? inv.period_end),
    paid_at: toIso(inv.status_transitions?.paid_at),
    stripe_created_at: toIso(inv.created),
    updated_at: new Date().toISOString(),
  }), 'invoices upsert');
  return userId;
}

/** Guarda un cobro con su comisión real (balance transaction) y lo reembolsado. */
export async function upsertCharge(db: Db, stripe: Stripe, chargeId: string) {
  const ch = await stripe.charges.retrieve(chargeId, { expand: ['balance_transaction'] });
  const customerId = idOf(ch.customer);
  if (!customerId) return null; // cobro ajeno a suscripciones
  const userId = await userIdForCustomer(db, customerId);
  if (!userId) return null;
  const bt = ch.balance_transaction && typeof ch.balance_transaction !== 'string' ? ch.balance_transaction : null;
  const paymentIntent = idOf(ch.payment_intent);
  let invoiceId: string | null = null;
  if (paymentIntent) {
    try {
      const ip = await stripe.invoicePayments.list({ payment: { type: 'payment_intent', payment_intent: paymentIntent }, limit: 1 });
      invoiceId = idOf(ip.data[0]?.invoice as string | { id: string } | null);
    } catch {
      invoiceId = null;
    }
  }
  const card = ch.payment_method_details?.card;
  await must(db.from('payments').upsert({
    id: ch.id,
    user_id: userId,
    invoice_id: invoiceId,
    payment_intent_id: paymentIntent,
    status: chargeStatus(ch.status),
    currency: ch.currency,
    amount: ch.amount,
    amount_refunded: ch.amount_refunded,
    fee: bt?.fee ?? 0,
    failure_message: ch.failure_message ?? null,
    pm_brand: card?.brand ?? null,
    pm_last4: card?.last4 ?? null,
    stripe_created_at: toIso(ch.created),
    updated_at: new Date().toISOString(),
  }), 'payments upsert');
  return userId;
}
