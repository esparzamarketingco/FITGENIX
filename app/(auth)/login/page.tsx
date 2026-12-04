import { redirect } from 'next/navigation';
import { getSession, homeFor } from '@/lib/auth';
import { LoginForm } from '../AuthForms';

export const metadata = { title: 'Iniciar sesión' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { user, profile } = await getSession();
  if (user) redirect(homeFor(profile));
  const sp = await searchParams;
  return (
    <div className="stack">
      <div><p className="eyebrow">Bienvenido</p><h1 className="display" style={{ fontSize: 34, marginTop: 6 }}>Iniciar sesión</h1></div>
      {sp.error && <p className="alert bad">El enlace no es válido, ya se usó o venció. Si ya confirmaste tu correo, inicia sesión aquí; si no, pide uno nuevo en "Olvidé mi contraseña".</p>}
      <LoginForm next={sp.next} />
    </div>
  );
}
