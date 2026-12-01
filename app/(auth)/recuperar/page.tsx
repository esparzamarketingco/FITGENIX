import { ResetForm } from '../AuthForms';

export const metadata = { title: 'Recuperar contraseña' };

export default function ResetPage() {
  return (
    <div className="stack">
      <div><p className="eyebrow">Recuperar acceso</p><h1 className="display" style={{ fontSize: 34, marginTop: 6 }}>Olvidé mi contraseña</h1></div>
      <p className="muted small">Te enviaremos un enlace a tu correo para crear una nueva contraseña.</p>
      <ResetForm />
    </div>
  );
}
