import assert from 'node:assert/strict';
import test from 'node:test';
import { hashPassword, verifyPassword } from '../src/utils/password.js';

test('password hashes verify without storing the plaintext', async () => {
  const password = 'StagePilot-Strong-Passphrase-2026!';
  const hash = await hashPassword(password);

  assert.notEqual(hash, password);
  assert.equal(await verifyPassword(password, hash), true);
  assert.equal(await verifyPassword('incorrect-password', hash), false);
});
