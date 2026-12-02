'use client';
import Link from 'next/link';
import { useActionState } from 'react';
import { requestManualPayment } from '@/app/billing/manual-actions';
import { FormMessage, SubmitButton, type FormState } from '@/components/ui';

export function ManualPayForm({ planId }: { planId: string }) {
  const [state, action] = useActionState<FormState, FormData>(requestManualPayment.bind(null, planId), null);
  return (
    <form action={action} className="stack">
      <label className="field">¿Cómo pagaste?
        <select className="input" name="method" defaultValue="zelle">
          <option value="zelle">Zelle</option>
          <option value="other">Otro medio acordado</option>
        </select>
      </label>
      <label className="field">Nombre de quien envió el pago o número de confirmación
        <input className="input" name="reference" required minLength={3} maxLength={200} placeholder="Ej. Juan Pérez · confirmación 8F2K…" />
      </label>
      <label className="check" style={{ alignItems: 'flex-start' }}>
        <input type="checkbox" name="accept" required style={{ marginTop: 2 }} />
        <span className="small">Acepto los <Link href="/legal/terms" className="lime-text" target="_blank">Términos de la membresía</Link>, la <Link href="/legal/cancellation" className="lime-text" target="_blank">Política de cancelación</Link> y la <Link href="/legal/privacy" className="lime-text" target="_blank">Política de privacidad</Link>.</span>
      </label>
      <FormMessage state={state} />
      <SubmitButton className="btn primary block xl" pendingText="Enviando aviso…">YA ENVIÉ MI PAGO</SubmitButton>
    </form>
  );
}
