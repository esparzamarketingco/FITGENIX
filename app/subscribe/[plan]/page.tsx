import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Brand } from '@/components/Brand';
import { CheckoutForm } from './CheckoutForm';
import { ManualPayForm } from './ManualPayForm';
import { getMembership, requireUser } from '@/lib/auth';
import { date, money } from '@/lib/billing/format';
import { paymentsMode } from '@/lib/billing/mode';
import { fullName, type ManualRequest, type Plan } from '@/lib/types';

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
  if (paymentsMode() === 'manual') return <ManualSubscribe plan={plan} name={fullName(profile)} email={profile.email} userId={user.id} accessEnd={m.has_access ? m.current_period_end : null} currentPlan={m.has_access ? m.plan_id : null} />;
  const { data: settings } = await supabase.from('billing_settings').select('trial_days').eq('id', true).single();
  const trial = settings?.trial_days ?? 0;

  return (
    <main className="authwrap">
      <div className="authcard stack" style={{ maxWidth: 520 }}>
        <div style={{ display: 'flex', justifyContent: 'center' }}><Brand /></div>
        <div className="card lime stack">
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

/** Pago fuera de la app: instrucciones de Zelle y aviso "ya pagué". El acceso lo activa un admin al verificar el pago. */
async function ManualSubscribe({ plan, name, email, userId, accessEnd, currentPlan }: { plan: Plan; name: string; email: string; userId: string; accessEnd: string | null; currentPlan: string | null }) {
  const { supabase } = await requireUser(`/subscribe/${plan.id}`);
  const [{ data: settings }, { data: pendingRow }] = await Promise.all([
    supabase.from('billing_settings').select('manual_payee_name, manual_payee_contact, manual_instructions').eq('id', true).single(),
    supabase.from('manual_payment_requests').select('*').eq('user_id', userId).eq('status', 'pending').maybeSingle(),
  ]);
  const pending = pendingRow as ManualRequest | null;
  const ready = !!settings?.manual_payee_contact;
  const renewing = currentPlan === plan.id;
  return (
    <main className="authwrap">
      <div className="authcard stack" style={{ maxWidth: 560 }}>
        <div style={{ display: 'flex', justifyContent: 'center' }}><Brand /></div>
        <div className="card lime stack">
          <div><p className="eyebrow">{renewing ? 'Renueva tu membresía' : 'Activa tu membresía'}</p><h1 className="display" style={{ fontSize: 32, marginTop: 6 }}>{plan.name}</h1></div>
          {renewing && accessEnd && <p className="alert info">Tu acceso actual llega hasta el {date(accessEnd)}. Si pagas otro mes ahora, se suma a esa fecha.</p>}
          <dl className="kv">
            <dt>Cliente</dt><dd>{name}</dd>
            <dt>Correo</dt><dd>{email}</dd>
            <dt>Membresía</dt><dd>{plan.name}</dd>
            <dt>Monto a enviar</dt><dd><strong>{money(plan.amount_cents)} USD</strong> por mes</dd>
          </dl>
          {pending ? (
            <p className="alert info">Ya nos avisaste de un pago de {money(pending.amount_cents)} el {date(pending.created_at)}. Lo estamos verificando; tu acceso se activa en cuanto lo confirmemos. <Link href="/dashboard/membership" style={{ textDecoration: 'underline' }}>Ver MY MEMBERSHIP</Link></p>
          ) : !ready ? (
            <p className="alert info">Los datos de pago se están configurando. Escríbenos para completar tu inscripción.</p>
          ) : (
            <>
              <hr className="divider" />
              <div className="stack-sm">
                <p className="eyebrow">Paso 1 · Envía tu pago por Zelle</p>
                <figure className="zelle-qr">
                  <img src="/brand/zelle-qr.png" alt="Código QR de Zelle para enviar tu pago a FITGENIX" width={896} height={896} loading="lazy" decoding="async" />
                  <figcaption className="small muted">Escanéalo con la cámara de tu celular o desde Zelle en la app de tu banco. También puedes usar los datos de abajo.</figcaption>
                </figure>
                <dl className="kv">
                  {settings?.manual_payee_name && <><dt>A nombre de</dt><dd>{settings.manual_payee_name}</dd></>}
                  <dt>Correo o teléfono de Zelle</dt><dd className="mono">{settings?.manual_payee_contact}</dd>
                  <dt>Monto</dt><dd>{money(plan.amount_cents)} USD</dd>
                  <dt>Nota del pago</dt><dd>{plan.name} · {email}</dd>
                </dl>
                {settings?.manual_instructions && <p className="small muted" style={{ whiteSpace: 'pre-line' }}>{settings.manual_instructions}</p>}
              </div>
              <hr className="divider" />
              <p className="eyebrow">Paso 2 · Avísanos que ya pagaste</p>
              <ManualPayForm planId={plan.id} />
              <p className="tiny dim">No hay cobros automáticos: tu membresía dura un mes desde que confirmamos el pago y la renuevas enviando el siguiente. Tus datos, fotos e historial se conservan aunque tu membresía venza.</p>
            </>
          )}
          <Link href="/#pricing" className="small muted" style={{ textAlign: 'center' }}>Ver otros planes</Link>
        </div>
      </div>
    </main>
  );
}
