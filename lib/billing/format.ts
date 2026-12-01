import type { SubscriptionStatus } from '../types.ts';

export function money(cents: number | null | undefined, currency = 'usd') {
  const v = (cents ?? 0) / 100;
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: currency.toUpperCase() }).format(v);
}

export function date(iso: string | null | undefined) {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('es-US', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/New_York' }).format(new Date(iso));
}

export const STATUS_LABEL: Record<SubscriptionStatus, { label: string; tone: 'ok' | 'warn' | 'bad' | '' }> = {
  incomplete: { label: 'Pago pendiente', tone: 'warn' },
  incomplete_expired: { label: 'Pago no completado', tone: 'bad' },
  trialing: { label: 'En prueba gratuita', tone: 'ok' },
  active: { label: 'Activa', tone: 'ok' },
  past_due: { label: 'Pago atrasado', tone: 'warn' },
  unpaid: { label: 'Sin pagar', tone: 'bad' },
  canceled: { label: 'Cancelada', tone: 'bad' },
  paused: { label: 'En pausa', tone: 'warn' },
};

export function statusLabel(s: string | null | undefined) {
  return (s && STATUS_LABEL[s as SubscriptionStatus]) || { label: 'Sin membresía', tone: '' as const };
}

export function cardLabel(brand: string | null | undefined, last4: string | null | undefined) {
  if (!last4) return null;
  const b = (brand ?? 'card').replace(/_/g, ' ');
  return `${b.charAt(0).toUpperCase()}${b.slice(1)} •••• ${last4}`;
}
