'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function ClientTabs({ id }: { id: string }) {
  const path = usePathname();
  const base = `/admin/clients/${id}`;
  const tabs = [
    { href: base, label: 'Membresía y pagos' },
    { href: `${base}/nutricion`, label: 'Plan alimenticio' },
    { href: `${base}/rutina`, label: 'Rutina' },
    { href: `${base}/publicar`, label: 'Vista previa y publicar' },
    { href: `${base}/progreso`, label: 'Progreso' },
  ];
  return (
    <nav className="subnav" aria-label="Secciones del cliente">
      {tabs.map((t) => <Link key={t.href} href={t.href} aria-current={path === t.href ? 'page' : undefined}>{t.label}</Link>)}
    </nav>
  );
}
