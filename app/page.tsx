import Link from 'next/link';
import { Brand } from '@/components/Brand';
import { Footer } from '@/components/Footer';
import { PricingCards } from '@/components/PricingCards';
import { Food3D } from '@/components/plans/Food3D';
import { Muscle3D } from '@/components/plans/Muscle3D';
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
            <Link href="#coach" className="btn ghost sm hide-sm">Tu coach</Link>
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
                <span className="chip lime">Músculos en 3D</span>
                <span className="chip">Plan alimenticio de tu coach</span>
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
                  <div className="muscle-stage" style={{ padding: '8px 4px 2px' }}><Muscle3D group="cuadriceps" size={190} /></div>
                  <div className="mini-row"><span className="lime-text">●</span><div className="grow"><b>Sentadilla con barra</b><div className="tiny muted">4 × 8 · cuádriceps</div></div></div>
                  <div className="mini-row"><span className="muted">○</span><div className="grow"><b>Hip thrust</b><div className="tiny muted">3 × 12</div></div></div>
                </div>
              </div>
              <div className="chip3d a"><span className="v">3 planes</span>STARTER · PRO · ELITE</div>
              <div className="chip3d b"><span className="v">3D</span>el músculo que trabajas</div>
            </div>
          </div>
        </section>
        <section id="ejercicios" className="section">
          <div className="container stack" style={{ gap: 24 }}>
            <div style={{ maxWidth: 640 }}>
              <p className="eyebrow">Incluido en todos los planes</p>
              <h2>Mira el músculo que trabajas, <span className="lime-text">en 3D</span></h2>
              <p className="muted">Tu coach arma tu rutina y tu plan alimenticio. En cada ejercicio ves, de frente y de espalda, el músculo que se trabaja; en cada comida, los alimentos y sus cantidades.</p>
            </div>
            <div className="feature-grid">
              <div className="glass feature">
                <div className="row" style={{ gap: 8, justifyContent: 'center' }}>
                  <Muscle3D group="pecho" size={120} /><Muscle3D group="espalda" size={120} />
                </div>
                <h3>Músculo en 3D</h3><p className="small muted">Pecho, espalda, hombros, brazos, piernas, glúteos y core: se ilumina el que trabaja cada ejercicio.</p>
              </div>
              <div className="glass feature">
                <div className="row" style={{ gap: 8, justifyContent: 'center' }}>
                  {[{ name: 'Pollo', icon: '🍗', category: 'Proteínas' }, { name: 'Arroz', icon: '🍚', category: 'Carbohidratos' }, { name: 'Aguacate', icon: '🥑', category: 'Grasas saludables' }, { name: 'Brócoli', icon: '🥦', category: 'Verduras y fibra' }].map((f) => <Food3D key={f.name} food={f} size={58} />)}
                </div>
                <h3>Plan alimenticio</h3><p className="small muted">Cada comida con sus alimentos, cantidades, calorías y macros. Incluido en PRO y ELITE.</p>
              </div>
              <div className="glass feature"><span className="ico">✓</span><h3>Rutina de tu coach</h3><p className="small muted">Series, repeticiones, peso sugerido y descanso de cada ejercicio, día por día, con indicaciones para cuidar tu postura.</p></div>
            </div>
          </div>
        </section>
        <section id="coach" className="section">
          <div className="container coach-split">
            <div className="coach-photo">
              <img src="/brand/coach-victor-esparza.webp" alt="Victor Esparza, coach de FITGENIX, entrenando con mancuernas" width={900} height={1600} loading="lazy" decoding="async" />
            </div>
            <div className="stack" style={{ gap: 14 }}>
              <p className="eyebrow">Conoce a tu coach</p>
              <h2>Victor <span className="lime-text">Esparza</span></h2>
              <p className="muted">Detrás de FITGENIX hay una persona real. Yo armo tu rutina y tu plan alimenticio a tu medida, reviso tu avance y ajusto el plan contigo cuando lo necesitas.</p>
              <ul className="coach-points">
                <li>Rutina personalizada día por día, con series, repeticiones y descanso.</li>
                <li>Plan alimenticio con cantidades y macros (planes PRO y ELITE).</li>
                <li>Cada ejercicio te muestra en 3D el músculo que trabajas.</li>
              </ul>
              <div className="row">
                <Link href="#pricing" className="btn primary">EMPIEZA CON TU COACH</Link>
                <a href="https://www.instagram.com/victoresparzardz/" className="btn ig-link" target="_blank" rel="noopener noreferrer" aria-label="Ver el perfil de Instagram de Victor Esparza (@victoresparzardz)">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" /></svg>
                  @victoresparzardz
                </a>
              </div>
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
