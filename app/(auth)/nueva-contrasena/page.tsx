import { NewPasswordForm } from '../AuthForms';

export const metadata = { title: 'Nueva contraseña' };

export default function NewPasswordPage() {
  return (
    <div className="stack">
      <div><p className="eyebrow">Recuperar acceso</p><h1 className="display" style={{ fontSize: 34, marginTop: 6 }}>Nueva contraseña</h1></div>
      <NewPasswordForm />
    </div>
  );
}
