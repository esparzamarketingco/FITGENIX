import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanPlanInput, detectSubscriptionChanges, grantsAccess, isLiveKey, nextGrace, normalizeStatus, revenue, toIso } from '../lib/billing/logic.ts';
import { cardLabel, money, statusLabel } from '../lib/billing/format.ts';

const now = new Date('2026-12-01T12:00:00Z');
const day = 86_400_000;
const iso = (ms: number) => new Date(now.getTime() + ms).toISOString();

test('acceso: solo estados pagados o dentro de gracia', () => {
  assert.equal(grantsAccess({ status: 'active', current_period_end: iso(10 * day), grace_until: null }, now), true);
  assert.equal(grantsAccess({ status: 'trialing', current_period_end: iso(3 * day), grace_until: null }, now), true);
  assert.equal(grantsAccess({ status: 'active', current_period_end: iso(-3 * day), grace_until: null }, now), false);
  assert.equal(grantsAccess({ status: 'past_due', current_period_end: iso(day), grace_until: iso(day) }, now), true);
  assert.equal(grantsAccess({ status: 'past_due', current_period_end: iso(day), grace_until: iso(-1000) }, now), false);
  for (const s of ['incomplete', 'incomplete_expired', 'unpaid', 'canceled', 'paused']) {
    assert.equal(grantsAccess({ status: s, current_period_end: iso(10 * day), grace_until: iso(10 * day) }, now), false, s);
  }
});

test('gracia: empieza en el primer fallo, no se reinicia y se limpia al pagar', () => {
  const g = nextGrace('past_due', null, 7, now);
  assert.equal(g.grace_until, iso(7 * day));
  const retry = nextGrace('past_due', g, 7, new Date(now.getTime() + 3 * day));
  assert.equal(retry.grace_until, g.grace_until, 'un reintento fallido no alarga la gracia');
  assert.deepEqual(nextGrace('active', g, 7, null), { payment_failed_at: null, grace_until: null });
  assert.equal(nextGrace('past_due', null, 0, now).grace_until, now.toISOString(), 'gracia de 0 días');
});

test('cambios detectados en customer.subscription.updated', () => {
  const cur = { status: 'active', cancel_at_period_end: true, cancel_at: null, default_payment_method: 'pm_2', price_id: 'price_pro' };
  assert.deepEqual(detectSubscriptionChanges({ cancel_at_period_end: false }, cur), ['cancel_scheduled']);
  assert.deepEqual(detectSubscriptionChanges({ cancel_at_period_end: true }, { ...cur, cancel_at_period_end: false }), ['cancel_reverted']);
  assert.deepEqual(detectSubscriptionChanges({ items: { data: [{ price: { id: 'price_starter' } }] } }, { ...cur, cancel_at_period_end: false }), ['plan_changed']);
  assert.deepEqual(detectSubscriptionChanges({ default_payment_method: 'pm_1' }, { ...cur, cancel_at_period_end: false }), ['card_updated']);
  assert.deepEqual(detectSubscriptionChanges({ status: 'past_due' }, { ...cur, cancel_at_period_end: false }), ['status_changed']);
  assert.deepEqual(detectSubscriptionChanges(undefined, cur), []);
  assert.deepEqual(detectSubscriptionChanges({ cancel_at: null }, { ...cur, cancel_at_period_end: false, cancel_at: 1_800_000_000 }), ['cancel_scheduled']);
});

test('estados y claves', () => {
  assert.equal(normalizeStatus('past_due'), 'past_due');
  assert.throws(() => normalizeStatus('weird'));
  assert.equal(isLiveKey('sk_live_abc'), true);
  assert.equal(isLiveKey('rk_live_abc'), true);
  assert.equal(isLiveKey('sk_test_abc'), false);
  assert.equal(toIso(0), null);
  assert.equal(toIso(1_764_590_400), '2025-12-01T12:00:00.000Z');
});

test('ingresos: bruto, reembolsos y comisiones por separado', () => {
  assert.deepEqual(revenue({ gross_cents: 10000, refunded_cents: 1999, fee_cents: 320 }), { gross: 10000, refunded: 1999, fees: 320, net: 7681 });
});

test('plan editado desde el panel', () => {
  const p = cleanPlanInput({ name: ' FITGENIX PRO ', tagline: 'x', benefits: 'a\n\n b \n', features: ['nutrition', 'hack'], price: '$39.99', recommended: 'on', active: 'on' }, ['nutrition', 'workouts']);
  assert.equal(p.amount_cents, 3999);
  assert.deepEqual(p.benefits, ['a', 'b']);
  assert.deepEqual(p.features, ['nutrition']);
  assert.equal(p.recommended, true);
  assert.throws(() => cleanPlanInput({ name: 'X Y', tagline: '', benefits: '', features: [], price: '0.10', recommended: null, active: null }, []));
  assert.throws(() => cleanPlanInput({ name: 'X Y', tagline: '', benefits: '', features: [], price: '39.999', recommended: null, active: null }, []));
  assert.throws(() => cleanPlanInput({ name: '', tagline: '', benefits: '', features: [], price: '10', recommended: null, active: null }, []));
});

test('formato', () => {
  assert.equal(money(3999), '$39.99');
  assert.equal(statusLabel('past_due').label, 'Pago atrasado');
  assert.equal(statusLabel(null).label, 'Sin membresía');
  assert.equal(cardLabel('visa', '4242'), 'Visa •••• 4242');
  assert.equal(cardLabel('visa', null), null);
});
