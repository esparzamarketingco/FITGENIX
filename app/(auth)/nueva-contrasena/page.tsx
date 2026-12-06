import { NewPasswordForm } from '../AuthForms';

export const metadata = { title: 'Nueva contraseña' };

export default function NewPasswordPage() {
  return (
    <div className="stack">
      <div><p className="eyebrow">Tu cuenta</p><h1 className="display" style={{ fontSize: 34, marginTop: 6 }}>Elige tu contraseña</h1></div>
      <NewPasswordForm />
    </div>
  );
}
