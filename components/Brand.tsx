import Link from 'next/link';

export function Brand({ href = '/', sub }: { href?: string; sub?: string }) {
  return (
    <Link href={href} className="brand" aria-label="FITGENIX, inicio">
      <span className="brand-mark" aria-hidden>F</span>
      <span className="brand-name">FITGENIX<small>{sub ?? 'MEMBERSHIP'}</small></span>
    </Link>
  );
}
