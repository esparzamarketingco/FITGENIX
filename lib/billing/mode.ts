import 'server-only';

/**
 * Cómo cobra FITGENIX.
 * - manual (por defecto): el cliente paga por Zelle u otro medio fuera de la app, avisa en la app y un admin
 *   confirma el pago. El acceso dura los meses pagados. Stripe queda apagado.
 * - stripe: suscripciones con tarjeta y renovación automática (Checkout + webhooks).
 */
export type PaymentsMode = 'manual' | 'stripe';
export function paymentsMode(): PaymentsMode {
  return process.env.PAYMENTS_MODE === 'stripe' ? 'stripe' : 'manual';
}
