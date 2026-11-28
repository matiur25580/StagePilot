import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createAccessToken,
  createRefreshToken,
  hashRefreshToken,
  verifyAccessToken,
} from '../src/utils/tokens.js';

test('access tokens contain the authenticated subject and verify', () => {
  const token = createAccessToken('507f1f77bcf86cd799439011');
  assert.deepEqual(verifyAccessToken(token), {
    sub: '507f1f77bcf86cd799439011',
    typ: 'access',
  });
});

test('invalid access tokens are rejected', () => {
  assert.throws(() => verifyAccessToken('not.a.valid-token'));
});

test('refresh tokens are high entropy and stored through one-way hashes', () => {
  const token = createRefreshToken();
  assert.ok(token.length >= 60);
  assert.notEqual(hashRefreshToken(token), token);
  assert.equal(hashRefreshToken(token), hashRefreshToken(token));
});
