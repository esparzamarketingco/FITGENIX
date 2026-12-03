'use client';
import Link from 'next/link';
import { useActionState } from 'react';
import { FormMessage, SubmitButton, type FormState } from '@/components/ui';
import { requestReset, signIn, signUp, updatePassword } from './actions';
import { LEGAL_PAGES_PUBLIC } from '@/lib/legal';

export function LoginForm({ next }: { next?: string }) {
  const [state, action] = useActionState<FormState, FormData>(signIn, null);
  return (
    <form action={action} className="stack">
      <input type="hidden" name="next" value={next ?? ''} />
      <label className="field">Correo electrónico<input className="input" name="email" type="email" autoComplete="email" required /></label>
      <label className="field">Contraseña<input className="input" name="password" type="password" autoComplete="current-password" required /></label>
      <FormMessage state={state} />
      <SubmitButton className="btn primary block" pendingText="Entrando…">Iniciar sesión</SubmitButton>
      <div className="row between small">
        <Link href="/recuperar" className="muted">Olvidé mi contraseña</Link>
        <Link href={next ? `/registro?next=${encodeURIComponent(next)}` : '/registro'} className="lime-text" style={{ fontWeight: 700 }}>Crear cuenta</Link>
      </div>
    </form>
  );
}

export function RegisterForm({ next }: { next?: string }) {
  const [state, action] = useActionState<FormState, FormData>(signUp, null);
  if (state?.ok) return <FormMessage state={state} />;
  return (
    <form action={action} className="stack">
      {next && <input type="hidden" name="next" value={next} />}
      <div className="grid g2">
        <label className="field">Nombre<input className="input" name="first_name" autoComplete="given-name" required maxLength={60} /></label>
        <label className="field">Apellido<input className="input" name="last_name" autoComplete="family-name" required maxLength={60} /></label>
      </div>
      <label className="field">Correo electrónico<input className="input" name="email" type="email" autoComplete="email" required /></label>
      <label className="field">Contraseña<input className="input" name="password" type="password" autoComplete="new-password" minLength={8} required /></label>
      <label className="field">Confirmar contraseña<input className="input" name="confirm" type="password" autoComplete="new-password" minLength={8} required /></label>
      <FormMessage state={state} />
      <SubmitButton className="btn primary block" pendingText="Creando cuenta…">Crear cuenta</SubmitButton>
      {LEGAL_PAGES_PUBLIC && <p className="small muted">Al crear tu cuenta aceptas los <Link href="/legal/terms" className="lime-text">Términos</Link> y la <Link href="/legal/privacy" className="lime-text">Política de privacidad</Link>.</p>}
      <p className="small">¿Ya tienes cuenta? <Link href={next ? `/login?next=${encodeURIComponent(next)}` : '/login'} className="lime-text" style={{ fontWeight: 700 }}>Inicia sesión</Link></p>
    </form>
  );
}

export function ResetForm() {
  const [state, action] = useActionState<FormState, FormData>(requestReset, null);
  return (
    <form action={action} className="stack">
      <label className="field">Correo electrónico<input className="input" name="email" type="email" autoComplete="email" required /></label>
      <FormMessage state={state} />
      <SubmitButton className="btn primary block" pendingText="Enviando…">Enviar enlace</SubmitButton>
      <Link href="/login" className="small muted">Volver a iniciar sesión</Link>
    </form>
  );
}

export function NewPasswordForm() {
  const [state, action] = useActionState<FormState, FormData>(updatePassword, null);
  return (
    <form action={action} className="stack">
      <label className="field">Nueva contraseña<input className="input" name="password" type="password" autoComplete="new-password" minLength={8} required /></label>
      <label className="field">Confirmar contraseña<input className="input" name="confirm" type="password" autoComplete="new-password" minLength={8} required /></label>
      <FormMessage state={state} />
      <SubmitButton className="btn primary block">Guardar contraseña</SubmitButton>
    </form>
  );
}
