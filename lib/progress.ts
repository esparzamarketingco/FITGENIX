// Progreso del cliente: validación y cálculos sin dependencias (se prueban con node --test).
// Unidades de EE. UU.: peso en libras (lb) y medidas en pulgadas (in).

export type BodyLog = {
  id: string; logged_on: string; weight_lb: number | null; waist_in: number | null; hip_in: number | null;
  chest_in: number | null; arm_in: number | null; thigh_in: number | null; note: string;
};
export type ProgressPhoto = { id: string; taken_on: string; pose: Pose; url: string | null };
export type WorkoutLog = { id: string; done_on: string; day_number: number; day_name: string };

export const METRICS = [
  { key: 'weight_lb', label: 'Peso', unit: 'lb', min: 50, max: 800 },
  { key: 'waist_in', label: 'Cintura', unit: 'in', min: 10, max: 90 },
  { key: 'hip_in', label: 'Cadera', unit: 'in', min: 10, max: 90 },
  { key: 'chest_in', label: 'Pecho', unit: 'in', min: 10, max: 90 },
  { key: 'arm_in', label: 'Brazo', unit: 'in', min: 4, max: 40 },
  { key: 'thigh_in', label: 'Muslo', unit: 'in', min: 6, max: 60 },
] as const;
export type MetricKey = (typeof METRICS)[number]['key'];

export const POSES = [
  { key: 'frente', label: 'Frente' },
  { key: 'lado', label: 'Lado' },
  { key: 'espalda', label: 'Espalda' },
] as const;
export type Pose = (typeof POSES)[number]['key'];
export const isPose = (v: unknown): v is Pose => POSES.some((p) => p.key === v);

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const DAY = 86_400_000;

/** Fecha local del aparato del cliente en formato AAAA-MM-DD. */
export function localISO(d: Date = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const toUTC = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
export const addDays = (iso: string, n: number) => new Date(toUTC(iso) + n * DAY).toISOString().slice(0, 10);

export function isISODate(v: unknown): v is string {
  if (typeof v !== 'string' || !ISO.test(v)) return false;
  return new Date(toUTC(v)).toISOString().slice(0, 10) === v;
}

/** Fecha que manda el aparato del cliente: válida, desde 2020 y a lo mucho mañana (por las zonas horarias). */
export function checkDate(v: unknown, now = Date.now(), maxPastDays = 365 * 10): string {
  if (!isISODate(v)) throw new Error('Fecha inválida.');
  const t = toUTC(v);
  if (t > now + DAY) throw new Error('La fecha no puede ser en el futuro.');
  if (t < Date.UTC(2020, 0, 1) || t < now - (maxPastDays + 1) * DAY) throw new Error('La fecha es muy antigua.');
  return v;
}

/** Limpia lo que manda el formulario de peso y medidas. Acepta coma decimal ("72,5"). */
export function cleanBodyLog(input: Record<string, unknown>, now = Date.now()) {
  const logged_on = checkDate(input.logged_on, now);
  const out: Record<MetricKey, number | null> = { weight_lb: null, waist_in: null, hip_in: null, chest_in: null, arm_in: null, thigh_in: null };
  for (const m of METRICS) {
    const raw = typeof input[m.key] === 'number' ? String(input[m.key]) : String(input[m.key] ?? '').trim().replace(',', '.');
    if (!raw) continue;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < m.min || n > m.max) throw new Error(`${m.label}: escribe un número entre ${m.min} y ${m.max} ${m.unit}.`);
    out[m.key] = Math.round(n * 10) / 10;
  }
  if (Object.values(out).every((v) => v == null)) throw new Error('Escribe tu peso o al menos una medida.');
  const note = typeof input.note === 'string' ? input.note.trim().slice(0, 500) : '';
  return { logged_on, ...out, note };
}

/** Puntos de una medida en orden de fecha (sin los días en que no se anotó). */
export function series(logs: BodyLog[], key: MetricKey) {
  return logs
    .filter((l) => l[key] != null)
    .map((l) => ({ date: l.logged_on, value: Number(l[key]) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Cambio entre el primer y el último registro de una medida. */
export function change(logs: BodyLog[], key: MetricKey) {
  const s = series(logs, key);
  if (!s.length) return null;
  const first = s[0], last = s[s.length - 1];
  return { first, last, diff: Math.round((last.value - first.value) * 10) / 10, count: s.length };
}

/** Lunes de la semana de una fecha. */
export function weekStart(iso: string) {
  const dow = new Date(toUTC(iso)).getUTCDay(); // 0 = domingo
  return addDays(iso, -((dow + 6) % 7));
}

/** Entrenamientos por semana: la actual y las anteriores (de la más antigua a la actual). */
export function weeklyCounts(logs: Pick<WorkoutLog, 'done_on'>[], today: string, weeks = 8) {
  const current = weekStart(today);
  return Array.from({ length: weeks }, (_, i) => {
    const start = addDays(current, -7 * (weeks - 1 - i));
    const end = addDays(start, 6);
    return { start, count: logs.filter((l) => l.done_on >= start && l.done_on <= end).length };
  });
}

/** Semanas seguidas (hasta la anterior, más la actual si ya cumplió) en que completó todos los días de su rutina. */
export function streakWeeks(logs: Pick<WorkoutLog, 'done_on'>[], today: string, daysPerWeek: number) {
  if (!daysPerWeek) return 0;
  const w = weeklyCounts(logs, today, 52);
  let n = w[w.length - 1].count >= daysPerWeek ? 1 : 0;
  for (let i = w.length - 2; i >= 0 && w[i].count >= daysPerWeek; i--) n++;
  return n;
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
/** "3 dic" o "3 dic 2026" si se pide el año. */
export function shortDate(iso: string, year = false) {
  const d = `${+iso.slice(8, 10)} ${MONTHS[+iso.slice(5, 7) - 1]}`;
  return year ? `${d} ${iso.slice(0, 4)}` : d;
}

export const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
export const signed = (n: number) => (n > 0 ? `+${fmt(n)}` : n < 0 ? `−${fmt(-n)}` : '0');
