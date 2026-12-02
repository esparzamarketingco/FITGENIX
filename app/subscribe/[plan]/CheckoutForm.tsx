'use client';
import Link from 'next/link';
import { useActionState } from 'react';
import { startCheckout } from '@/app/billing/actions';
import { FormMessage, SubmitButton, type FormState } from '@/components/ui';

export function CheckoutForm({ planId }: { planId: string }) {
  const [state, action] = useActionState<FormState, FormData>(startCheckout.bind(null, planId), null);
  return (
    <form action={action} className="stack">
      <label className="check" style={{ alignItems: 'flex-start' }}>
        <input type="checkbox" name="accept" required style={{ marginTop: 2 }} />
        <span className="small">Acepto el cobro mensual recurrente, los <Link href="/legal/terms" className="lime-text" target="_blank">Términos de suscripción</Link>, la <Link href="/legal/cancellation" className="lime-text" target="_blank">Política de cancelación</Link> y la <Link href="/legal/privacy" className="lime-text" target="_blank">Política de privacidad</Link>.</span>
      </label>
      <FormMessage state={state} />
      <SubmitButton className="btn primary block xl" pendingText="Abriendo pago seguro…">CONTINUAR AL PAGO SEGURO</SubmitButton>
    </form>
  );
}
