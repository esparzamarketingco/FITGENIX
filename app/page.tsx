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
          <Brand sub="" />
          <nav className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
            <Link href="#pricing" className="btn ghost sm hide-sm">Planes</Link>
            {user ? <Link href={homeFor(profile)} className="btn primary sm">Mi cuenta</Link>
              : <><Link href="/login" className="btn ghost sm">Entrar</Link><Link href="/registro" className="btn primary sm">Crear cuenta</Link></>}
          </nav>
        </div>
      </header>
      <main>
        <section className="hero">
          <div className="container hero-grid">
            <div className="stack" style={{ gap: 18 }}>
              <h1 style={{ margin: 0 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="hero-logo" src="/brand/fitgenix-logo.webp" alt="FITGENIX Fitness" width={1600} height={476} fetchPriority="high" />
              </h1>
              <p className="eyebrow">Entrenamiento · Nutrición · Progreso</p>
              <p className="hero-title">Tu mejor versión, <span className="lime-text">cada mes</span></p>
              <p className="lead">{manual ? 'Elige tu membresía FITGENIX, paga por Zelle y empieza hoy. Sin contratos ni cobros automáticos.' : 'Elige tu membresía FITGENIX, paga de forma segura con tarjeta y empieza hoy. Sin contratos: cancela cuando quieras.'}</p>
              <div className="row">
                <Link href="#pricing" className="btn primary xl">VER PLANES</Link>
                <Link href="#ejercicios" className="btn xl">Ver cómo funciona</Link>
              </div>
              <div className="hero-badges">
                <span className="chip lime">▶ Videos de cada ejercicio</span>
                <span className="chip">Planes desde STARTER</span>
                <span className="chip">Sin contratos</span>
              </div>
            </div>
            <div className="stage" aria-hidden>
              <div className="phone">
                <div className="phone-screen">
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <span className="tiny muted mono">HOY · PIERNAS</span>
                    <span className="chip lime" style={{ height: 22, fontSize: 11 }}>EN CURSO</span>
                  </div>
                  <div className="ring"><span>72%</span></div>
                  <div className="pv"><span className="video-btn" style={{ width: 46, height: 46 }}><svg width="18" height="18" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor" /></svg></span></div>
                  <div className="mini-row"><span className="lime-text">●</span><div className="grow"><b>Sentadilla con barra</b><div className="tiny muted">4 × 8 · técnica en video</div></div></div>
                  <div className="mini-row"><span className="muted">○</span><div className="grow"><b>Hip thrust</b><div className="tiny muted">3 × 12</div></div></div>
                </div>
              </div>
              <div className="chip3d a"><span className="v">3 planes</span>STARTER · PRO · ELITE</div>
              <div className="chip3d b"><span className="v">▶ Video</span>técnica paso a paso</div>
            </div>
          </div>
        </section>
        <section id="ejercicios" className="section">
          <div className="container stack" style={{ gap: 24 }}>
            <div style={{ maxWidth: 640 }}>
              <p className="eyebrow">Incluido en todos los planes</p>
              <h2>Aprende la técnica <span className="lime-text">con video</span></h2>
              <p className="muted">Cada ejercicio de tu rutina trae un video de YouTube que muestra cómo hacerlo bien, paso a paso. Lo ves desde tu teléfono en el gimnasio.</p>
            </div>
            <div className="feature-grid">
              <div className="glass feature"><span className="ico">▶</span><h3>Video de cada ejercicio</h3><p className="small muted">Toca el video y míralo ahí mismo, sin salir de tu cuenta.</p></div>
              <div className="glass feature"><span className="ico">◎</span><h3>Por grupo muscular</h3><p className="small muted">Pecho, espalda, piernas, glúteos, hombros, brazos y core.</p></div>
              <div className="glass feature"><span className="ico">✓</span><h3>Puntos clave</h3><p className="small muted">Indicaciones cortas para cuidar tu postura y evitar lesiones.</p></div>
            </div>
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
