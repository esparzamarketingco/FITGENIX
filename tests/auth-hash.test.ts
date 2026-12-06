import { test } from 'node:test';
import assert from 'node:assert/strict';
import { destinationAfterHash, parseAuthHash } from '../lib/auth-hash.ts';

test('lee la sesión de una invitación', () => {
  const h = parseAuthHash('#access_token=aaa&expires_in=3600&refresh_token=bbb&token_type=bearer&type=invite');
  assert.deepEqual(h, { kind: 'session', access_token: 'aaa', refresh_token: 'bbb', type: 'invite' });
  assert.equal(destinationAfterHash('invite'), '/nueva-contrasena');
  assert.equal(destinationAfterHash('recovery'), '/nueva-contrasena');
  assert.equal(destinationAfterHash('signup'), '/login');
  assert.equal(destinationAfterHash(null), '/login');
});

test('detecta un enlace vencido', () => {
  assert.deepEqual(parseAuthHash('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid'), { kind: 'error' });
});

test('ignora fragmentos que no son de Supabase', () => {
  assert.equal(parseAuthHash(''), null);
  assert.equal(parseAuthHash('#pricing'), null);
  assert.equal(parseAuthHash('#access_token=solo'), null);
});
