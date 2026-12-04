'use server';
// Acciones del cliente para su progreso. Usan su propia sesión: RLS revisa que escriba solo lo suyo
// y que su plan incluya la función (progress, progress_photos, workouts).
import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { requireUser } from '@/lib/auth';
import { PHOTO_BUCKET } from '@/lib/progress-data';
import { checkDate, cleanBodyLog, isPose } from '@/lib/progress';
import { isUuid } from '@/lib/validate';

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };
const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Ocurrió un error inesperado.');
const MAX_PHOTO = 5 * 1024 * 1024;
const TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

function refresh() {
  revalidatePath('/dashboard/progreso');
  revalidatePath('/dashboard/entrenamiento');
}

export async function saveBodyLog(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const { supabase, user } = await requireUser('/dashboard/progreso');
  try {
    const row = cleanBodyLog(Object.fromEntries(form.entries()));
    const { error } = await supabase.from('body_logs').upsert({ user_id: user.id, ...row }, { onConflict: 'user_id,logged_on' });
    if (error) throw new Error(/row-level|policy/i.test(error.message) ? 'Tu plan no incluye el registro de progreso.' : 'No se pudo guardar. Intenta de nuevo.');
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
  refresh();
  return { ok: true, message: 'Guardado. Si ya tenías un registro ese día, se actualizó.' };
}

export async function deleteBodyLog(id: string): Promise<ActionResult> {
  const { supabase, user } = await requireUser('/dashboard/progreso');
  if (!isUuid(id)) return { ok: false, error: 'Registro inválido.' };
  const { error } = await supabase.from('body_logs').delete().eq('id', id).eq('user_id', user.id);
  if (error) return { ok: false, error: 'No se pudo borrar.' };
  refresh();
  return { ok: true };
}

export async function uploadPhoto(_prev: ActionResult | null, form: FormData): Promise<ActionResult> {
  const { supabase, user } = await requireUser('/dashboard/progreso');
  let path = '';
  try {
    const taken_on = checkDate(form.get('taken_on'));
    const pose = form.get('pose');
    if (!isPose(pose)) throw new Error('Elige la pose: frente, lado o espalda.');
    const file = form.get('photo');
    if (!(file instanceof File) || !file.size) throw new Error('Elige una foto.');
    const ext = TYPES[file.type];
    if (!ext) throw new Error('La foto debe ser JPG, PNG o WebP.');
    if (file.size > MAX_PHOTO) throw new Error('La foto pesa más de 5 MB.');
    path = `${user.id}/${taken_on}-${pose}-${randomUUID()}.${ext}`;
    const up = await supabase.storage.from(PHOTO_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    if (up.error) throw new Error(/row-level|policy|Unauthorized|403/i.test(up.error.message) ? 'Las fotos de progreso vienen en los planes PRO y ELITE.' : 'No se pudo subir la foto. Intenta de nuevo.');
    // Una foto por pose y fecha: si ya había una, se reemplaza.
    const { data: old } = await supabase.from('progress_photos').select('id,path').eq('user_id', user.id).eq('taken_on', taken_on).eq('pose', pose).maybeSingle();
    if (old) {
      await supabase.from('progress_photos').delete().eq('id', old.id);
      await supabase.storage.from(PHOTO_BUCKET).remove([old.path]);
    }
    const { error } = await supabase.from('progress_photos').insert({ user_id: user.id, taken_on, pose, path });
    if (error) throw new Error('No se pudo guardar la foto. Intenta de nuevo.');
    path = '';
  } catch (e) {
    if (path) await supabase.storage.from(PHOTO_BUCKET).remove([path]);
    return { ok: false, error: errMsg(e) };
  }
  refresh();
  return { ok: true, message: 'Foto guardada. Solo tú y tu coach pueden verla.' };
}

export async function deletePhoto(id: string): Promise<ActionResult> {
  const { supabase, user } = await requireUser('/dashboard/progreso');
  if (!isUuid(id)) return { ok: false, error: 'Foto inválida.' };
  const { data: row } = await supabase.from('progress_photos').select('path').eq('id', id).eq('user_id', user.id).maybeSingle();
  if (!row) return { ok: false, error: 'No se encontró la foto.' };
  const { error } = await supabase.from('progress_photos').delete().eq('id', id);
  if (error) return { ok: false, error: 'No se pudo borrar.' };
  await supabase.storage.from(PHOTO_BUCKET).remove([row.path]);
  refresh();
  return { ok: true };
}

/** Marca (o desmarca) un día de la rutina como hecho en la fecha del aparato del cliente. */
export async function toggleWorkout(dayNumber: number, dayName: string, doneOn: string): Promise<ActionResult & { done?: boolean }> {
  const { supabase, user } = await requireUser('/dashboard/entrenamiento');
  try {
    const date = checkDate(doneOn, Date.now(), 2);
    if (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > 7) throw new Error('Día inválido.');
    const { data: existing } = await supabase.from('workout_logs').select('id').eq('user_id', user.id).eq('done_on', date).eq('day_number', dayNumber).maybeSingle();
    if (existing) {
      const { error } = await supabase.from('workout_logs').delete().eq('id', existing.id);
      if (error) throw new Error('No se pudo desmarcar.');
      refresh();
      return { ok: true, done: false };
    }
    const { error } = await supabase.from('workout_logs').insert({ user_id: user.id, done_on: date, day_number: dayNumber, day_name: String(dayName ?? '').slice(0, 120) });
    if (error) throw new Error(/row-level|policy/i.test(error.message) ? 'Activa tu membresía para registrar entrenamientos.' : 'No se pudo guardar. Intenta de nuevo.');
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
  refresh();
  return { ok: true, done: true };
}
