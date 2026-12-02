'use client';
import { useActionState } from 'react';
import { savePlan } from '@/app/admin/actions';
import { FEATURES } from '@/lib/billing/plans';
import { FormMessage, SubmitButton, type FormState } from '@/components/ui';
import type { Plan } from '@/lib/types';

export function PlanEditor({ plan, manual = false }: { plan: Plan; manual?: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(savePlan.bind(null, plan.id), null);
  return (
    <form action={action} className={`card stack${plan.recommended ? ' lime' : ''}`}
      onSubmit={(e) => {
        const price = String(new FormData(e.currentTarget).get('price') ?? '');
        if (Math.round(Number(price.replace(/[$,\s]/g, '')) * 100) !== plan.amount_cents
          && !confirm(manual ? 'El nuevo precio aplica a los próximos pagos; lo ya pagado no cambia. ¿Continuar?' : 'Cambiar el precio crea un precio nuevo en Stripe. Los suscriptores actuales conservan su precio; los nuevos pagarán el nuevo. ¿Continuar?')) e.preventDefault();
      }}>
      <div className="card-head" style={{ marginBottom: 0 }}>
        <h2 className="mono tiny">{plan.id.toUpperCase()}</h2>
        {!manual && <span className={`chip ${plan.stripe_price_id ? 'ok' : 'warn'}`}>{plan.stripe_price_id ? 'Sincronizado con Stripe' : 'Sin sincronizar'}</span>}
      </div>
      <label className="field">Nombre<input className="input" name="name" defaultValue={plan.name} maxLength={60} required /></label>
      <label className="field">Descripción corta<input className="input" name="tagline" defaultValue={plan.tagline} maxLength={200} /></label>
      <label className="field">Precio mensual (USD)<input className="input" name="price" inputMode="decimal" defaultValue={(plan.amount_cents / 100).toFixed(2)} required /></label>
      <label className="field">Beneficios (uno por línea)<textarea className="input" name="benefits" rows={5} defaultValue={plan.benefits.join('\n')} /></label>
      <fieldset className="stack-sm" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="small muted" style={{ fontWeight: 600, marginBottom: 6 }}>Funciones incluidas (controlan el acceso)</legend>
        {FEATURES.map((f) => (
          <label key={f.key} className="check"><input type="checkbox" name="features" value={f.key} defaultChecked={plan.features.includes(f.key)} />{f.label}</label>
        ))}
      </fieldset>
      <div className="row">
        <label className="check"><input type="checkbox" name="recommended" defaultChecked={plan.recommended} />Recomendado</label>
        <label className="check"><input type="checkbox" name="active" defaultChecked={plan.active} />A la venta</label>
      </div>
      {!manual && plan.stripe_price_id && <p className="tiny dim mono">{plan.stripe_product_id} · {plan.stripe_price_id}</p>}
      <FormMessage state={state} />
      <SubmitButton pendingText="Guardando…">{manual ? 'Guardar plan' : 'Guardar y sincronizar con Stripe'}</SubmitButton>
    </form>
  );
}
