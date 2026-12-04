import { redirect } from 'next/navigation';
import { Shell } from '@/components/Shell';
import { requireUser } from '@/lib/auth';
import { fullName } from '@/lib/types';
import { signOut } from '../(auth)/actions';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { supabase, profile, user } = await requireUser('/dashboard');
  if (profile.role === 'admin') redirect('/admin');
  const { count } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', user.id).is('read_at', null);
  return (
    <Shell
      home="/dashboard"
      sub="MEMBER"
      user={{ name: fullName(profile), role: 'Miembro' }}
      signOut={signOut}
      nav={[
        { href: '/dashboard', label: 'Inicio', icon: '◆', exact: true },
        { href: '/dashboard/entrenamiento', label: 'Rutina', icon: '▲' },
        { href: '/dashboard/nutricion', label: 'Nutrición', icon: '✦' },
        { href: '/dashboard/progreso', label: 'Progreso', icon: '◎' },
        { href: '/dashboard/ejercicios', label: 'Ejercicios', icon: '✚' },
        { href: '/dashboard/membership', label: 'MY MEMBERSHIP', icon: '★' },
        { href: '/dashboard/notifications', label: 'Avisos', icon: '●', badge: count ?? 0 },
      ]}
    >
      {children}
    </Shell>
  );
}
