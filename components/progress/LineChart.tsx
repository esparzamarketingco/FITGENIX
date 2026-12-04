'use client';
import { useEffect, useRef, useState } from 'react';
import { fmt, shortDate } from '@/lib/progress';

type Point = { date: string; value: number };

/** Ticks "redondos" para el eje Y (3 a 5 marcas). */
function niceTicks(min: number, max: number) {
  if (min === max) { min -= 1; max += 1; }
  const span = max - min;
  const raw = span / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= 5) ?? raw;
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 100) / 100);
  return ticks;
}

const DAY = 86_400_000;
const t = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));

/** Línea de una sola medida en el tiempo, con cruz y globo al pasar el dedo o el mouse. */
export function LineChart({ points, unit, label }: { points: Point[]; unit: string; label: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  // El dibujo usa el ancho real (no se escala), así el texto queda del mismo tamaño en celular y computadora.
  const [width, setWidth] = useState(640);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const W = width, H = Math.round(Math.min(260, Math.max(190, W * 0.38))), L = 40, R = 14, T = 14, B = 30;
  if (!points.length) return null;

  const ticks = niceTicks(Math.min(...points.map((p) => p.value)), Math.max(...points.map((p) => p.value)));
  const y0 = ticks[0], y1 = ticks[ticks.length - 1];
  const x0 = t(points[0].date), x1 = Math.max(t(points[points.length - 1].date), x0 + DAY);
  const single = points.length === 1;
  const X = (iso: string) => (single ? (L + W - R) / 2 : L + ((t(iso) - x0) / (x1 - x0)) * (W - L - R));
  const Y = (v: number) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${X(p.date).toFixed(1)},${Y(p.value).toFixed(1)}`).join(' ');
  const area = `${d} L${X(points[points.length - 1].date).toFixed(1)},${H - B} L${X(points[0].date).toFixed(1)},${H - B} Z`;
  // Fechas del eje X: primera, última y una en medio si hay espacio.
  const xLabels = single ? [points[0]] : points.length > 4 ? [points[0], points[Math.floor((points.length - 1) / 2)], points[points.length - 1]] : [points[0], points[points.length - 1]];
  const years = new Set(points.map((p) => p.date.slice(0, 4))).size > 1;

  function move(e: React.PointerEvent) {
    const box = wrap.current?.getBoundingClientRect();
    if (!box) return;
    const x = ((e.clientX - box.left) / box.width) * W;
    let best = 0;
    points.forEach((p, i) => { if (Math.abs(X(p.date) - x) < Math.abs(X(points[best].date) - x)) best = i; });
    setHover(best);
  }
  const h = hover == null ? null : points[hover];
  const prev = hover ? points[hover - 1] : null;

  return (
    <div className="chart" ref={wrap} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label} de ${shortDate(points[0].date, true)} a ${shortDate(points[points.length - 1].date, true)}`}>
        <defs>
          <linearGradient id="chart-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--lime)" stopOpacity=".22" /><stop offset="1" stopColor="var(--lime)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke="var(--line)" strokeWidth="1" />
            <text x={L - 8} y={Y(v) + 4} textAnchor="end" className="chart-tick">{fmt(v)}</text>
          </g>
        ))}
        {xLabels.map((p, i) => (
          <text key={p.date} x={X(p.date)} y={H - 8} className="chart-tick"
            textAnchor={single ? 'middle' : i === 0 ? 'start' : i === xLabels.length - 1 ? 'end' : 'middle'}>{shortDate(p.date, years)}</text>
        ))}
        {!single && <path d={area} fill="url(#chart-fill)" />}
        {!single && <path d={d} fill="none" stroke="var(--lime)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
        {h && <line x1={X(h.date)} x2={X(h.date)} y1={T} y2={H - B} stroke="var(--dim)" strokeWidth="1" strokeDasharray="3 3" />}
        {points.map((p, i) => (
          <circle key={p.date} cx={X(p.date)} cy={Y(p.value)} r={i === hover ? 6 : points.length > 40 ? 0 : 4}
            fill="var(--lime)" stroke="var(--bg)" strokeWidth="2" />
        ))}
      </svg>
      {h && (
        <div className="chart-tip" style={{ left: `${(X(h.date) / W) * 100}%`, top: `${(Y(h.value) / H) * 100}%` }}>
          <b className="mono">{fmt(h.value)} {unit}</b>
          <span>{shortDate(h.date, true)}</span>
          {prev && <span className="dim">{h.value - prev.value > 0 ? '+' : h.value - prev.value < 0 ? '−' : ''}{fmt(Math.abs(Math.round((h.value - prev.value) * 10) / 10))} vs. anterior</span>}
        </div>
      )}
    </div>
  );
}
