'use client';
import { useActionState, useState } from 'react';
import { saveManualSettings } from '@/app/admin/actions';
import { FormMessage, SubmitButton, type FormState } from '@/components/ui';

type Action = (state: FormState, form: FormData) => Promise<FormState>;
type PlanOpt = { id: string; name: string; amount_cents: number };

/** Registrar/confirmar un pago manual: plan, meses, monto recibido, forma de pago y referencia. */
export function GrantForm({ action, plans, defaultPlan, defaultReference = '', defaultMethod = 'zelle', label = 'Confirmar pago y activar' }: {
  action: Action; plans: PlanOpt[]; defaultPlan: string; defaultReference?: string; defaultMethod?: string; label?: string;
}) {
  const [state, run] = useActionState<FormState, FormData>(action, null);
  const [planId, setPlan] = useState(defaultPlan);
  const [months, setMonths] = useState(1);
  const [method, setMethod] = useState(defaultMethod);
  const plan = plans.find((p) => p.id === planId);
  const suggested = method === 'courtesy' ? '0' : plan ? ((plan.amount_cents * months) / 100).toFixed(2) : '';
  const [amount, setAmount] = useState<string | null>(null); // null = usar el sugerido
  return (
    <form action={run} className="stack-sm">
      <div className="grid g2">
        <label className="field">Plan
          <select className="input sm" name="plan_id" value={planId} onChange={(e) => { setPlan(e.target.value); setAmount(null); }}>
            {plans.map((p) => <option key={p.id} value={p.id}>{p.name} · ${(p.amount_cents / 100).toFixed(2)}/mes</option>)}
          </select>
        </label>
        <label className="field">Meses pagados
          <select className="input sm" name="months" value={months} onChange={(e) => { setMonths(Number(e.target.value)); setAmount(null); }}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label className="field">Monto recibido (USD)
          <input className="input sm" name="amount" inputMode="decimal" value={amount ?? suggested} onChange={(e) => setAmount(e.target.value)} required />
        </label>
        <label className="field">Forma de pago
          <select className="input sm" name="method" value={method} onChange={(e) => { setMethod(e.target.value); setAmount(null); }}>
            <option value="zelle">Zelle</option><option value="cash">Efectivo</option><option value="other">Otro medio</option><option value="courtesy">Cortesía (sin cobro)</option>
          </select>
        </label>
      </div>
      <label className="field">Referencia (remitente o confirmación)<input className="input sm" name="reference" maxLength={200} defaultValue={defaultReference} /></label>
      <FormMessage state={state} />
      <SubmitButton className="btn sm primary" pendingText="Registrando…">{label}</SubmitButton>
    </form>
  );
}

export function PayeeForm({ name, contact, instructions }: { name: string; contact: string; instructions: string }) {
  const [state, run] = useActionState<FormState, FormData>(saveManualSettings, null);
  return (
    <form action={run} className="card stack">
      <h2>Datos para recibir pagos</h2>
      <div className="grid g2">
        <label className="field">A nombre de (como aparece en Zelle)<input className="input" name="manual_payee_name" maxLength={100} defaultValue={name} /></label>
        <label className="field">Correo o teléfono de Zelle<input className="input" name="manual_payee_contact" maxLength={100} defaultValue={contact} required /></label>
      </div>
      <label className="field">Instrucciones adicionales (opcional)
        <textarea className="input" name="manual_instructions" rows={3} maxLength={1000} defaultValue={instructions} placeholder="Ej. Escribe tu correo de FITGENIX en la nota del pago." />
      </label>
      <p className="tiny dim">Los clientes con sesión iniciada ven estos datos al elegir un plan.</p>
      <FormMessage state={state} />
      <SubmitButton>Guardar datos de pago</SubmitButton>
    </form>
  );
}
