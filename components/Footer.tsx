import Link from 'next/link';
import { paymentsMode } from '@/lib/billing/mode';
import { LEGAL_PAGES_PUBLIC } from '@/lib/legal';

export function Footer() {
  return (
    <footer className="footer">
      <div className="container">
        <span>© {new Date().getFullYear()} FITGENIX.{paymentsMode() === 'stripe' ? ' Pagos procesados de forma segura por Stripe.' : ''}</span>
        {LEGAL_PAGES_PUBLIC && (
          <nav className="row" style={{ gap: 16 }} aria-label="Legal">
            <Link href="/legal/terms">Términos</Link>
            <Link href="/legal/privacy">Privacidad</Link>
            <Link href="/legal/cancellation">Cancelación</Link>
          </nav>
        )}
      </div>
    </footer>
  );
}
