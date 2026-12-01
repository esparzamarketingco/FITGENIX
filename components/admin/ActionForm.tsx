'use client';
import { useActionState } from 'react';
import { FormMessage, SubmitButton, type FormState } from '@/components/ui';

type Action = (state: FormState, form: FormData) => Promise<FormState>;

/** Formulario genérico de acción administrativa con motivo obligatorio y confirmación. */
export function ActionForm({ action, label, danger, confirmText, children, reasonLabel = 'Motivo (queda en el registro)', reasonRequired = true }: {
  action: Action; label: string; danger?: boolean; confirmText?: string; children?: React.ReactNode; reasonLabel?: string; reasonRequired?: boolean;
}) {
  const [state, run] = useActionState<FormState, FormData>(action, null);
  return (
    <form action={run} className="stack-sm" onSubmit={(e) => { if (confirmText && !confirm(confirmText)) e.preventDefault(); }}>
      {children}
      <label className="field">{reasonLabel}<input className="input sm" name="reason" maxLength={300} required={reasonRequired} /></label>
      <FormMessage state={state} />
      <SubmitButton className={`btn sm ${danger ? 'danger' : ''}`} pendingText="Procesando…">{label}</SubmitButton>
    </form>
  );
}
