'use client';
import { useActionState } from 'react';
import { saveSettings, syncAllPlans } from '@/app/admin/actions';
import { FormMessage, SubmitButton, type FormState } from '@/components/ui';

export function SettingsForm({ grace, trial }: { grace: number; trial: number }) {
  const [state, action] = useActionState<FormState, FormData>(saveSettings, null);
  return (
    <form action={action} className="card stack">
      <h2>Reglas de cobro</h2>
      <div className="grid g2">
        <label className="field">Periodo de gracia tras un pago fallido (días)<input className="input" type="number" min={0} max={30} name="grace_period_days" defaultValue={grace} /></label>
        <label className="field">Prueba gratuita para nuevas suscripciones (días, 0 = sin prueba)<input className="input" type="number" min={0} max={30} name="trial_days" defaultValue={trial} /></label>
      </div>
      <p className="tiny dim">Los reintentos automáticos de cobro se configuran en Stripe (Billing › Revenue recovery). La gracia mantiene el acceso mientras Stripe reintenta.</p>
      <FormMessage state={state} />
      <SubmitButton>Guardar reglas</SubmitButton>
    </form>
  );
}

export function SyncAllButton() {
  const [state, action] = useActionState<FormState, FormData>(() => syncAllPlans(), null);
  return (
    <form action={action} className="stack-sm">
      <SubmitButton className="btn" pendingText="Sincronizando…">Sincronizar todo con Stripe</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
