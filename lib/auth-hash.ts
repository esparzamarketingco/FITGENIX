/**
 * Lee el fragmento (#...) que deja Supabase cuando un enlace de correo usa el flujo "implícito"
 * (invitaciones enviadas desde Supabase, enlaces mágicos). El servidor nunca ve el fragmento,
 * así que esto se procesa en el navegador.
 */
export type AuthHash =
  | { kind: 'session'; access_token: string; refresh_token: string; type: string | null }
  | { kind: 'error' }
  | null;

export function parseAuthHash(hash: string): AuthHash {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!raw) return null;
  const p = new URLSearchParams(raw);
  if (p.get('error') || p.get('error_code') || p.get('error_description')) return { kind: 'error' };
  const access_token = p.get('access_token');
  const refresh_token = p.get('refresh_token');
  if (!access_token || !refresh_token) return null;
  return { kind: 'session', access_token, refresh_token, type: p.get('type') };
}

/** Invitados y recuperaciones aún no tienen contraseña que puedan usar: los mandamos a elegirla. */
export function destinationAfterHash(type: string | null) {
  return type === 'invite' || type === 'recovery' ? '/nueva-contrasena' : '/login';
}
