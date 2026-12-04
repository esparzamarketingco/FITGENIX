'use server';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { SITE_URL } from '@/lib/supabase/env';
import { homeFor } from '@/lib/auth';
import type { FormState } from '@/components/ui';
import type { Profile } from '@/lib/types';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function safeNext(next: FormDataEntryValue | null) {
  const n = typeof next === 'string' ? next : '';
  return n.startsWith('/') && !n.startsWith('//') ? n : null;
}

function translate(msg: string) {
  if (/invalid login credentials/i.test(msg)) return 'Correo o contraseña incorrectos. Si tu coach te creó la cuenta y aún no eliges contraseña, usa "Olvidé mi contraseña".';
  if (/email not confirmed/i.test(msg)) return 'Confirma tu correo antes de iniciar sesión. Revisa tu bandeja de entrada.';
  if (/already registered|already exists/i.test(msg)) return 'Ya existe una cuenta con ese correo.';
  if (/rate limit|too many/i.test(msg)) return 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.';
  if (/password/i.test(msg) && /(weak|short|least)/i.test(msg)) return 'La contraseña es demasiado débil. Usa al menos 8 caracteres.';
  return 'No se pudo completar la operación. Inténtalo de nuevo.';
}

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const password = String(form.get('password') ?? '');
  if (!EMAIL_RE.test(email) || !password) return { error: 'Escribe tu correo y contraseña.' };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: translate(error.message) };
  const { data: profile } = await supabase.from('profiles').select('*').eq('id', data.user.id).single();
  const home = homeFor(profile as Profile | null);
  const next = safeNext(form.get('next'));
  redirect(next ?? home);
}

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const first_name = String(form.get('first_name') ?? '').trim().slice(0, 60);
  const last_name = String(form.get('last_name') ?? '').trim().slice(0, 60);
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const password = String(form.get('password') ?? '');
  const confirm = String(form.get('confirm') ?? '');
  if (!first_name || !last_name) return { error: 'Escribe tu nombre y apellido.' };
  if (!EMAIL_RE.test(email)) return { error: 'Escribe un correo electrónico válido.' };
  if (password.length < 8) return { error: 'La contraseña debe tener al menos 8 caracteres.' };
  if (password !== confirm) return { error: 'Las contraseñas no coinciden.' };
  const next = safeNext(form.get('next')) ?? '/dashboard';
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { first_name, last_name }, emailRedirectTo: `${SITE_URL}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error) return { error: translate(error.message) };
  // Supabase responde "ok" sin enviar correo cuando el correo ya tiene cuenta (identities vacío).
  if (data.user && (data.user.identities?.length ?? 0) === 0) {
    return { error: 'Ya existe una cuenta con ese correo. Inicia sesión; si no recuerdas la contraseña, o tu coach te creó la cuenta, usa "Olvidé mi contraseña".' };
  }
  if (data.session) redirect(next);
  return { ok: true, message: 'Cuenta creada. Te enviamos un correo para confirmar tu dirección; si no llega en unos minutos, revisa la carpeta de spam o promociones.' };
}

export async function requestReset(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return { error: 'Escribe un correo electrónico válido.' };
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${SITE_URL}/auth/callback?next=/nueva-contrasena` });
  // Misma respuesta exista o no la cuenta, para no revelar correos registrados.
  return { ok: true, message: 'Si el correo está registrado, recibirás un enlace para crear una nueva contraseña.' };
}

export async function updatePassword(_: FormState, form: FormData): Promise<FormState> {
  const password = String(form.get('password') ?? '');
  const confirm = String(form.get('confirm') ?? '');
  if (password.length < 8) return { error: 'La contraseña debe tener al menos 8 caracteres.' };
  if (password !== confirm) return { error: 'Las contraseñas no coinciden.' };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: 'El enlace expiró. Solicita uno nuevo desde "Olvidé mi contraseña".' };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: translate(error.message) };
  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single();
  redirect(homeFor(profile as Profile | null));
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/login');
}
