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
  server = app.listen(0);
  const activeServer = server;
  await new Promise<void>((resolve, reject) => {
    activeServer.once('error', reject);
    activeServer.once('listening', resolve);
  });
  const address = activeServer.address();
  assert.ok(address && typeof address !== 'string');
  apiOrigin = `http://127.0.0.1:${address.port}`;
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


test('HTTP refresh endpoint rotates the HttpOnly cookie and never exposes refresh tokens in JSON', async () => {
  const registrationResponse = await fetch(apiOrigin + '/api/v1/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email: 'cookie-flow@example.test',
      displayName: 'Cookie Flow',
      password: 'a-strong-test-password',
    }),
  });

  assert.equal(registrationResponse.status, 201);
  const registrationBody = (await registrationResponse.json()) as {
    data: { accessToken: string; user: { email: string } };
  };
  assert.ok(registrationBody.data.accessToken);
  assert.equal(registrationBody.data.user.email, 'cookie-flow@example.test');
  assert.equal('refreshToken' in registrationBody.data, false);

  const initialSetCookie = registrationResponse.headers.get('set-cookie');
  assert.ok(initialSetCookie);
  assert.match(initialSetCookie, /HttpOnly/i);
  assert.match(initialSetCookie, /SameSite=Strict/i);
  assert.match(initialSetCookie, /Path=\/api\/v1\/auth/i);
  const initialCookie = initialSetCookie.split(';', 1)[0];
  assert.ok(initialCookie.startsWith('stagepilot_rt='));

  const refreshResponse = await fetch(apiOrigin + '/api/v1/auth/refresh', {
    method: 'POST',
    headers: { cookie: initialCookie },
  });
  assert.equal(refreshResponse.status, 200);
  const refreshBody = (await refreshResponse.json()) as { data: { accessToken: string } };
  assert.ok(refreshBody.data.accessToken);
  assert.equal('refreshToken' in refreshBody.data, false);

  const rotatedSetCookie = refreshResponse.headers.get('set-cookie');
  assert.ok(rotatedSetCookie);
  const rotatedCookie = rotatedSetCookie.split(';', 1)[0];
  assert.ok(rotatedCookie.startsWith('stagepilot_rt='));
  assert.notEqual(rotatedCookie, initialCookie);

  const replayResponse = await fetch(apiOrigin + '/api/v1/auth/refresh', {
    method: 'POST',
    headers: { cookie: initialCookie },
  });
  assert.equal(replayResponse.status, 401);
  const replayBody = (await replayResponse.json()) as { error: { code: string } };
  assert.equal(replayBody.error.code, 'REFRESH_TOKEN_REUSE');

  const rotatedReplayResponse = await fetch(apiOrigin + '/api/v1/auth/refresh', {
    method: 'POST',
    headers: { cookie: rotatedCookie },
  });
  assert.equal(rotatedReplayResponse.status, 401);
  const rotatedReplayBody = (await rotatedReplayResponse.json()) as { error: { code: string } };
  assert.equal(rotatedReplayBody.error.code, 'REFRESH_TOKEN_REUSE');
});

test('organization member endpoints enforce tenant scope and role permissions', async () => {
  const owner = await register({
    email: 'rbac-owner@example.test',
    displayName: 'RBAC Owner',
    password: 'a-strong-test-password',
  });
  const viewer = await register({
    email: 'rbac-viewer@example.test',
    displayName: 'RBAC Viewer',
    password: 'a-strong-test-password',
  });
  const outsider = await register({
    email: 'rbac-outsider@example.test',
    displayName: 'RBAC Outsider',
    password: 'a-strong-test-password',
  });

  const organization = await Organization.create({
    name: 'RBAC Events',
    slug: 'rbac-events',
    createdBy: owner.user.id,
  });
  const ownerMembership = await Membership.create({
    organizationId: organization._id,
    userId: owner.user.id,
    role: 'owner',
    status: 'active',
  });
  const viewerMembership = await Membership.create({
    organizationId: organization._id,
    userId: viewer.user.id,
    role: 'viewer',
    status: 'active',
  });
  const outsiderOrganization = await Organization.create({
    name: 'Outsider Events',
    slug: 'outsider-events',
    createdBy: outsider.user.id,
  });
  await Membership.create({
    organizationId: outsiderOrganization._id,
    userId: outsider.user.id,
    role: 'owner',
    status: 'active',
  });

  const membersPath = '/api/v1/organizations/' + organization.id + '/members';
  const ownerMembersResponse = await fetch(apiOrigin + membersPath, {
    headers: { authorization: 'Bearer ' + owner.accessToken },
  });
  assert.equal(ownerMembersResponse.status, 200);
  const ownerMembersBody = (await ownerMembersResponse.json()) as {
    data: { members: Array<{ id: string; role: string }> };
  };
  assert.equal(ownerMembersBody.data.members.length, 2);

  const viewerMembersResponse = await fetch(apiOrigin + membersPath, {
    headers: { authorization: 'Bearer ' + viewer.accessToken },
  });
  assert.equal(viewerMembersResponse.status, 403);

  const viewerRoleChangeResponse = await fetch(
    apiOrigin + membersPath + '/' + ownerMembership.id + '/role',
    {
      method: 'PATCH',
      headers: {
        authorization: 'Bearer ' + viewer.accessToken,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ role: 'admin' }),
    },
  );
  assert.equal(viewerRoleChangeResponse.status, 403);

  const outsiderMembersResponse = await fetch(
    apiOrigin + '/api/v1/organizations/' + outsiderOrganization.id + '/members',
    { headers: { authorization: 'Bearer ' + owner.accessToken } },
  );
  assert.equal(outsiderMembersResponse.status, 404);

  const ownerRoleChangeResponse = await fetch(
    apiOrigin + membersPath + '/' + viewerMembership.id + '/role',
    {
      method: 'PATCH',
      headers: {
        authorization: 'Bearer ' + owner.accessToken,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ role: 'operations_manager' }),
    },
  );
  assert.equal(ownerRoleChangeResponse.status, 200);
  const updatedMembership = await Membership.findById(viewerMembership.id);
  assert.equal(updatedMembership?.role, 'operations_manager');
});
