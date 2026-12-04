import { ProgressView } from '@/components/progress/ProgressView';
import { requireAdmin } from '@/lib/auth';
import { loadProgress } from '@/lib/progress-data';

export const metadata = { title: 'Progreso del cliente' };
export const dynamic = 'force-dynamic';

export default async function ClientProgress({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireAdmin();
  const [data, { data: routine }] = await Promise.all([
    loadProgress(supabase, id),
    supabase.from('routines').select('days_per_week').eq('client_id', id).eq('status', 'published')
      .order('created_at', { ascending: false }).limit(1).maybeSingle(),
  ]);
  return <ProgressView data={data} daysPerWeek={routine?.days_per_week ?? null} access={{ log: false, photos: false, workouts: false }} readOnly />;
}
