import Link from 'next/link';

/** Logotipo FITGENIX (imagen del cliente) con una etiqueta pequeña debajo. */
export function Brand({ href = '/', sub }: { href?: string; sub?: string }) {
  return (
    <Link href={href} className="brand" aria-label="FITGENIX, inicio">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="brand-logo" src="/brand/fitgenix-logo-sm.webp" alt="FITGENIX Fitness" width={480} height={143} />
      {sub !== '' && <small className="brand-sub">{sub ?? 'MEMBERSHIP'}</small>}
    </Link>
  );
}
