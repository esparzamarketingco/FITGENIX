import 'server-only';
import Stripe from 'stripe';
import { isLiveKey } from './billing/logic';

let client: Stripe | null = null;

/** Cliente de Stripe del servidor. La clave secreta solo vive en variables de entorno del servidor. */
export function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error('Falta STRIPE_SECRET_KEY en el servidor.');
  if (!/^(sk|rk)_(test|live)_/.test(key)) throw new Error('STRIPE_SECRET_KEY no parece una clave secreta de Stripe.');
  client ??= new Stripe(key, { maxNetworkRetries: 2, appInfo: { name: 'FITGENIX' } });
  return client;
}

export function stripeIsLive() {
  return isLiveKey(process.env.STRIPE_SECRET_KEY ?? '');
}

export const billingFlags = {
  /** Stripe Tax: calcula y cobra impuestos según la dirección del cliente. Requiere activar Stripe Tax y registrar tus jurisdicciones. */
  automaticTax: process.env.STRIPE_AUTOMATIC_TAX === 'true',
  /** Casilla obligatoria de Términos en Checkout. Requiere la URL de Términos configurada en Stripe > Settings > Public details. */
  requireTerms: process.env.STRIPE_REQUIRE_TERMS === 'true',
};
