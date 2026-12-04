import Link from 'next/link';
import { Brand } from '@/components/Brand';
import { Footer } from '@/components/Footer';
import { PricingCards } from '@/components/PricingCards';
import { Food3D } from '@/components/plans/Food3D';
import { Muscle3D } from '@/components/plans/Muscle3D';
import { getMembership, getSession, homeFor } from '@/lib/auth';
import { getPublicPlans } from '@/lib/plans-public';
import { paymentsMode } from '@/lib/billing/mode';

// Ejemplo ilustrativo de la rutina que ve el cliente en su app (solo para la portada).
const DEMO_DAYS = ['Día 1 · Pecho', 'Día 2', 'Día 3', 'Día 4'];
const DEMO_EXERCISES = [
  { name: 'Press de banca', group: 'pecho', label: 'Pecho', sets: 4, reps: '8-10', rest: '90 s' },
  { name: 'Press inclinado con mancuernas', group: 'pecho', label: 'Pecho', sets: 3, reps: '10-12', rest: '75 s' },
  { name: 'Elevaciones laterales', group: 'hombros', label: 'Hombros', sets: 3, reps: '12-15', rest: '60 s' },
  { name: 'Extensión de tríceps en polea', group: 'triceps', label: 'Tríceps', sets: 3, reps: '12', rest: '60 s' },
];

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
            </div>
            <div className="stage" aria-hidden>
              <div className="phone">
                <div className="phone-screen">
                  <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
                    <span className="tiny muted mono">MI RUTINA DE HOY</span>
                    <span className="chip lime" style={{ height: 22, fontSize: 11 }}>4 ejercicios</span>
                  </div>
                  <div className="phone-days">
                    {DEMO_DAYS.map((d, i) => <span key={d} className={i === 0 ? 'on' : undefined}>{d}</span>)}
                  </div>
                  {DEMO_EXERCISES.map((e, i) => (
                    <div key={e.name} className="ex-mini">
                      <span className="ex-mini-fig"><Muscle3D group={e.group} size={54} /><span className="ex-mini-num">{i + 1}</span></span>
                      <div className="stack-sm" style={{ gap: 4, minWidth: 0 }}>
                        <b>{e.name}</b>
                        <span className="chip lime ex-mini-chip">{e.label}</span>
                        <span className="tiny muted" style={{ whiteSpace: 'nowrap' }}>{e.sets} × {e.reps} · {e.rest} descanso</span>
                      </div>
                    </div>
                  ))}
                  <div className="alert ok small" style={{ padding: '8px 10px', fontSize: 11.5 }}><b>Cardio:</b> caminadora · 15 min · intensidad moderada</div>
                </div>
              </div>
            </div>
          </div>
        </section>
        <section id="ejercicios" className="section">
          <div className="container stack" style={{ gap: 24 }}>
            <div className="feature-grid">
              <div className="glass feature">
                <div className="row" style={{ gap: 8, justifyContent: 'center' }}>
                  <Muscle3D group="pecho" size={120} /><Muscle3D group="espalda" size={120} />
                </div>
                <h3>Plan de ejercicios</h3><p className="small muted">Pecho, espalda, hombros, brazos, piernas, glúteos y core: se ilumina el que trabaja cada ejercicio.</p>
              </div>
              <div className="glass feature">
                <div className="row" style={{ gap: 8, justifyContent: 'center' }}>
                  {[{ name: 'Pollo', icon: '🍗', category: 'Proteínas' }, { name: 'Arroz', icon: '🍚', category: 'Carbohidratos' }, { name: 'Aguacate', icon: '🥑', category: 'Grasas saludables' }, { name: 'Brócoli', icon: '🥦', category: 'Verduras y fibra' }].map((f) => <Food3D key={f.name} food={f} size={58} />)}
                </div>
                <h3>Plan alimenticio</h3><p className="small muted">Cada comida con sus alimentos, cantidades, calorías y macros.</p>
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
              <p className="muted">Detrás de FITGENIX hay personas reales. Con la ayuda de <b className="lime-text">nutriólogos</b> y un <b className="lime-text">equipo de instructores</b>, te hacemos tu plan a tu medida: tu rutina, tu plan alimenticio y los ajustes según tu avance.</p>
              <div className="coach-team" role="list" aria-label="Tu equipo">
                <div className="coach-team-item" role="listitem">
                  <span className="coach-team-ico" aria-hidden="true">🥗</span>
                  <div><b>Nutriólogos</b><p className="small muted">Diseñan tu plan alimenticio según tu objetivo, tus gustos y tus horarios.</p></div>
                </div>
                <div className="coach-team-item" role="listitem">
                  <span className="coach-team-ico" aria-hidden="true">🏋️</span>
                  <div><b>Instructores</b><p className="small muted">Arman tu rutina según tu nivel y el equipo que tienes, cuidando tu técnica.</p></div>
                </div>
                <div className="coach-team-item" role="listitem">
                  <span className="coach-team-ico" aria-hidden="true">📈</span>
                  <div><b>Tu coach</b><p className="small muted">Revisa tu progreso y ajusta tu plan contigo cuando lo necesitas.</p></div>
                </div>
              </div>
              <ul className="coach-points">
                <li>Rutina personalizada día por día, con series, repeticiones y descanso.</li>
                <li>Plan alimenticio con cantidades y macros, en todos los planes.</li>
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
            {manual && (
              <div className="glass pay-zelle">
                <figure className="zelle-qr">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/brand/zelle-qr.png" alt="Código QR de Zelle para pagar tu membresía FITGENIX" width={896} height={896} loading="lazy" decoding="async" />
                </figure>
                <div className="stack-sm">
                  <p className="eyebrow">Opción de pago · Zelle</p>
                  <h3 style={{ margin: 0 }}>Paga escaneando este código</h3>
                  <ol className="pay-steps small muted">
                    <li>Crea tu cuenta y elige tu plan.</li>
                    <li>Escanea el código con la cámara de tu celular o desde Zelle en la app de tu banco y envía el monto de tu plan. En la nota del pago pon el correo de tu cuenta.</li>
                    <li>En la app, avísanos que ya pagaste. Activamos tu membresía en cuanto confirmamos el pago.</li>
                  </ol>
                </div>
              </div>
            )}
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
