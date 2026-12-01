import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Brand } from '@/components/Brand';
import { CheckoutForm } from './CheckoutForm';
import { getMembership, requireUser } from '@/lib/auth';
import { money } from '@/lib/billing/format';
import { fullName, type Plan } from '@/lib/types';

export const metadata = { title: 'Confirmar membresía' };

export default async function SubscribePage({ params, searchParams }: { params: Promise<{ plan: string }>; searchParams: Promise<{ checkout?: string }> }) {
  const { plan: planId } = await params;
  const { checkout } = await searchParams;
  const { supabase, user, profile } = await requireUser(`/subscribe/${planId}`);
  if (profile.role === 'admin') redirect('/admin');
  const { data } = await supabase.from('membership_plans').select('*').eq('id', planId).eq('active', true).maybeSingle();
  const plan = data as Plan | null;
  if (!plan) notFound();
  const m = await getMembership(user.id);
  if (m.subscription_id && m.status && !['canceled', 'incomplete_expired'].includes(m.status)) redirect('/dashboard/membership?notice=already');
  const { data: settings } = await supabase.from('billing_settings').select('trial_days').eq('id', true).single();
  const trial = settings?.trial_days ?? 0;

  return (
    <main className="authwrap">
      <div className="authcard stack" style={{ maxWidth: 520 }}>
        <div style={{ display: 'flex', justifyContent: 'center' }}><Brand /></div>
        <div className="card gold stack">
          <div><p className="eyebrow">Paso 1 de 2 · Confirma tu compra</p><h1 className="display" style={{ fontSize: 32, marginTop: 6 }}>{plan.name}</h1></div>
          {checkout === 'canceled' && <p className="alert info">No se realizó ningún cobro. Puedes intentarlo de nuevo cuando quieras.</p>}
          <dl className="kv">
            <dt>Cliente</dt><dd>{fullName(profile)}</dd>
            <dt>Correo</dt><dd>{profile.email}</dd>
            <dt>Membresía</dt><dd>{plan.name}</dd>
            <dt>Precio mensual</dt><dd>{money(plan.amount_cents)} USD{trial > 0 ? ` (después de ${trial} días gratis)` : ''}</dd>
            <dt>Impuestos</dt><dd>Se calculan en el siguiente paso según tu dirección de facturación.</dd>
            <dt>Pago</dt><dd>Tarjeta de crédito o débito en la página segura de Stripe. FITGENIX nunca ve ni guarda los datos de tu tarjeta.</dd>
          </dl>
          <hr className="divider" />
          <div className="small muted stack-sm">
            <p><strong>Cobro recurrente:</strong> al continuar autorizas a FITGENIX a cobrar {money(plan.amount_cents)} USD más impuestos {trial > 0 ? `al terminar la prueba y ` : 'hoy y '}cada mes en la misma fecha, de forma automática, hasta que canceles.</p>
            <p>Cancela en cualquier momento desde MY MEMBERSHIP. El acceso se mantiene hasta el final del periodo ya pagado; no hay reembolsos parciales. Tus datos, fotos e historial se conservan.</p>
          </div>
          <CheckoutForm planId={plan.id} />
          <Link href="/#pricing" className="small muted" style={{ textAlign: 'center' }}>Ver otros planes</Link>
        </div>
      </div>
    </main>
  );
}
