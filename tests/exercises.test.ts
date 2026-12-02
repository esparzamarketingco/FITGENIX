import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanExerciseInput } from '../lib/exercises.ts';

const base = { name: '  Sentadilla   con barra ', muscle_group: 'piernas', level: 'intermedio', equipment: 'Barra', instructions: 'Espalda neutra.', position: '3', active: 'on' };

test('ejercicios: limpia y acepta un enlace de YouTube', () => {
  const r = cleanExerciseInput({ ...base, youtube: 'https://youtu.be/dQw4w9WgXcQ?si=x' });
  assert.equal(r.name, 'Sentadilla con barra');
  assert.equal(r.youtube_id, 'dQw4w9WgXcQ');
  assert.equal(r.position, 3);
  assert.equal(r.active, true);
});

test('ejercicios: sin enlace queda sin video y sin casilla queda oculto', () => {
  const r = cleanExerciseInput({ ...base, youtube: '', active: undefined });
  assert.equal(r.youtube_id, null);
  assert.equal(r.active, false);
});

test('ejercicios: rechaza datos inválidos', () => {
  assert.throws(() => cleanExerciseInput({ ...base, youtube: 'https://vimeo.com/1' }), /YouTube/);
  assert.throws(() => cleanExerciseInput({ ...base, muscle_group: 'cuello' }), /grupo/);
  assert.throws(() => cleanExerciseInput({ ...base, level: 'experto' }), /nivel/);
  assert.throws(() => cleanExerciseInput({ ...base, name: 'x' }), /nombre/);
  assert.throws(() => cleanExerciseInput({ ...base, position: '1.5' }), /orden/);
});
