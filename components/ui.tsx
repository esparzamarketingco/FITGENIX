'use client';
import { useFormStatus } from 'react-dom';

export type FormState = { ok?: boolean; error?: string; message?: string } | null;

export function SubmitButton({ children, className = 'btn primary', pendingText = 'Guardando…', ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending || rest.disabled} {...rest}>
      {pending ? pendingText : children}
    </button>
  );
}

export function FormMessage({ state }: { state: FormState }) {
  if (!state) return null;
  if (state.error) return <p className="alert bad" role="alert">{state.error}</p>;
  if (state.message) return <p className="alert ok" role="status">{state.message}</p>;
  return null;
}
