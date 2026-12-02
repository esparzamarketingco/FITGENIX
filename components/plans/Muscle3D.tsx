// Cuerpo en 3D (frente y espalda) que ilumina el músculo que se trabaja.
// Es SVG con luz, volumen y brillo: no descarga imágenes, pesa poco y se ve nítido en cualquier pantalla.
import { useId } from 'react';

type Part =
  | 'chest' | 'delts' | 'rearDelts' | 'biceps' | 'triceps' | 'forearms' | 'abs' | 'obliques'
  | 'traps' | 'lats' | 'lowerBack' | 'glutes' | 'quads' | 'hamstrings' | 'calves';

const ALL: Part[] = ['chest', 'delts', 'rearDelts', 'biceps', 'triceps', 'forearms', 'abs', 'obliques', 'traps', 'lats', 'lowerBack', 'glutes', 'quads', 'hamstrings', 'calves'];

/** Grupo muscular (clave de FITGENIX) → músculos principales y secundarios. */
export const MUSCLE_MAP: Record<string, { main: Part[]; sec: Part[] }> = {
  pecho: { main: ['chest'], sec: ['delts', 'triceps'] },
  espalda: { main: ['lats', 'traps', 'lowerBack'], sec: ['rearDelts', 'biceps'] },
  hombros: { main: ['delts', 'rearDelts'], sec: ['traps', 'triceps'] },
  biceps: { main: ['biceps'], sec: ['forearms'] },
  triceps: { main: ['triceps'], sec: ['delts'] },
  brazos: { main: ['biceps', 'triceps'], sec: ['forearms'] },
  piernas: { main: ['quads', 'hamstrings', 'glutes'], sec: ['calves'] },
  cuadriceps: { main: ['quads'], sec: ['glutes'] },
  femoral: { main: ['hamstrings'], sec: ['glutes', 'lowerBack'] },
  gluteos: { main: ['glutes'], sec: ['hamstrings', 'quads'] },
  pantorrillas: { main: ['calves'], sec: [] },
  core: { main: ['abs', 'obliques'], sec: ['lowerBack'] },
  cardio: { main: ['quads', 'hamstrings', 'calves', 'glutes'], sec: ['abs', 'delts'] },
  movilidad: { main: [], sec: ALL },
  cuerpo_completo: {
    main: ['chest', 'delts', 'rearDelts', 'lats', 'traps', 'abs', 'quads', 'hamstrings', 'glutes'],
    sec: ['biceps', 'triceps', 'calves', 'obliques', 'lowerBack', 'forearms'],
  },
};

// Lado izquierdo de cada figura (100 × 200); el derecho se refleja.
const FRONT: { part: Part | null; d: string }[] = [
  { part: 'delts', d: 'M29 35 C22 36 19 43 20 51 C24 50 29 47 33 42 C34 38 32 35 29 35 Z' },
  { part: 'chest', d: 'M33 39 C38 36 45 36 49 38 L49 55 C43 58 36 57 32 52 C31 47 31 42 33 39 Z' },
  { part: 'biceps', d: 'M20 53 C23 51 27 51 28 54 C29 62 28 69 25 73 C22 74 19 72 18 68 C17 62 18 57 20 53 Z' },
  { part: 'forearms', d: 'M18 75 C21 74 25 75 25 78 C25 86 23 94 21 99 C19 100 16 99 15 97 C14 90 15 81 18 75 Z' },
  { part: 'obliques', d: 'M33 56 C36 59 39 60 40 62 L40 88 C37 87 35 84 34 80 C33 72 32 63 33 56 Z' },
  { part: 'abs', d: 'M41 59 L49 58 L49 92 C46 92 43 91 41 89 Z' },
  { part: null, d: 'M36 91 C40 93 45 95 49 96 L49 104 L37 104 C35 100 35 95 36 91 Z' },
  { part: 'quads', d: 'M35 104 L48 106 C49 116 48 130 46 146 C43 149 39 149 37 146 C34 133 33 117 35 104 Z' },
  { part: null, d: 'M37 148 C40 150 44 150 46 148 L46 155 C43 153 40 153 37 155 Z' },
  { part: 'calves', d: 'M37 156 C40 154 44 154 46 157 C46 167 45 178 44 188 C42 190 39 190 38 188 C36 178 35 166 37 156 Z' },
];

const BACK: { part: Part | null; d: string }[] = [
  { part: 'traps', d: 'M43 27 L49 26 L49 50 C45 46 39 40 33 36 C37 33 41 30 43 27 Z' },
  { part: 'rearDelts', d: 'M29 35 C22 36 19 43 20 51 C24 50 29 47 33 42 C33 39 32 36 29 35 Z' },
  { part: 'lats', d: 'M34 40 C39 43 45 48 49 52 L49 76 C44 78 39 78 36 76 C33 66 32 52 34 40 Z' },
  { part: 'lowerBack', d: 'M38 79 C42 80 46 80 49 79 L49 92 C45 92 41 91 38 89 Z' },
  { part: 'triceps', d: 'M20 53 C23 51 27 51 28 54 C29 62 28 69 25 73 C22 74 19 72 18 68 C17 62 18 57 20 53 Z' },
  { part: 'forearms', d: 'M18 75 C21 74 25 75 25 78 C25 86 23 94 21 99 C19 100 16 99 15 97 C14 90 15 81 18 75 Z' },
  { part: 'glutes', d: 'M36 92 C40 92 45 93 49 94 L49 112 C44 115 38 113 35 108 C34 102 34 96 36 92 Z' },
  { part: 'hamstrings', d: 'M35 113 C39 116 44 116 48 115 C49 125 48 136 46 146 C43 149 39 149 37 146 C34 135 34 123 35 113 Z' },
  { part: null, d: 'M37 148 C40 150 44 150 46 148 L46 153 C43 152 40 152 37 153 Z' },
  { part: 'calves', d: 'M36 154 C40 151 45 152 47 156 C47 166 45 176 44 186 C42 189 39 189 37 186 C35 176 34 164 36 154 Z' },
];

const MIRROR = 'translate(100 0) scale(-1 1)';

function Figure({ parts, x, main, sec, id, back }: { parts: typeof FRONT; x: number; main: Set<Part>; sec: Set<Part>; id: string; back?: boolean }) {
  const tone = (p: Part | null) => (p && main.has(p) ? 'm' : p && sec.has(p) ? 's' : 'i');
  const both = (d: string, props: React.SVGProps<SVGPathElement>) => (
    <>
      <path d={d} {...props} />
      <path d={d} {...props} transform={MIRROR} />
    </>
  );
  return (
    <g transform={`translate(${x} 0)`}>
      {/* plataforma y sombra en el piso */}
      <ellipse cx="50" cy="195" rx="26" ry="5" fill={`url(#${id}-floor)`} />
      <ellipse cx="50" cy="195" rx="22" ry="3.6" fill="none" stroke={`url(#${id}-ring)`} strokeWidth="0.9" />
      <g filter={`url(#${id}-drop)`}>
        {/* silueta: cada pieza engrosada con el color de la piel para que el cuerpo se vea sólido */}
        <g fill={`url(#${id}-skin)`} stroke={`url(#${id}-skin)`} strokeWidth="3.2" strokeLinejoin="round">
          <circle cx="50" cy="14" r="10" />
          <rect x="44.5" y="22" width="11" height="9" rx="3" />
          {parts.map((s, i) => <g key={i}>{both(s.d, {})}</g>)}
          <ellipse cx="17.6" cy="103" rx="3.4" ry="4.6" />
          <ellipse cx="82.4" cy="103" rx="3.4" ry="4.6" />
          <ellipse cx="41" cy="192" rx="5" ry="2.8" />
          <ellipse cx="59" cy="192" rx="5" ry="2.8" />
        </g>
        {/* halo de los músculos que se trabajan */}
        <g fill="var(--lime, #C6FF1A)" opacity="0.55" filter={`url(#${id}-glow)`}>
          {parts.filter((s) => s.part && main.has(s.part)).map((s, i) => <g key={i}>{both(s.d, {})}</g>)}
        </g>
        {/* músculos con volumen: color, brillo y fibras */}
        {parts.map((s, i) => {
          if (!s.part) return null;
          const t = tone(s.part);
          return (
            <g key={i}>
              {both(s.d, { fill: `url(#${id}-${t})`, stroke: 'rgba(3, 6, 10, .75)', strokeWidth: 0.7 })}
              {both(s.d, { fill: `url(#${id}-fib)`, opacity: t === 'i' ? 0.5 : 0.8 })}
              {both(s.d, { fill: `url(#${id}-gloss)` })}
            </g>
          );
        })}
        {/* cabeza con luz */}
        <circle cx="50" cy="14" r="10" fill={`url(#${id}-head)`} />
        {!back && <ellipse cx="46.5" cy="10" rx="3.6" ry="2.4" fill="rgba(255,255,255,.18)" />}
      </g>
    </g>
  );
}

export function Muscle3D({ group, size = 72, labels = false, title }: { group: string; size?: number; labels?: boolean; title?: string }) {
  const id = `m3d${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const m = MUSCLE_MAP[group] ?? { main: [], sec: [] };
  const main = new Set(m.main);
  const sec = new Set(m.sec);
  const h = labels ? 214 : 202;
  return (
    <svg viewBox={`0 0 200 ${h}`} width={size} height={Math.round((size * h) / 200)} role="img"
      aria-label={title ?? `Músculo que se trabaja: ${group}`} style={{ display: 'block', flexShrink: 0, overflow: 'visible' }}>
      <defs>
        <radialGradient id={`${id}-m`} cx="0.32" cy="0.28" r="0.85">
          <stop offset="0" stopColor="#F7FFC9" />
          <stop offset="0.28" stopColor="#D9FF5C" />
          <stop offset="0.6" stopColor="#A6E000" />
          <stop offset="1" stopColor="#4C7300" />
        </radialGradient>
        <radialGradient id={`${id}-s`} cx="0.32" cy="0.28" r="0.85">
          <stop offset="0" stopColor="#9FB86A" />
          <stop offset="0.55" stopColor="#5F7A2A" />
          <stop offset="1" stopColor="#2A3812" />
        </radialGradient>
        <radialGradient id={`${id}-i`} cx="0.32" cy="0.28" r="0.85">
          <stop offset="0" stopColor="#6B7484" />
          <stop offset="0.5" stopColor="#3B414D" />
          <stop offset="1" stopColor="#1C2028" />
        </radialGradient>
        <linearGradient id={`${id}-skin`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2E333D" />
          <stop offset="1" stopColor="#14171D" />
        </linearGradient>
        <radialGradient id={`${id}-head`} cx="0.36" cy="0.32" r="0.8">
          <stop offset="0" stopColor="#5E6675" />
          <stop offset="0.6" stopColor="#2F343E" />
          <stop offset="1" stopColor="#15181E" />
        </radialGradient>
        <linearGradient id={`${id}-gloss`} x1="0" y1="0" x2="0.55" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.42" />
          <stop offset="0.38" stopColor="#fff" stopOpacity="0.06" />
          <stop offset="1" stopColor="#000" stopOpacity="0.28" />
        </linearGradient>
        <pattern id={`${id}-fib`} width="2.4" height="2.4" patternUnits="userSpaceOnUse" patternTransform="rotate(70)">
          <line x1="0" y1="0" x2="0" y2="2.4" stroke="rgba(0,0,0,.22)" strokeWidth="0.55" />
        </pattern>
        <radialGradient id={`${id}-floor`}>
          <stop offset="0" stopColor="#000" stopOpacity="0.65" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-ring`} x1="0" x2="1">
          <stop offset="0" stopColor="#C6FF1A" stopOpacity="0" />
          <stop offset="0.5" stopColor="#C6FF1A" stopOpacity="0.55" />
          <stop offset="1" stopColor="#C6FF1A" stopOpacity="0" />
        </linearGradient>
        <filter id={`${id}-drop`} x="-20%" y="-10%" width="140%" height="125%">
          <feDropShadow dx="1.2" dy="2" stdDeviation="1.6" floodColor="#000" floodOpacity="0.55" />
        </filter>
        <filter id={`${id}-glow`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3.2" />
        </filter>
      </defs>
      <Figure parts={FRONT} x={0} main={main} sec={sec} id={id} />
      <Figure parts={BACK} x={100} main={main} sec={sec} id={id} back />
      {labels && (
        <g fontSize="9" fill="var(--fg-soft, #9aa3b2)" textAnchor="middle" fontFamily="var(--display, sans-serif)" letterSpacing="1.5">
          <text x="50" y="212">FRENTE</text>
          <text x="150" y="212">ESPALDA</text>
        </g>
      )}
    </svg>
  );
}
