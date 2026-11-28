import assert from 'node:assert/strict';
import test from 'node:test';
import { app } from '../src/app.js';

test('GET / returns API identity and version', async () => {
  const server = app.listen(0);
  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const response = await fetch(`http://127.0.0.1:${address.port}/`);
    assert.equal(response.status, 200);
    const body = (await response.json()) as { success: boolean; data: { version: string } };
    assert.equal(body.success, true);
    assert.equal(body.data.version, 'v1');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('unknown routes return a consistent 404 response', async () => {
  const server = app.listen(0);
  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const response = await fetch(`http://127.0.0.1:${address.port}/missing`);
    assert.equal(response.status, 404);
    const body = (await response.json()) as { success: boolean; error: { code: string } };
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'ROUTE_NOT_FOUND');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
