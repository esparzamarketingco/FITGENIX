import Link from 'next/link';
import { money } from '@/lib/billing/format';
import type { Plan } from '@/lib/types';
import { LEGAL_PAGES_PUBLIC } from '@/lib/legal';

export function PricingCards({ plans, signedIn, currentPlan, manual = false }: { plans: Plan[]; signedIn: boolean; currentPlan?: string | null; manual?: boolean }) {
  if (!plans.length) return <div className="empty">Los planes estarán disponibles muy pronto.</div>;
  return (
    <div className="plans">
      {plans.map((p) => {
        const target = `/subscribe/${p.id}`;
        const href = signedIn ? target : `/registro?next=${encodeURIComponent(target)}`;
        const isCurrent = currentPlan === p.id;
        return (
          <article key={p.id} className={`glass${p.recommended ? ' featured' : ''}`} aria-label={p.name}>
            {p.recommended && <span className="ribbon">RECOMENDADO</span>}
            <div className="stack-sm">
              <h3 className="plan-name">{p.name}</h3>
              {p.tagline && <p className="small muted">{p.tagline}</p>}
            </div>
            <div className="price"><b>{money(p.amount_cents)}</b><span className="muted">USD / mes</span></div>
            <ul>{p.benefits.map((b) => <li key={b}>{b}</li>)}</ul>
            <div style={{ marginTop: 'auto' }} className="stack-sm">
              {isCurrent ? (
                <Link href="/dashboard/membership" className="btn block xl">TU PLAN ACTUAL</Link>
              ) : (
                <Link href={href} className={`btn block xl ${p.recommended ? 'primary' : ''}`}>SUBSCRIBE NOW</Link>
              )}
              {manual ? (
              <p className="fine">
                <strong>Pago mensual por Zelle:</strong> {money(p.amount_cents)} USD por mes. Sin cobros automáticos ni contratos: tu acceso dura el mes pagado y lo renuevas con el siguiente pago.
                Tus datos se conservan aunque tu membresía venza.
                {LEGAL_PAGES_PUBLIC && <>{' '}<Link href="/legal/terms">Términos de la membresía</Link> · <Link href="/legal/cancellation">Política de cancelación</Link></>}
              </p>
              ) : (
              <p className="fine">
                <strong>Renovación automática:</strong> se cobra {money(p.amount_cents)} USD cada mes, más impuestos aplicables, con tarjeta de crédito o débito hasta que canceles.
                Cancela cuando quieras y conserva el acceso hasta el final del periodo pagado. Sin reembolsos parciales.
                {LEGAL_PAGES_PUBLIC && <>{' '}<Link href="/legal/terms">Términos de suscripción</Link> · <Link href="/legal/cancellation">Política de cancelación</Link></>}
              </p>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
