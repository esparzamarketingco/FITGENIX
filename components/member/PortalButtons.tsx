'use client';
import { useTransition } from 'react';
import { openPortal, type PortalFlow } from '@/app/billing/actions';

const BUTTONS: { flow: PortalFlow; label: string; cls: string; needsSub: boolean }[] = [
  { flow: 'payment_method_update', label: 'UPDATE PAYMENT METHOD', cls: 'btn primary', needsSub: false },
  { flow: 'subscription_update', label: 'CHANGE PLAN', cls: 'btn', needsSub: true },
  { flow: 'subscription_cancel', label: 'CANCEL SUBSCRIPTION', cls: 'btn danger', needsSub: true },
  { flow: 'home', label: 'VIEW INVOICES', cls: 'btn ghost', needsSub: false },
];

/** Cada botón abre el portal seguro de Stripe en el paso correspondiente. */
export function PortalButtons({ hasCustomer, canModify, canCancel }: { hasCustomer: boolean; canModify: boolean; canCancel: boolean }) {
  const [pending, start] = useTransition();
  return (
    <div className="row">
      {BUTTONS.map((b) => {
        const disabled = pending || !hasCustomer || (b.needsSub && !canModify) || (b.flow === 'subscription_cancel' && !canCancel);
        return (
          <button key={b.flow} type="button" className={b.cls} disabled={disabled} onClick={() => start(() => openPortal(b.flow))}>
            {b.label}
          </button>
        );
      })}
      {pending && <span className="small muted" role="status">Abriendo el portal seguro de Stripe…</span>}
    </div>
  );
}
