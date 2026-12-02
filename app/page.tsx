import Link from 'next/link';
import { Brand } from '@/components/Brand';
import { Footer } from '@/components/Footer';
import { PricingCards } from '@/components/PricingCards';
import { getMembership, getSession, homeFor } from '@/lib/auth';
import { getPublicPlans } from '@/lib/plans-public';
import { paymentsMode } from '@/lib/billing/mode';

export default async function Home() {
  const [{ user, profile }, plans] = await Promise.all([getSession(), getPublicPlans()]);
  const membership = user ? await getMembership(user.id) : null;
  const manual = paymentsMode() === 'manual';
  return (
    <>
      <header className="topnav">
        <div className="container">
          <Brand />
          <nav className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
            <Link href="#pricing" className="btn ghost sm hide-sm">Planes</Link>
            {user ? <Link href={homeFor(profile)} className="btn primary sm">Mi cuenta</Link>
              : <><Link href="/login" className="btn ghost sm">Entrar</Link><Link href="/registro" className="btn primary sm">Crear cuenta</Link></>}
          </nav>
        </div>
      </header>
      <main>
        <section className="hero">
          <div className="container stack">
            <p className="eyebrow">Entrenamiento · Nutrición · Progreso</p>
            <h1>Tu mejor versión, <span className="gold-text">cada mes</span></h1>
            <p className="lead">{manual ? 'Elige tu membresía FITGENIX, paga por Zelle y empieza hoy. Sin contratos ni cobros automáticos.' : 'Elige tu membresía FITGENIX, paga de forma segura con tarjeta y empieza hoy. Sin contratos: cancela cuando quieras.'}</p>
            <div className="row"><Link href="#pricing" className="btn primary xl">VER PLANES</Link></div>
          </div>
        </section>
        <section id="pricing" className="section pricing-bg">
          <div className="container stack" style={{ gap: 28 }}>
            <div style={{ textAlign: 'center' }}>
              <p className="eyebrow">Membresías mensuales en USD</p>
              <h2>Elige tu plan</h2>
              <p className="muted">{manual ? 'Precios en dólares estadounidenses. Pagas mes a mes por Zelle.' : 'Precios en dólares estadounidenses. Los impuestos se calculan en el pago según tu dirección.'}</p>
            </div>
            <PricingCards plans={plans} signedIn={!!user} currentPlan={membership?.has_access ? membership.plan_id : null} manual={manual} />
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
