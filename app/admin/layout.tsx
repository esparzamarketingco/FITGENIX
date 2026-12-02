import { Shell } from '@/components/Shell';
import { requireAdmin } from '@/lib/auth';
import { fullName } from '@/lib/types';
import { signOut } from '../(auth)/actions';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireAdmin();
  return (
    <Shell
      home="/admin"
      sub="ADMIN"
      user={{ name: fullName(profile), role: 'Administrador' }}
      signOut={signOut}
      nav={[
        { href: '/admin', label: 'Suscripciones', icon: '◆', exact: true, also: ['/admin/clients'] },
        { href: '/admin/payments', label: 'Pagos manuales', icon: '✓' },
        { href: '/admin/plans', label: 'Planes y precios', icon: '$' },
        { href: '/admin/ejercicios', label: 'Ejercicios', icon: '▶' },
        { href: '/admin/audit', label: 'Registro', icon: '▤' },
      ]}
    >
      {children}
    </Shell>
  );
}
