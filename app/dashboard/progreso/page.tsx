import { ProgressView } from '@/components/progress/ProgressView';
import { getMembership, requireUser } from '@/lib/auth';
import { loadProgress } from '@/lib/progress-data';

export const metadata = { title: 'Mi Progreso' };
export const dynamic = 'force-dynamic';

export default async function MyProgress() {
  const { supabase, user } = await requireUser('/dashboard/progreso');
  const m = await getMembership(user.id);
  const has = (f: string) => m.has_access && m.features.includes(f);
  const [data, { data: routine }] = await Promise.all([
    loadProgress(supabase, user.id),
    supabase.from('routines').select('days_per_week').eq('client_id', user.id).eq('status', 'published')
      .order('created_at', { ascending: false }).limit(1).maybeSingle(),
  ]);
  return (
    <div className="stack">
      <div className="pagehead">
        <div><p className="eyebrow">Mi Progreso</p><h1>Tu avance</h1></div>
        <p className="small muted">Peso, medidas, fotos y entrenamientos</p>
      </div>
      <ProgressView data={data} daysPerWeek={routine?.days_per_week ?? null}
        access={{ log: has('progress'), photos: has('progress_photos'), workouts: has('workouts') }} />
    </div>
  );
}
