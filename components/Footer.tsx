import Link from 'next/link';
import { paymentsMode } from '@/lib/billing/mode';
import { LEGAL_PAGES_PUBLIC } from '@/lib/legal';
import { IG_FITGENIX, IgIcon } from './Instagram';

export function Footer() {
  return (
    <footer className="footer">
      <div className="container">
        <span>© {new Date().getFullYear()} FITGENIX.{paymentsMode() === 'stripe' ? ' Pagos procesados de forma segura por Stripe.' : ''}</span>
        <a href={IG_FITGENIX.url} className="ig-link footer-ig" target="_blank" rel="noopener noreferrer" aria-label="Síguenos en Instagram (@fitgenixfitness)">
          <IgIcon size={16} />
          Síguenos en Instagram @{IG_FITGENIX.handle}
        </a>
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
