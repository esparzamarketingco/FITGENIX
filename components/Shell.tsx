'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Brand } from './Brand';

export type NavItem = { href: string; label: string; icon: string; badge?: number; exact?: boolean; also?: string[] };

function isActive(path: string, item: NavItem) {
  if (item.also?.some((p) => path.startsWith(p))) return true;
  return item.exact ? path === item.href : path === item.href || path.startsWith(item.href + '/');
}

export function Shell({ nav, user, sub, home, signOut, children }: {
  nav: NavItem[];
  user: { name: string; role: string };
  sub: string;
  home: string;
  signOut: () => Promise<void>;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const initials = user.name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  return (
    <div className="shell">
      <aside className="side">
        <Brand href={home} sub={sub} />
        <nav aria-label="Principal">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className="navlink" aria-current={isActive(path, n) ? 'page' : undefined}>
              <span aria-hidden>{n.icon}</span>{n.label}
              {!!n.badge && <span className="badge">{n.badge}</span>}
            </Link>
          ))}
        </nav>
        <div style={{ marginTop: 'auto' }} className="stack-sm">
          <div className="row" style={{ gap: 10 }}>
            <span className="avatar">{initials}</span>
            <div className="grow"><div style={{ fontWeight: 700, fontSize: 14 }}>{user.name}</div><div className="tiny muted">{user.role}</div></div>
          </div>
          <form action={signOut}><button className="btn ghost sm block">Cerrar sesión</button></form>
        </div>
      </aside>
      <div className="main">
        <div className="mobiletop">
          <Brand href={home} sub={sub} />
          <form action={signOut}><button className="btn ghost sm">Salir</button></form>
        </div>
        {children}
      </div>
      <nav className="mobilebar" aria-label="Principal">
        {nav.map((n) => (
          <Link key={n.href} href={n.href} aria-current={isActive(path, n) ? 'page' : undefined}>
            <span aria-hidden style={{ fontSize: 18 }}>{n.icon}</span>{n.label}
            {!!n.badge && <span className="dot" aria-label={`${n.badge} sin leer`} />}
          </Link>
        ))}
      </nav>
    </div>
  );
}
