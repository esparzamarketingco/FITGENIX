import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="authwrap">
      <div className="card stack" style={{ maxWidth: 420, textAlign: 'center' }}>
        <p className="eyebrow">Error 404</p>
        <h1 className="display" style={{ fontSize: 36 }}>Página no encontrada</h1>
        <p className="muted">La página no existe o no tienes permiso para verla.</p>
        <Link className="btn primary" href="/">Volver al inicio</Link>
      </div>
    </main>
  );
}
