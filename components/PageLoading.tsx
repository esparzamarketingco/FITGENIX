/** Esqueleto que se muestra al instante mientras el servidor prepara la página. */
export function PageLoading({ cards = 4 }: { cards?: number }) {
  return (
    <div className="stack" aria-busy="true" aria-live="polite">
      <span className="sr-only">Cargando…</span>
      <div className="sk sk-title" />
      <div className="grid g4">
        {Array.from({ length: cards }).map((_, i) => <div key={i} className="card"><div className="sk sk-line" /><div className="sk sk-line short" /></div>)}
      </div>
      <div className="card stack-sm">
        <div className="sk sk-line" /><div className="sk sk-line" /><div className="sk sk-line short" />
      </div>
    </div>
  );
}
