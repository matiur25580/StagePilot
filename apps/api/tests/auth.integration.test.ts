import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { app } from '../src/app.js';
import { Membership } from '../src/models/membership.model.js';
import { Organization } from '../src/models/organization.model.js';
import { RefreshSession } from '../src/models/refresh-session.model.js';
import { User } from '../src/models/user.model.js';
import { login, logout, refreshSession, register } from '../src/services/auth.service.js';
import { hashRefreshToken } from '../src/utils/tokens.js';

let mongo: MongoMemoryServer;
let server: ReturnType<typeof app.listen> | undefined;
let apiOrigin: string;

function hasErrorCode(expected: string) {
  return (error: unknown): boolean =>
    typeof error === 'object' && error !== null && 'code' in error && error.code === expected;
}

before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await Promise.all([User.init(), RefreshSession.init(), Organization.init(), Membership.init()]);
});

after(async () => {
  const activeServer = server;
  if (activeServer) {
    await new Promise<void>((resolve, reject) => {
      activeServer.close((error) => (error ? reject(error) : resolve()));
    });
  }
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), RefreshSession.deleteMany({}), Organization.deleteMany({}), Membership.deleteMany({})]);
});

test('refresh rotation persists only hashes and reuse revokes the complete token family', async () => {
  const account = await register({
    email: 'rotation@example.test',
    displayName: 'Rotation User',
    password: 'a-strong-test-password',
  });

  const originalSession = await RefreshSession.findOne({ userId: account.user.id }).select('+tokenHash');
  assert.ok(originalSession);
  assert.equal(originalSession.tokenHash, hashRefreshToken(account.refreshToken));
  assert.notEqual(originalSession.tokenHash, account.refreshToken);

  const rotated = await refreshSession(account.refreshToken);
  const oldRecord = await RefreshSession.findOne({ tokenHash: hashRefreshToken(account.refreshToken) });
  const newRecord = await RefreshSession.findOne({ tokenHash: hashRefreshToken(rotated.refreshToken) });

  assert.ok(oldRecord?.revokedAt);
  assert.ok(newRecord);
  assert.equal(newRecord.revokedAt, null);
  assert.equal(newRecord.familyId, originalSession.familyId);

  await assert.rejects(() => refreshSession(account.refreshToken), hasErrorCode('REFRESH_TOKEN_REUSE'));

  const family = await RefreshSession.find({ familyId: originalSession.familyId });
  assert.equal(family.length, 2);
  assert.ok(family.every((session) => session.revokedAt instanceof Date));
  await assert.rejects(() => refreshSession(rotated.refreshToken), hasErrorCode('REFRESH_TOKEN_REUSE'));
});

test('logout revokes every still-active refresh token in the session family', async () => {
  const account = await register({
    email: 'logout@example.test',
    displayName: 'Logout User',
    password: 'a-strong-test-password',
  });
  const rotated = await refreshSession(account.refreshToken);

  await logout(rotated.refreshToken);

  const records = await RefreshSession.find({ userId: account.user.id });
  assert.equal(records.length, 2);
  assert.ok(records.every((record) => record.revokedAt instanceof Date));
  await assert.rejects(() => refreshSession(rotated.refreshToken), hasErrorCode('REFRESH_TOKEN_REUSE'));
});

test('organization access is tenant-bound and suspended memberships are denied', async () => {
  const alice = await register({
    email: 'alice@example.test',
    displayName: 'Alice Example',
    password: 'a-strong-test-password',
  });
  const bob = await register({
    email: 'bob@example.test',
    displayName: 'Bob Example',
    password: 'a-strong-test-password',
  });

  const aliceOrganization = await Organization.create({
    name: 'Alice Events',
    slug: 'alice-events',
    createdBy: alice.user.id,
  });
  const bobOrganization = await Organization.create({
    name: 'Bob Events',
    slug: 'bob-events',
    createdBy: bob.user.id,
  });
  const aliceMembership = await Membership.create({
    organizationId: aliceOrganization._id,
    userId: alice.user.id,
    role: 'owner',
    status: 'active',
  });
  await Membership.create({
    organizationId: bobOrganization._id,
    userId: bob.user.id,
    role: 'owner',
    status: 'active',
  });

  server = app.listen(0);
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  apiOrigin = `http://127.0.0.1:${address.port}`;

  const ownOrganizationResponse = await fetch(`${apiOrigin}/api/v1/organizations/${aliceOrganization.id}`, {
    headers: { authorization: `Bearer ${alice.accessToken}` },
  });
  assert.equal(ownOrganizationResponse.status, 200);

  const crossTenantResponse = await fetch(`${apiOrigin}/api/v1/organizations/${bobOrganization.id}`, {
    headers: { authorization: `Bearer ${alice.accessToken}` },
  });
  assert.equal(crossTenantResponse.status, 404);

  aliceMembership.status = 'suspended';
  await aliceMembership.save();
  const suspendedMembershipResponse = await fetch(`${apiOrigin}/api/v1/organizations/${aliceOrganization.id}`, {
    headers: { authorization: `Bearer ${alice.accessToken}` },
  });
  assert.equal(suspendedMembershipResponse.status, 404);
});

test('login issues a new session for the normalized account email', async () => {
  await register({
    email: 'login@example.test',
    displayName: 'Login User',
    password: 'a-strong-test-password',
  });

  const result = await login({ email: '  LOGIN@example.test ', password: 'a-strong-test-password' });
  assert.equal(result.user.email, 'login@example.test');
  assert.ok(result.accessToken);
  assert.ok(result.refreshToken);
});
