import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { registerSchema, loginSchema } from './auth.schemas.js';

describe('StagePilot auth input contracts', () => {
  it('accepts a valid organization registration and normalizes whitespace', () => {
    const parsed = registerSchema.parse({ fullName: ' Alex Morgan ', email: 'alex@example.com', password: 'a-strong-password-123', organizationName: ' Northstar Events ' });
    assert.equal(parsed.fullName, 'Alex Morgan');
    assert.equal(parsed.organizationName, 'Northstar Events');
  });
  it('rejects weak passwords and extra client-controlled fields', () => {
    assert.equal(registerSchema.safeParse({ fullName: 'Alex Morgan', email: 'alex@example.com', password: 'short', organizationName: 'Northstar Events' }).success, false);
    assert.equal(registerSchema.safeParse({ fullName: 'Alex Morgan', email: 'alex@example.com', password: 'a-strong-password-123', organizationName: 'Northstar Events', role: 'owner' }).success, false);
  });
  it('rejects invalid login identities', () => {
    assert.equal(loginSchema.safeParse({ email: 'bad-email', password: 'password' }).success, false);
  });
});
