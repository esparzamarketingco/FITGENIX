import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gramsFor, macroSplit, macrosFor, mealTotals, quantityLabel, type FoodValues } from '../lib/nutrition.ts';
import { cleanDays, cleanFood, cleanMeals } from '../lib/validate.ts';
import { food3dSrc, foodEmoji } from '../lib/food3d.ts';

const ID = '11111111-1111-4111-8111-111111111111';
const egg: FoodValues = { kcal: 155, protein: 13, carbs: 1.1, fat: 11, fiber: 0, unit_grams: 50 };
const chicken: FoodValues = { kcal: 165, protein: 31, carbs: 0, fat: 3.6, fiber: 0, unit_grams: null };

test('nutrición: piezas se convierten a gramos y los macros son por 100 g', () => {
  assert.equal(gramsFor(egg, 3), 150);
  assert.equal(gramsFor(chicken, 150), 150);
  assert.equal(Math.round(macrosFor(egg, 2).kcal), 155);
  assert.equal(Math.round(macrosFor(chicken, 150).protein * 10) / 10, 46.5);
  const foods = new Map([['a', egg], ['b', chicken]]);
  assert.equal(Math.round(mealTotals([{ food_id: 'a', quantity: 2 }, { food_id: 'b', quantity: 100 }, { food_id: 'x', quantity: 9 }], foods).kcal), 320);
  assert.equal(quantityLabel({ unit_grams: 50, unit_label: 'pza' }, 2), '2 pzas (100 g)');
  assert.equal(quantityLabel({ unit_grams: null, unit_label: null }, 120), '120 g');
  const s = macroSplit({ kcal: 0, protein: 25, carbs: 25, fat: 0, fiber: 0 });
  assert.deepEqual(s, { protein: 50, carbs: 50, fat: 0 });
});

test('plan alimenticio: limpia comidas y rechaza datos malos', () => {
  const m = cleanMeals([{ name: '  ', time: '07:00', items: [{ food_id: ID, quantity: '2.25', comment: ' x ' }] }]);
  assert.equal(m[0].name, 'Comida 1');
  assert.equal(m[0].items[0].quantity, 2.3);
  assert.equal(m[0].items[0].comment, 'x');
  assert.throws(() => cleanMeals(Array(13).fill({})), /12/);
  assert.throws(() => cleanMeals([{ items: [{ food_id: 'nope', quantity: 1 }] }]), /Alimento/);
  assert.throws(() => cleanMeals([{ items: [{ food_id: ID, quantity: 0 }] }]), /cantidades/);
});

test('rutina: respeta los días por semana y valida series y cardio', () => {
  const days = cleanDays([
    { name: 'Pierna', exercises: [{ exercise_id: ID, sets: 4, reps: '', rest: '' }], cardio: { cardio_type: 'Correr', duration_min: 20, intensity: 'Rara' } },
    { exercises: [] }, { exercises: [] },
  ], 2);
  assert.equal(days.length, 2);
  assert.equal(days[0].exercises[0].reps, '12');
  assert.equal(days[0].exercises[0].rest, '60 s');
  assert.equal(days[0].cardio?.intensity, 'Moderada');
  assert.throws(() => cleanDays([], 1), /2 a 7/);
  assert.throws(() => cleanDays([{ exercises: [{ exercise_id: ID, sets: 0 }] }], 3), /Series/);
  assert.throws(() => cleanDays([{ exercises: [], cardio: { cardio_type: 'Nadar', duration_min: 10 } }], 3), /cardio/);
});

test('alimento nuevo: valida categoría, macros y piezas', () => {
  const f = cleanFood({ name: ' Pan  de centeno ', category: 'Carbohidratos', kcal: '259', protein: '8,5', carbs: '48', fat: '3.3', fiber: '5.8', unit_grams: '32', unit_label: '' });
  assert.equal(f.name, 'Pan de centeno');
  assert.equal(f.protein, 8.5);
  assert.equal(f.unit_label, 'pieza');
  assert.equal(cleanFood({ ...f, unit_grams: '' }).unit_label, null);
  assert.throws(() => cleanFood({ ...f, category: 'Postres' }), /categoría/);
  assert.throws(() => cleanFood({ ...f, protein: 90, carbs: 40 }), /100 g/);
  assert.throws(() => cleanFood({ ...f, kcal: -1 }), /calorías/);
});

test('imágenes 3D de alimentos: usa la del emoji o la de su categoría', () => {
  assert.equal(food3dSrc(foodEmoji({ icon: '🥑', category: 'Grasas saludables' })), '/food3d/1f951.webp');
  assert.equal(food3dSrc(foodEmoji({ icon: null, category: 'Frutas' })), '/food3d/1f34e.webp');
  assert.equal(food3dSrc('☀️'), '/food3d/2600.webp');
  assert.equal(food3dSrc('🦄'), null);
});
