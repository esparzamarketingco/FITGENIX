'use client';
import Link from 'next/link';
import { useActionState } from 'react';
import { startCheckout } from '@/app/billing/actions';
import { FormMessage, SubmitButton, type FormState } from '@/components/ui';
import { LEGAL_PAGES_PUBLIC } from '@/lib/legal';

export function CheckoutForm({ planId }: { planId: string }) {
  const [state, action] = useActionState<FormState, FormData>(startCheckout.bind(null, planId), null);
  return (
    <form action={action} className="stack">
      <label className="check" style={{ alignItems: 'flex-start' }}>
        <input type="checkbox" name="accept" required style={{ marginTop: 2 }} />
        {LEGAL_PAGES_PUBLIC ? (
          <span className="small">Acepto el cobro mensual recurrente, los <Link href="/legal/terms" className="lime-text" target="_blank">Términos de suscripción</Link>, la <Link href="/legal/cancellation" className="lime-text" target="_blank">Política de cancelación</Link> y la <Link href="/legal/privacy" className="lime-text" target="_blank">Política de privacidad</Link>.</span>
        ) : (
          <span className="small">Acepto el cobro mensual recurrente hasta que cancele.</span>
        )}
      </label>
      <FormMessage state={state} />
      <SubmitButton className="btn primary block xl" pendingText="Abriendo pago seguro…">CONTINUAR AL PAGO SEGURO</SubmitButton>
    </form>
  );
}
