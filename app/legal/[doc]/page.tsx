import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Brand } from '@/components/Brand';
import { Footer } from '@/components/Footer';
import { paymentsMode } from '@/lib/billing/mode';
import { LEGAL_PAGES_PUBLIC } from '@/lib/legal';

// PLANTILLAS. Todo lo marcado como <P> debe completarlo FITGENIX y revisarlo un abogado antes de vender en producción.
function P({ children }: { children: React.ReactNode }) {
  return <span className="placeholder">[{children}]</span>;
}

const UPDATED = '1 de diciembre de 2026';
// Con PAYMENTS_MODE=manual los textos describen pagos por Zelle sin cobro automático; con stripe, la suscripción con tarjeta.
const MANUAL = paymentsMode() === 'manual';

const DOCS: Record<string, { title: string; body: React.ReactNode }> = {
  terms: {
    title: 'Términos de servicio y de suscripción',
    body: (
      <>
        <p>Estos términos regulan el uso de FITGENIX, operado por <P>RAZÓN SOCIAL / LLC</P>, con domicilio en <P>DIRECCIÓN, CIUDAD, ESTADO, ZIP</P>, Estados Unidos (&quot;FITGENIX&quot;). Al crear una cuenta o suscribirte aceptas estos términos.</p>
        <h2>1. Membresías y precios</h2>
        <p>Ofrecemos membresías mensuales (FITGENIX STARTER, PRO y ELITE) en dólares estadounidenses (USD). El precio vigente, sus beneficios y los impuestos aplicables se muestran antes de pagar.</p>
{MANUAL ? (<>
        <h2>2. Pago mensual</h2>
        <p>Pagas cada mes por Zelle u otro medio que acordemos, <strong>fuera de la app</strong>. No hay cobros automáticos. Tu membresía se activa cuando confirmamos que recibimos el pago y dura el periodo pagado (un mes por cada pago mensual). FITGENIX no recibe ni guarda datos de tu banco ni de tu tarjeta.</p>
        <h2>3. Confirmación del pago</h2>
        <p>Después de enviar tu pago, avísanos desde la app con el nombre de quien lo envió o el número de confirmación. Si no podemos ubicarlo, te lo diremos y la membresía no se activará hasta resolverlo.</p>
        <h2>4. Vencimiento</h2>
        <p>Si al terminar el periodo pagado no recibimos el siguiente pago, las funciones premium se pausan hasta que pagues. Te recordaremos en la app antes de la fecha de vencimiento.</p>
        <h2>5. Cambios de plan</h2>
        <p>Puedes elegir otro plan en la página de precios. El cambio aplica cuando confirmemos el pago del nuevo plan.</p>
        </>) : (<>
        <h2>2. Renovación automática y cobro recurrente</h2>
        <p>Tu membresía <strong>se renueva automáticamente cada mes</strong> y autorizas a FITGENIX a cobrar el precio de tu plan, más impuestos, a tu tarjeta de crédito o débito en cada fecha de renovación hasta que canceles. Te avisaremos antes de cada renovación. Los pagos los procesa Stripe, Inc.; FITGENIX no guarda los datos completos de tu tarjeta.</p>
        <h2>3. Prueba gratuita</h2>
        <p>Si se ofrece una prueba gratuita, al terminar se cobrará automáticamente el precio del plan, salvo que canceles antes de que termine.</p>
        <h2>4. Pagos fallidos</h2>
        <p>Si un cobro falla, te avisaremos y lo reintentaremos automáticamente. Conservarás el acceso durante un periodo de gracia de <P>N</P> días; si el pago no se recupera, las funciones premium se pausarán hasta que actualices tu método de pago.</p>
        <h2>5. Cambios de plan</h2>
        <p>Puedes cambiar de plan desde MY MEMBERSHIP. La diferencia se prorratea y se refleja en tu siguiente factura.</p>
        </>)}
        <h2>6. Cancelación y reembolsos</h2>
        <p>Consulta la <Link href="/legal/cancellation" className="lime-text">Política de cancelación</Link>.</p>
        <h2>7. Cambios de precio</h2>
        <p>Si cambiamos el precio de tu plan te avisaremos con al menos <P>30</P> días de anticipación; podrás cancelar antes de que aplique.</p>
        <h2>8. Salud</h2>
        <p>El contenido de FITGENIX es informativo y no sustituye el consejo médico. Consulta a un profesional de la salud antes de iniciar un programa de ejercicio o nutrición. <P>REVISAR CON ABOGADO</P></p>
        <h2>9. Ley aplicable</h2>
        <p>Estos términos se rigen por las leyes del estado de <P>ESTADO</P>. <P>CLÁUSULA DE ARBITRAJE / JURISDICCIÓN, SI APLICA</P></p>
        <h2>10. Contacto</h2>
        <p><P>CORREO DE SOPORTE</P> · <P>TELÉFONO</P></p>
      </>
    ),
  },
  privacy: {
    title: 'Política de privacidad',
    body: (
      <>
        <p>Esta política explica cómo <P>RAZÓN SOCIAL / LLC</P> (&quot;FITGENIX&quot;) recopila y usa tu información.</p>
        <h2>Información que recopilamos</h2>
        <ul>
          <li>Cuenta: nombre, apellido, correo electrónico y contraseña (cifrada por nuestro proveedor de autenticación).</li>
          {MANUAL ? (
            <li>Pagos: plan, fechas, montos y la referencia que nos indiques para ubicar tu pago (nombre de quien lo envió o número de confirmación). No recibimos datos de tu banco ni de tu tarjeta.</li>
          ) : (<>
            <li>Facturación: plan, estado de la suscripción, fechas, montos, y la marca y los últimos 4 dígitos de tu tarjeta. <strong>Los datos completos de la tarjeta los procesa y guarda Stripe</strong>, no FITGENIX.</li>
            <li>Dirección de facturación, para calcular impuestos (la recopila Stripe en el pago).</li>
          </>)}
          <li>Datos de uso y progreso que tú registras en la app.</li>
        </ul>
        <h2>Para qué la usamos</h2>
        <p>Para darte acceso a tu membresía, cobrar, enviarte avisos de tu cuenta y pagos, prevenir fraude y cumplir obligaciones legales y fiscales. No vendemos tu información personal. <P>AJUSTAR SI USAN ANALÍTICA O PUBLICIDAD</P></p>
        <h2>Proveedores</h2>
        <p>{MANUAL ? null : 'Stripe (pagos), '}Supabase (base de datos y autenticación), <P>PROVEEDOR DE CORREO</P> y <P>HOSTING</P>. Cada uno trata los datos según su propia política.</p>
        <h2>Conservación</h2>
        <p>Cancelar tu suscripción no borra tu cuenta, fotos ni historial. Puedes pedir la eliminación de tu cuenta escribiendo a <P>CORREO DE PRIVACIDAD</P>; conservaremos los registros de facturación que la ley exija.</p>
        <h2>Tus derechos</h2>
        <p>Según tu estado (por ejemplo, California/CCPA) puedes pedir acceso, corrección o eliminación de tus datos. <P>REVISAR CON ABOGADO SEGÚN ESTADOS DONDE VENDAN</P></p>
        <h2>Contacto</h2>
        <p><P>CORREO DE PRIVACIDAD</P> · <P>DIRECCIÓN</P></p>
      </>
    ),
  },
  cancellation: {
    title: 'Política de cancelación',
    body: (
      <>
        <h2>Cómo cancelar</h2>
        {MANUAL ? (
          <p>Como no hay cobros automáticos, para cancelar basta con <strong>no enviar el siguiente pago</strong>. No necesitas llamar ni escribir.</p>
        ) : (
          <p>Cancela en cualquier momento, en línea, desde <Link href="/dashboard/membership" className="lime-text">MY MEMBERSHIP › CANCEL SUBSCRIPTION</Link>. No necesitas llamar ni escribir.</p>
        )}
        <h2>Qué pasa al cancelar</h2>
        {MANUAL ? (
        <ul>
          <li>Conservas el acceso a todas las funciones de tu plan <strong>hasta el final del periodo ya pagado</strong>.</li>
          <li>Al terminar el periodo, las funciones premium se bloquean. <strong>Tu cuenta, fotos e historial no se borran</strong>: si vuelves a pagar, todo seguirá ahí.</li>
        </ul>
        ) : (
        <ul>
          <li>La cancelación surte efecto <strong>al final del periodo mensual ya pagado</strong>. Hasta esa fecha conservas el acceso a todas las funciones de tu plan.</li>
          <li>No se realizarán más cobros después de cancelar.</li>
          <li>Al terminar el periodo, las funciones premium se bloquean. <strong>Tu cuenta, fotos e historial no se borran</strong>: si vuelves a suscribirte, todo seguirá ahí.</li>
          <li>Puedes revertir la cancelación antes de que termine el periodo desde MY MEMBERSHIP.</li>
        </ul>
        )}
        <h2>Reembolsos</h2>
        <p><P>DECIDIR POLÍTICA DE REEMBOLSOS</P>. Sugerencia: no se hacen reembolsos parciales por el tiempo no usado del mes en curso; {MANUAL ? 'los pagos enviados por error se devuelven completos.' : 'los cobros por error se reembolsan completos.'}</p>
        <h2>Contacto</h2>
        <p><P>CORREO DE SOPORTE</P></p>
      </>
    ),
  },
};

export function generateStaticParams() {
  return Object.keys(DOCS).map((doc) => ({ doc }));
}

export async function generateMetadata({ params }: { params: Promise<{ doc: string }> }) {
  const { doc } = await params;
  if (!LEGAL_PAGES_PUBLIC) return { title: 'Página no encontrada', robots: { index: false } };
  return { title: DOCS[doc]?.title ?? 'Legal' };
}

export default async function LegalPage({ params }: { params: Promise<{ doc: string }> }) {
  const { doc } = await params;
  const d = DOCS[doc];
  if (!d || !LEGAL_PAGES_PUBLIC) notFound();
  return (
    <>
      <header className="topnav"><div className="container"><Brand /><Link href="/#pricing" className="btn ghost sm">Planes</Link></div></header>
      <main className="legal">
        <p className="alert info small">Plantilla: los campos resaltados deben completarse y el texto debe revisarlo un abogado antes de operar en producción.</p>
        <h1>{d.title}</h1>
        <p className="tiny muted">Última actualización: {UPDATED}</p>
        {d.body}
      </main>
      <Footer />
    </>
  );
}
