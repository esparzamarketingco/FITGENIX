import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanExerciseInput } from '../lib/exercises.ts';

const base = { name: '  Sentadilla   con barra ', muscle_group: 'cuadriceps', level: 'intermedio', equipment: 'Barra', instructions: 'Espalda neutra.', position: '3', active: 'on' };

test('ejercicios: limpia el nombre y acepta los grupos nuevos', () => {
  const r = cleanExerciseInput(base);
  assert.equal(r.name, 'Sentadilla con barra');
  assert.equal(r.muscle_group, 'cuadriceps');
  assert.equal(r.position, 3);
  assert.equal(r.active, true);
  assert.equal('youtube_id' in r, false);
});

test('ejercicios: sin casilla queda oculto', () => {
  assert.equal(cleanExerciseInput({ ...base, active: undefined }).active, false);
});

test('ejercicios: rechaza datos inválidos', () => {
  assert.throws(() => cleanExerciseInput({ ...base, muscle_group: 'cuello' }), /grupo/);
  assert.throws(() => cleanExerciseInput({ ...base, level: 'experto' }), /nivel/);
  assert.throws(() => cleanExerciseInput({ ...base, name: 'x' }), /nombre/);
  assert.throws(() => cleanExerciseInput({ ...base, position: '1.5' }), /orden/);
});
