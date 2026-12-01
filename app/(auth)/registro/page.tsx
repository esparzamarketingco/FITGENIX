import { RegisterForm } from '../AuthForms';

export const metadata = { title: 'Crear cuenta' };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const safe = next && next.startsWith('/') && !next.startsWith('//') ? next : undefined;
  return (
    <div className="stack">
      <div><p className="eyebrow">Únete a FITGENIX</p><h1 className="display" style={{ fontSize: 34, marginTop: 6 }}>Crear cuenta</h1></div>
      <RegisterForm next={safe} />
    </div>
  );
}
