import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { addDays, localISO, type BodyLog, type ProgressPhoto, type WorkoutLog } from './progress';

export const PHOTO_BUCKET = 'progress-photos';

export type ProgressData = { logs: BodyLog[]; photos: ProgressPhoto[]; workouts: WorkoutLog[] };

/** Todo el progreso de un cliente. RLS decide quién puede leerlo (el propio cliente o el coach). */
export async function loadProgress(supabase: SupabaseClient, userId: string): Promise<ProgressData> {
  const since = addDays(localISO(), -400);
  const [{ data: logs }, { data: photos }, { data: workouts }] = await Promise.all([
    supabase.from('body_logs').select('id,logged_on,weight_lb,waist_in,hip_in,chest_in,arm_in,thigh_in,note')
      .eq('user_id', userId).order('logged_on', { ascending: false }).limit(1000),
    supabase.from('progress_photos').select('id,taken_on,pose,path')
      .eq('user_id', userId).order('taken_on', { ascending: false }).limit(300),
    supabase.from('workout_logs').select('id,done_on,day_number,day_name')
      .eq('user_id', userId).gte('done_on', since).order('done_on', { ascending: false }),
  ]);
  // Las fotos están en un bucket privado: se ven con enlaces firmados que duran 1 hora.
  const rows = (photos ?? []) as { id: string; taken_on: string; pose: ProgressPhoto['pose']; path: string }[];
  const urls = new Map<string, string>();
  if (rows.length) {
    const { data } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(rows.map((r) => r.path), 3600);
    for (const s of data ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
  }
  const num = (v: unknown) => (v == null ? null : Number(v));
  return {
    logs: ((logs ?? []) as BodyLog[]).map((l) => ({ ...l, weight_lb: num(l.weight_lb), waist_in: num(l.waist_in), hip_in: num(l.hip_in),
      chest_in: num(l.chest_in), arm_in: num(l.arm_in), thigh_in: num(l.thigh_in) })),
    photos: rows.map((r) => ({ id: r.id, taken_on: r.taken_on, pose: r.pose, url: urls.get(r.path) ?? null })),
    workouts: (workouts ?? []) as WorkoutLog[],
  };
}
