import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ClientTabs } from '@/components/coach/ClientTabs';
import { requireAdmin } from '@/lib/auth';
import { date } from '@/lib/billing/format';
import { fullName, type Profile } from '@/lib/types';
import { isUuid } from '@/lib/validate';

export default async function AdminClientLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from('profiles').select('first_name,last_name,email,created_at').eq('id', id).eq('role', 'member').maybeSingle();
  if (!data) notFound();
  const p = data as Pick<Profile, 'first_name' | 'last_name' | 'email' | 'created_at'>;
  return (
    <div>
      <div className="pagehead" style={{ marginBottom: 14 }}>
        <div><Link href="/admin" className="small muted">← Clientes</Link><h1>{fullName(p)}</h1><p className="muted small">{p.email} · cliente desde {date(p.created_at)}</p></div>
      </div>
      <ClientTabs id={id} />
      {children}
    </div>
  );
}
