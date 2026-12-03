import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SITE_URL } from './supabase/env';

export type NoticeKind =
  | 'subscription_confirmed' | 'payment_confirmed' | 'renewal_upcoming' | 'payment_failed'
  | 'card_updated' | 'cancel_scheduled' | 'subscription_canceled' | 'plan_changed' | 'access_suspended' | 'access_restored'
  | 'manual_request_received' | 'manual_payment_confirmed' | 'manual_request_rejected' | 'manual_admin_pending' | 'manual_access_revoked';

type Vars = { plan?: string; amount?: string; date?: string; grace?: string; name?: string; note?: string };

const TEMPLATES: Record<NoticeKind, (v: Vars) => { title: string; body: string }> = {
  subscription_confirmed: (v) => ({ title: `¡Bienvenido a ${v.plan ?? 'FITGENIX'}!`, body: `Tu suscripción está confirmada y tu acceso ya está activo. Se renueva automáticamente cada mes${v.date ? ` (próximo cobro: ${v.date})` : ''}. Puedes cancelar cuando quieras desde MY MEMBERSHIP.` }),
  payment_confirmed: (v) => ({ title: 'Pago confirmado', body: `Recibimos tu pago de ${v.amount ?? 'tu membresía'}. Gracias por seguir con ${v.plan ?? 'FITGENIX'}.` }),
  renewal_upcoming: (v) => ({ title: 'Tu membresía se renueva pronto', body: `${v.plan ?? 'Tu membresía'} se renovará el ${v.date ?? 'próximo ciclo'} por ${v.amount ?? 'el precio de tu plan'}. Si quieres cambiar o cancelar, hazlo antes desde MY MEMBERSHIP.` }),
  payment_failed: (v) => ({ title: 'No pudimos cobrar tu membresía', body: `Tu banco rechazó el cobro de ${v.amount ?? 'tu membresía'}. Actualiza tu tarjeta en MY MEMBERSHIP. Volveremos a intentarlo automáticamente${v.grace ? ` y conservarás tu acceso hasta el ${v.grace}` : ''}.` }),
  card_updated: () => ({ title: 'Método de pago actualizado', body: 'Tu tarjeta se actualizó. Los próximos cobros se harán con el nuevo método de pago.' }),
  cancel_scheduled: (v) => ({ title: 'Cancelación programada', body: `Tu membresía no se renovará. Conservas el acceso hasta el ${v.date ?? 'final del periodo pagado'}. Tus datos, fotos e historial se conservan.` }),
  subscription_canceled: () => ({ title: 'Tu membresía terminó', body: 'Tu suscripción fue cancelada y las funciones premium se desactivaron. Tu cuenta, fotos e historial siguen guardados: puedes volver cuando quieras.' }),
  plan_changed: (v) => ({ title: 'Cambiaste de membresía', body: `Ahora tienes ${v.plan ?? 'un nuevo plan'}${v.amount ? ` (${v.amount}/mes)` : ''}. Los ajustes de precio se reflejan en tu siguiente factura.` }),
  access_suspended: () => ({ title: 'Acceso suspendido', body: 'Un administrador suspendió el acceso premium de tu cuenta. Escríbenos si crees que es un error.' }),
  access_restored: () => ({ title: 'Acceso restablecido', body: 'Tu acceso premium está activo de nuevo.' }),
  manual_request_received: (v) => ({ title: 'Recibimos tu aviso de pago', body: `Gracias. Vamos a confirmar tu pago de ${v.amount ?? 'tu membresía'} para ${v.plan ?? 'tu plan'}. Tu acceso se activa en cuanto lo verifiquemos.` }),
  manual_payment_confirmed: (v) => ({ title: `Pago confirmado: ${v.plan ?? 'FITGENIX'}`, body: `Confirmamos tu pago${v.amount ? ` de ${v.amount}` : ''}. Tu acceso está activo hasta el ${v.date ?? 'final del periodo pagado'}. Para seguir sin interrupciones, envía tu siguiente pago antes de esa fecha.` }),
  manual_request_rejected: (v) => ({ title: 'No pudimos confirmar tu pago', body: `No encontramos tu pago para ${v.plan ?? 'tu plan'}${v.note ? `: ${v.note}` : ''}. Revisa los datos y vuelve a avisarnos desde MY MEMBERSHIP, o escríbenos.` }),
  manual_admin_pending: (v) => ({ title: 'Pago por confirmar', body: `${v.name ?? 'Un cliente'} avisó un pago de ${v.amount ?? '—'} para ${v.plan ?? 'un plan'}${v.note ? ` (${v.note})` : ''}. Verifícalo en tu banco y confírmalo en Admin › Pagos manuales.` }),
  manual_access_revoked: (v) => ({ title: 'Membresía anulada', body: `Se anuló un periodo pagado de ${v.plan ?? 'tu membresía'}${v.note ? `: ${v.note}` : ''}. Tu cuenta, fotos e historial se conservan. Escríbenos si crees que es un error.` }),
};

/**
 * Crea un aviso en la app (una sola vez por dedupe_key) y, si hay proveedor de correo configurado, lo envía por email.
 * Se llama solo desde el servidor con el cliente de servicio.
 */
export async function notify(db: SupabaseClient, userId: string, kind: NoticeKind, dedupeKey: string, vars: Vars = {}) {
  const { title, body } = TEMPLATES[kind](vars);
  const { data, error } = await db.from('notifications')
    .upsert({ user_id: userId, kind, title, body, dedupe_key: dedupeKey }, { onConflict: 'dedupe_key', ignoreDuplicates: true })
    .select('id, emailed_at');
  if (error) throw new Error(`No se pudo guardar el aviso: ${error.message}`);
  const row = data?.[0];
  if (!row || row.emailed_at) return; // ya existía: no se repite el correo
  const { data: profile } = await db.from('profiles').select('email, first_name').eq('id', userId).single();
  if (!profile?.email) return;
  const sent = await sendEmail(profile.email, title, `Hola ${profile.first_name || ''},\n\n${body}\n\n${kind === 'manual_admin_pending' ? `Pagos manuales: ${SITE_URL}/admin/payments` : `MY MEMBERSHIP: ${SITE_URL}/dashboard/membership`}\n\n— FITGENIX`);
  if (sent) await db.from('notifications').update({ emailed_at: new Date().toISOString() }).eq('id', row.id);
}

/** Envío por Resend (https://resend.com). Sin RESEND_API_KEY/EMAIL_FROM no se envían correos, solo avisos en la app. */
export async function sendEmail(to: string, subject: string, text: string) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) return false;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to, subject, text }),
    });
    if (!res.ok) console.error('[email] Resend respondió', res.status);
    return res.ok;
  } catch (e) {
    console.error('[email] no se pudo enviar', e instanceof Error ? e.message : e);
    return false;
  }
}
