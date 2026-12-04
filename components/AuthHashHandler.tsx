'use client';
import { useEffect } from 'react';
import { createClient } from '@/lib/supabase/client';
import { destinationAfterHash, parseAuthHash } from '@/lib/auth-hash';

/**
 * Algunos enlaces de correo de Supabase (por ejemplo, una invitación enviada desde Supabase)
 * regresan al sitio con la sesión en el fragmento: /#access_token=...&type=invite.
 * Sin esto, el cliente llegaba a la portada sin sesión y sin contraseña. Aquí guardamos la
 * sesión y lo mandamos a elegir su contraseña (o a su panel).
 */
export function AuthHashHandler() {
  useEffect(() => {
    const parsed = parseAuthHash(window.location.hash);
    if (!parsed) return;
    const clean = window.location.pathname + window.location.search;
    window.history.replaceState(null, '', clean);
    if (parsed.kind === 'error') {
      window.location.replace('/login?error=link');
      return;
    }
    createClient()
      .auth.setSession({ access_token: parsed.access_token, refresh_token: parsed.refresh_token })
      .then(({ error }) => window.location.replace(error ? '/login?error=link' : destinationAfterHash(parsed.type)));
  }, []);
  return null;
}
