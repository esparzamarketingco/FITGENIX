import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, change, checkDate, cleanBodyLog, isISODate, shortDate, signed, streakWeeks, weekStart, weeklyCounts, type BodyLog } from '../lib/progress.ts';

const NOW = Date.UTC(2026, 11, 4, 15); // jueves 4 dic 2026

test('progreso: fechas válidas, no futuras ni muy antiguas', () => {
  assert.ok(isISODate('2026-02-28'));
  assert.ok(!isISODate('2026-02-30'));
  assert.equal(checkDate('2026-12-05', NOW), '2026-12-05'); // mañana: otra zona horaria
  assert.throws(() => checkDate('2026-12-07', NOW), /futuro/);
  assert.throws(() => checkDate('2019-12-31', NOW), /antigua/);
  assert.throws(() => checkDate('2026-11-20', NOW, 2), /antigua/);
  assert.equal(checkDate('2026-12-02', NOW, 2), '2026-12-02');
  assert.throws(() => checkDate('ayer', NOW), /inválida/);
});

test('progreso: limpia peso y medidas', () => {
  const r = cleanBodyLog({ logged_on: '2026-12-04', weight_lb: '182,45', waist_in: '', note: '  en ayunas ' }, NOW);
  assert.equal(r.weight_lb, 182.5);
  assert.equal(r.waist_in, null);
  assert.equal(r.note, 'en ayunas');
  assert.throws(() => cleanBodyLog({ logged_on: '2026-12-04' }, NOW), /al menos una medida/);
  assert.throws(() => cleanBodyLog({ logged_on: '2026-12-04', weight_lb: '18' }, NOW), /Peso/);
  assert.throws(() => cleanBodyLog({ logged_on: '2026-12-04', arm_in: 'abc' }, NOW), /Brazo/);
});

test('progreso: cambio entre el primer y el último registro', () => {
  const log = (d: string, w: number | null): BodyLog => ({ id: d, logged_on: d, weight_lb: w, waist_in: null, hip_in: null, chest_in: null, arm_in: null, thigh_in: null, note: '' });
  const c = change([log('2026-12-01', 178.2), log('2026-11-01', 185), log('2026-11-15', null)], 'weight_lb');
  assert.deepEqual([c?.first.value, c?.last.value, c?.diff, c?.count], [185, 178.2, -6.8, 2]);
  assert.equal(change([], 'waist_in'), null);
  assert.equal(signed(-6.8), '−6.8');
  assert.equal(signed(2), '+2');
});

test('progreso: semanas de lunes a domingo y racha', () => {
  assert.equal(weekStart('2026-12-04'), '2026-11-30');
  assert.equal(weekStart('2026-12-06'), '2026-11-30'); // domingo
  assert.equal(weekStart('2026-11-30'), '2026-11-30');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  const logs = ['2026-12-01', '2026-12-03', '2026-11-24', '2026-11-25', '2026-11-17', '2026-11-18', '2026-11-04'].map((done_on) => ({ done_on }));
  const w = weeklyCounts(logs, '2026-12-04', 4);
  assert.deepEqual(w.map((x) => x.count), [0, 2, 2, 2]);
  assert.equal(w[3].start, '2026-11-30');
  assert.equal(streakWeeks(logs, '2026-12-04', 2), 3);
  assert.equal(streakWeeks(logs, '2026-12-04', 3), 0);
  assert.equal(shortDate('2026-12-04'), '4 dic');
});
