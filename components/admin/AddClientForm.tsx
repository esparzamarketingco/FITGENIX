'use client';
import Link from 'next/link';
import { useActionState, useState } from 'react';
import { addClient, type AddClientState } from '@/app/admin/actions';
import { SubmitButton } from '@/components/ui';

/** Botón "Agregar cliente" en Admin › Clientes: crea la cuenta y entrega el enlace para que el cliente elija su contraseña. */
export function AddClientForm() {
  const [open, setOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  if (!open) return <button type="button" className="btn primary" onClick={() => setOpen(true)}>+ Agregar cliente</button>;
  return (
    <div className="card stack-sm" style={{ width: '100%' }}>
      <AddClientInner key={formKey} onClose={() => setOpen(false)} onAnother={() => setFormKey((k) => k + 1)} />
    </div>
  );
}

function AddClientInner({ onClose, onAnother }: { onClose: () => void; onAnother: () => void }) {
  const [state, run] = useActionState<AddClientState, FormData>(addClient, null);
  const [copied, setCopied] = useState(false);

  if (state?.ok && state.link && state.clientId) {
    const text = `Hola ${state.name?.split(' ')[0] ?? ''}, te creé tu cuenta en FITGENIX. Entra aquí para elegir tu contraseña (vale 24 horas): ${state.link}`;
    const copy = async () => {
      try { await navigator.clipboard.writeText(state.link!); setCopied(true); } catch { setCopied(false); }
    };
    return (
      <div className="stack-sm">
        <h2>Cliente creado: {state.name}</h2>
        <p className="alert ok" role="status">{state.message}</p>
        <p className="small muted">Este enlace sirve una sola vez y vence en 24 horas. Con él tu cliente elige su contraseña y entra a su cuenta. No lo publiques: cualquiera que lo abra primero puede tomar la cuenta.</p>
        <input className="input sm" readOnly value={state.link} onFocus={(e) => e.currentTarget.select()} aria-label="Enlace de invitación" />
        <div className="row">
          <button type="button" className="btn" onClick={copy}>{copied ? 'Copiado ✓' : 'Copiar enlace'}</button>
          <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">Enviar por WhatsApp</a>
          <Link className="btn primary" href={`/admin/clients/${state.clientId}`}>Abrir su ficha</Link>
        </div>
        <p className="tiny dim">En su ficha puedes registrar su pago para activar la membresía y armar su rutina y su plan alimenticio.</p>
        <div className="row">
          <button type="button" className="btn ghost" onClick={onAnother}>Agregar otro</button>
          <button type="button" className="btn ghost" onClick={onClose}>Cerrar</button>
        </div>
      </div>
    );
  }

  return (
    <form action={run} className="stack-sm">
      <h2>Agregar cliente</h2>
      <p className="small muted">Se crea su cuenta y te damos un enlace para que elija su contraseña. La membresía la activas después en su ficha.</p>
      <div className="grid g3">
        <label className="field">Nombre
          <input className="input sm" name="first_name" required maxLength={60} autoComplete="off" />
        </label>
        <label className="field">Apellido
          <input className="input sm" name="last_name" maxLength={60} autoComplete="off" />
        </label>
        <label className="field">Correo
          <input className="input sm" name="email" type="email" required maxLength={254} autoComplete="off" />
        </label>
      </div>
      {state?.error && (
        <p className="alert bad" role="alert">
          {state.error}{state.clientId && <> <Link href={`/admin/clients/${state.clientId}`} style={{ textDecoration: 'underline' }}>Abrir su ficha</Link></>}
        </p>
      )}
      <div className="row">
        <SubmitButton pendingText="Creando…">Crear cliente</SubmitButton>
        <button type="button" className="btn ghost" onClick={onClose}>Cancelar</button>
      </div>
    </form>
  );
}
