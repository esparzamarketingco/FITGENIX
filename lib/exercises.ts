/** Validación de los datos de un ejercicio que envía el admin (sin dependencias: se prueba con node --test). */
import { youtubeId } from './youtube.ts';

export const EXERCISE_GROUPS = ['pecho', 'espalda', 'piernas', 'gluteos', 'hombros', 'brazos', 'core', 'cardio', 'movilidad'] as const;
export const EXERCISE_LEVELS = ['principiante', 'intermedio', 'avanzado'] as const;

export type ExerciseInput = {
  name: string; muscle_group: string; level: string; equipment: string; instructions: string;
  youtube_id: string | null; position: number; active: boolean;
};

const str = (v: unknown) => (typeof v === 'string' ? v : '').trim();

export function cleanExerciseInput(raw: Record<string, unknown>): ExerciseInput {
  const name = str(raw.name).replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 80) throw new Error('El nombre debe tener entre 2 y 80 caracteres.');
  const muscle_group = str(raw.muscle_group);
  if (!(EXERCISE_GROUPS as readonly string[]).includes(muscle_group)) throw new Error('Elige un grupo muscular válido.');
  const level = str(raw.level) || 'principiante';
  if (!(EXERCISE_LEVELS as readonly string[]).includes(level)) throw new Error('Elige un nivel válido.');
  const equipment = str(raw.equipment);
  if (equipment.length > 60) throw new Error('El equipo debe tener máximo 60 caracteres.');
  const instructions = str(raw.instructions);
  if (instructions.length > 1500) throw new Error('Las indicaciones deben tener máximo 1500 caracteres.');
  const link = str(raw.youtube);
  const youtube_id = link ? youtubeId(link) : null;
  if (link && !youtube_id) throw new Error('Pega un enlace válido de YouTube (por ejemplo https://youtu.be/… o https://www.youtube.com/watch?v=…).');
  const pos = Number(str(raw.position) || '0');
  if (!Number.isInteger(pos) || pos < 0 || pos > 9999) throw new Error('El orden debe ser un número entero entre 0 y 9999.');
  const active = raw.active === 'on' || raw.active === true || raw.active === 'true';
  return { name, muscle_group, level, equipment, instructions, youtube_id, position: pos, active };
}
