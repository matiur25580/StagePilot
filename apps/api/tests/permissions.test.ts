import assert from 'node:assert/strict';
import test from 'node:test';
import { hasPermission } from '../src/auth/permissions.js';

test('owner and admin can manage organization members', () => {
  assert.equal(hasPermission('owner', 'members:manage'), true);
  assert.equal(hasPermission('admin', 'members:manage'), true);
});

test('operations managers can read members but cannot administer membership', () => {
  assert.equal(hasPermission('operations_manager', 'members:read'), true);
  assert.equal(hasPermission('operations_manager', 'members:manage'), false);
  assert.equal(hasPermission('operations_manager', 'operations:write'), true);
});

test('members and viewers receive read-only operational permissions', () => {
  for (const role of ['member', 'viewer'] as const) {
    assert.equal(hasPermission(role, 'organization:read'), true);
    assert.equal(hasPermission(role, 'operations:read'), true);
    assert.equal(hasPermission(role, 'operations:write'), false);
    assert.equal(hasPermission(role, 'members:manage'), false);
  }
});
