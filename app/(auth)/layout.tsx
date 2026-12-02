import { Brand } from '@/components/Brand';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="authwrap">
      <div className="authcard stack">
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}><Brand /></div>
        <div className="card lime">{children}</div>
      </div>
    </main>
  );
}
