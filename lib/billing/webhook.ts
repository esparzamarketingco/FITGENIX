import 'server-only';
import type Stripe from 'stripe';
import type { SupabaseClient } from '@supabase/supabase-js';
import { notify } from '../notify';
import { date, money } from './format';
import { detectSubscriptionChanges, toIso } from './logic';
import { invoiceSubscriptionId, syncSubscription, upsertCharge, upsertInvoice, verifiedUserForCustomer, type SyncResult } from './sync';

type Db = SupabaseClient;

/** Eventos que hay que activar en el endpoint del webhook (Stripe > Developers > Webhooks). */
export const HANDLED_EVENTS = [
  'checkout.session.completed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'customer.subscription.paused',
  'customer.subscription.resumed',
  'customer.updated',
  'invoice.paid',
  'invoice.payment_failed',
  'invoice.upcoming',
  'invoice.finalized',
  'invoice.voided',
  'invoice.marked_uncollectible',
  'charge.succeeded',
  'charge.failed',
  'charge.refunded',
  'charge.updated',
] as const;

const ACCESS = new Set(['active', 'trialing']);

async function afterSync(db: Db, r: SyncResult, event: Stripe.Event) {
  const { row, before, userId, planName } = r;
  const plan = planName ?? 'FITGENIX';
  // Bienvenida: la primera vez que la suscripción queda pagada (o en prueba).
  if (ACCESS.has(row.status) && (!before || !ACCESS.has(before.status) && before.status !== 'past_due')) {
    await notify(db, userId, 'subscription_confirmed', `welcome:${row.id}`, { plan, date: date(row.current_period_end) });
  }
  if (event.type === 'customer.subscription.updated') {
    const prev = (event.data as { previous_attributes?: Record<string, unknown> }).previous_attributes;
    const s = r.stripeSub;
    const changes = detectSubscriptionChanges(prev, {
      status: s.status,
      cancel_at_period_end: s.cancel_at_period_end,
      cancel_at: s.cancel_at,
      default_payment_method: s.default_payment_method,
      price_id: row.stripe_price_id,
    });
    if (changes.includes('plan_changed')) await notify(db, userId, 'plan_changed', `plan:${event.id}`, { plan, amount: money(row.amount_cents) });
    if (changes.includes('cancel_scheduled')) await notify(db, userId, 'cancel_scheduled', `cancel:${event.id}`, { date: date(row.cancel_at ?? row.current_period_end) });
    if (changes.includes('card_updated')) await notify(db, userId, 'card_updated', `card:${event.id}`);
  }
  if (row.status === 'canceled' && before?.status !== 'canceled') {
    await notify(db, userId, 'subscription_canceled', `canceled:${row.id}`);
  }
}

export async function processEvent(db: Db, stripe: Stripe, event: Stripe.Event): Promise<'processed' | 'ignored'> {
  switch (event.type) {
    case 'checkout.session.completed': {
      const s = event.data.object;
      if (s.mode !== 'subscription' || !s.subscription) return 'ignored';
      const customerId = typeof s.customer === 'string' ? s.customer : s.customer?.id;
      if (!customerId || !s.client_reference_id) throw new Error('Checkout sin cliente o usuario');
      // El usuario que inició el Checkout debe ser el dueño del customer de Stripe.
      await verifiedUserForCustomer(db, stripe, customerId, s.client_reference_id);
      const subId = typeof s.subscription === 'string' ? s.subscription : s.subscription.id;
      await afterSync(db, await syncSubscription(db, stripe, subId, { eventId: event.id }), event);
      return 'processed';
    }
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
    case 'customer.subscription.paused':
    case 'customer.subscription.resumed': {
      await afterSync(db, await syncSubscription(db, stripe, event.data.object.id, { eventId: event.id }), event);
      return 'processed';
    }
    case 'customer.updated': {
      const prev = (event.data as { previous_attributes?: { invoice_settings?: { default_payment_method?: unknown } } }).previous_attributes;
      const c = event.data.object;
      if (!prev?.invoice_settings || !('default_payment_method' in prev.invoice_settings) || !c.invoice_settings?.default_payment_method) return 'ignored';
      const userId = await verifiedUserForCustomer(db, stripe, c.id);
      const { data: subs } = await db.from('subscriptions').select('id').eq('user_id', userId).not('status', 'in', '(canceled,incomplete_expired)');
      for (const s of subs ?? []) await syncSubscription(db, stripe, s.id, { eventId: event.id });
      if (prev.invoice_settings.default_payment_method) await notify(db, userId, 'card_updated', `card:${event.id}`);
      return 'processed';
    }
    case 'invoice.paid': {
      const inv = event.data.object;
      const userId = await upsertInvoice(db, stripe, inv);
      const subId = invoiceSubscriptionId(inv);
      if (!userId || !subId) return 'ignored';
      const r = await syncSubscription(db, stripe, subId, { eventId: event.id });
      await afterSync(db, r, event);
      if (inv.amount_paid > 0 && inv.billing_reason !== 'subscription_create') {
        await notify(db, userId, 'payment_confirmed', `paid:${inv.id}`, { amount: money(inv.amount_paid, inv.currency), plan: r.planName ?? undefined });
      }
      return 'processed';
    }
    case 'invoice.payment_failed': {
      const inv = event.data.object;
      const userId = await upsertInvoice(db, stripe, inv);
      const subId = invoiceSubscriptionId(inv);
      if (!userId || !subId) return 'ignored';
      const r = await syncSubscription(db, stripe, subId, { eventId: event.id, failedNow: new Date(event.created * 1000) });
      // En el primer cobro (Checkout) Stripe muestra el error en pantalla; avisamos en las renovaciones.
      if (inv.billing_reason !== 'subscription_create') {
        await notify(db, userId, 'payment_failed', `failed:${inv.id}:${inv.attempt_count}`, {
          amount: money(inv.amount_due, inv.currency),
          grace: r.row.status === 'past_due' && r.row.grace_until ? date(r.row.grace_until) : undefined,
        });
      }
      return 'processed';
    }
    case 'invoice.upcoming': {
      const inv = event.data.object;
      const subId = invoiceSubscriptionId(inv);
      const customerId = typeof inv.customer === 'string' ? inv.customer : inv.customer?.id;
      if (!subId || !customerId) return 'ignored';
      const userId = await verifiedUserForCustomer(db, stripe, customerId);
      const { data: sub } = await db.from('subscriptions').select('plan_id, cancel_at_period_end, current_period_end').eq('id', subId).maybeSingle();
      if (sub?.cancel_at_period_end) return 'ignored';
      const { data: plan } = sub?.plan_id ? await db.from('membership_plans').select('name').eq('id', sub.plan_id).maybeSingle() : { data: null };
      const when = toIso(inv.next_payment_attempt) ?? sub?.current_period_end ?? null;
      await notify(db, userId, 'renewal_upcoming', `upcoming:${subId}:${inv.period_end}`, {
        plan: plan?.name, date: date(when), amount: money(inv.amount_due, inv.currency),
      });
      return 'processed';
    }
    case 'invoice.finalized':
    case 'invoice.voided':
    case 'invoice.marked_uncollectible': {
      await upsertInvoice(db, stripe, event.data.object);
      return 'processed';
    }
    case 'charge.succeeded':
    case 'charge.failed':
    case 'charge.refunded':
    case 'charge.updated': {
      return (await upsertCharge(db, stripe, event.data.object.id)) ? 'processed' : 'ignored';
    }
    default:
      return 'ignored';
  }
}

export type ClaimResult = 'new' | 'retry' | 'duplicate' | 'in_progress';

/** Idempotencia: registra el evento una sola vez. Un evento ya procesado nunca se vuelve a aplicar. */
export async function claimEvent(db: Db, event: Stripe.Event): Promise<ClaimResult> {
  const { data, error } = await db.from('stripe_events')
    .upsert({ id: event.id, type: event.type, livemode: event.livemode, stripe_created_at: new Date(event.created * 1000).toISOString() }, { onConflict: 'id', ignoreDuplicates: true })
    .select('id');
  if (error) throw new Error(`stripe_events: ${error.message}`);
  if (data && data.length) return 'new';
  const { data: ex, error: e2 } = await db.from('stripe_events').select('status, attempts, received_at').eq('id', event.id).single();
  if (e2) throw new Error(`stripe_events: ${e2.message}`);
  if (ex.status === 'processed' || ex.status === 'ignored') return 'duplicate';
  const stale = Date.now() - new Date(ex.received_at).getTime() > 5 * 60_000;
  if (ex.status === 'processing' && !stale) return 'in_progress';
  await db.from('stripe_events').update({ status: 'processing', attempts: ex.attempts + 1, error: null, received_at: new Date().toISOString() }).eq('id', event.id);
  return 'retry';
}

export async function finishEvent(db: Db, id: string, status: 'processed' | 'ignored' | 'failed', error?: string) {
  await db.from('stripe_events').update({ status, error: error?.slice(0, 2000) ?? null, processed_at: new Date().toISOString() }).eq('id', id);
}
