// Reglas de facturación puras (sin red ni base de datos) para poder probarlas.
import type { SubscriptionStatus } from '../types.ts';

export const SUBSCRIPTION_STATUSES: readonly SubscriptionStatus[] = [
  'incomplete', 'incomplete_expired', 'trialing', 'active', 'past_due', 'canceled', 'unpaid', 'paused',
];

export function toIso(unix: number | null | undefined) {
  return typeof unix === 'number' && unix > 0 ? new Date(unix * 1000).toISOString() : null;
}

export function normalizeStatus(s: string): SubscriptionStatus {
  if ((SUBSCRIPTION_STATUSES as readonly string[]).includes(s)) return s as SubscriptionStatus;
  throw new Error(`Estado de suscripción desconocido: ${s}`);
}

/** Igual que public.subscription_grants_access() en la base de datos (la base de datos es la que manda). */
export function grantsAccess(s: { status: string; current_period_end: string | null; grace_until: string | null }, now = new Date()) {
  const t = now.getTime();
  if (s.status === 'active' || s.status === 'trialing') {
    return !s.current_period_end || new Date(s.current_period_end).getTime() > t - 86_400_000;
  }
  if (s.status === 'past_due') return !!s.grace_until && new Date(s.grace_until).getTime() > t;
  return false;
}

/**
 * Periodo de gracia: empieza con el primer pago fallido del ciclo y no se reinicia con cada reintento.
 * Se limpia cuando la suscripción vuelve a estar al corriente.
 */
export function nextGrace(
  status: SubscriptionStatus,
  prev: { payment_failed_at: string | null; grace_until: string | null } | null,
  graceDays: number,
  failedNow: Date | null,
): { payment_failed_at: string | null; grace_until: string | null } {
  if (status === 'active' || status === 'trialing') return { payment_failed_at: null, grace_until: null };
  if (prev?.payment_failed_at && prev.grace_until) return { payment_failed_at: prev.payment_failed_at, grace_until: prev.grace_until };
  if (status === 'past_due' || failedNow) {
    const start = failedNow ?? new Date();
    return { payment_failed_at: start.toISOString(), grace_until: new Date(start.getTime() + graceDays * 86_400_000).toISOString() };
  }
  return { payment_failed_at: prev?.payment_failed_at ?? null, grace_until: prev?.grace_until ?? null };
}

export type ChangeKind = 'plan_changed' | 'cancel_scheduled' | 'cancel_reverted' | 'card_updated' | 'status_changed';

/** Cambios relevantes a partir de `previous_attributes` de customer.subscription.updated. */
export function detectSubscriptionChanges(
  previous: Record<string, unknown> | null | undefined,
  current: { status: string; cancel_at_period_end: boolean; cancel_at: number | null; default_payment_method: unknown; price_id: string | null },
): ChangeKind[] {
  if (!previous) return [];
  const out: ChangeKind[] = [];
  const prevItems = previous.items as { data?: Array<{ price?: { id?: string } }> } | undefined;
  const prevPrice = prevItems?.data?.[0]?.price?.id;
  if (prevPrice && prevPrice !== current.price_id) out.push('plan_changed');
  const scheduledNow = current.cancel_at_period_end || !!current.cancel_at;
  const touchedCancel = 'cancel_at_period_end' in previous || 'cancel_at' in previous;
  if (touchedCancel) {
    const scheduledBefore = previous.cancel_at_period_end === true || (typeof previous.cancel_at === 'number' && previous.cancel_at > 0);
    if (scheduledNow && !scheduledBefore) out.push('cancel_scheduled');
    if (!scheduledNow && scheduledBefore) out.push('cancel_reverted');
  }
  if ('default_payment_method' in previous && previous.default_payment_method && current.default_payment_method) out.push('card_updated');
  if (typeof previous.status === 'string' && previous.status !== current.status) out.push('status_changed');
  return out;
}

/** true si la clave secreta es de producción. Sirve para rechazar eventos del modo equivocado. */
export function isLiveKey(key: string) {
  return /^(sk|rk)_live_/.test(key);
}

export function chargeStatus(s: string): 'succeeded' | 'pending' | 'failed' {
  return s === 'succeeded' ? 'succeeded' : s === 'failed' ? 'failed' : 'pending';
}

export type Revenue = { gross: number; refunded: number; fees: number; net: number };
export function revenue(m: { gross_cents: number; refunded_cents: number; fee_cents: number }): Revenue {
  return { gross: m.gross_cents, refunded: m.refunded_cents, fees: m.fee_cents, net: m.gross_cents - m.refunded_cents - m.fee_cents };
}

/** Valida y limpia los datos de un plan editados en el panel. */
export function cleanPlanInput(input: { name: unknown; tagline: unknown; benefits: unknown; features: unknown; price: unknown; recommended: unknown; active: unknown }, knownFeatures: readonly string[]) {
  const name = String(input.name ?? '').trim().slice(0, 60);
  if (name.length < 2) throw new Error('El nombre del plan es obligatorio.');
  const priceText = String(input.price ?? '').trim().replace(/[$,\s]/g, '');
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(priceText)) throw new Error('Escribe el precio mensual en dólares, por ejemplo 39.99.');
  const amount_cents = Math.round(Number(priceText) * 100);
  if (amount_cents < 50) throw new Error('El precio mínimo que acepta Stripe es $0.50.');
  const benefits = String(input.benefits ?? '').split('\n').map((b) => b.trim()).filter(Boolean).slice(0, 12).map((b) => b.slice(0, 120));
  const raw = Array.isArray(input.features) ? input.features.map(String) : [];
  const features = [...new Set(raw.filter((f) => knownFeatures.includes(f)))];
  return {
    name,
    tagline: String(input.tagline ?? '').trim().slice(0, 200),
    benefits,
    features,
    amount_cents,
    recommended: input.recommended === true || input.recommended === 'on',
    active: input.active === true || input.active === 'on',
  };
}
