import { requireUser } from '@/lib/auth';
import { date } from '@/lib/billing/format';
import { markAllRead } from './actions';

export const metadata = { title: 'Avisos' };

export default async function NotificationsPage() {
  const { supabase, user } = await requireUser('/dashboard/notifications');
  const { data } = await supabase.from('notifications').select('id, title, body, read_at, created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(100);
  const list = data ?? [];
  return (
    <div className="stack">
      <div className="pagehead">
        <div><p className="eyebrow">Tu cuenta</p><h1>Avisos</h1></div>
        {list.some((n) => !n.read_at) && <form action={markAllRead}><button className="btn sm">Marcar todo como leído</button></form>}
      </div>
      {list.length === 0 ? <div className="empty">No tienes avisos.</div> : (
        <div className="stack-sm">
          {list.map((n) => (
            <div key={n.id} className={`card stack-sm${n.read_at ? '' : ' gold'}`}>
              <div className="row between"><strong>{n.title}</strong><span className="tiny muted">{date(n.created_at)}</span></div>
              <p className="small muted">{n.body}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
