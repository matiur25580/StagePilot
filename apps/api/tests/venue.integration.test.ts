import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { app } from '../src/app.js';
import { AuditEvent } from '../src/models/audit-event.model.js';
import { Facility } from '../src/models/facility.model.js';
import { Membership } from '../src/models/membership.model.js';
import { Organization } from '../src/models/organization.model.js';
import { RefreshSession } from '../src/models/refresh-session.model.js';
import { User } from '../src/models/user.model.js';
import { Venue } from '../src/models/venue.model.js';
import { register } from '../src/services/auth.service.js';

let mongo: MongoMemoryServer;
let server: ReturnType<typeof app.listen>;
let apiOrigin: string;

async function createTenant(email: string, role: 'owner' | 'viewer' = 'owner') {
  const account = await register({
    email,
    displayName: 'Registry Test User',
    password: 'a-strong-test-password',
  });
  const organization = await Organization.create({
    name: 'Registry Test Organization',
    slug: email.split('@')[0].replace(/[^a-z0-9-]/g, '-') + '-org',
    createdBy: account.user.id,
  });
  await Membership.create({
    organizationId: organization._id,
    userId: account.user.id,
    role,
    status: 'active',
  });
  return { account, organization };
}

async function request(path: string, token: string, options: { method?: string; body?: unknown } = {}) {
  const response = await fetch(`${apiOrigin}/api/v1${path}`, {
    method: options.method ?? 'GET',
    headers: {
      authorization: `Bearer ${token}`,
      ...(options.body ? { 'content-type': 'application/json' } : {}),
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });
  return { response, body: (await response.json()) as { success: boolean; data?: Record<string, unknown>; error?: { code: string } } };
}

before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await Promise.all([
    AuditEvent.init(),
    Facility.init(),
    Membership.init(),
    Organization.init(),
    RefreshSession.init(),
    User.init(),
    Venue.init(),
  ]);
  server = app.listen(0);
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  apiOrigin = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  await Promise.all([
    AuditEvent.deleteMany({}),
    Facility.deleteMany({}),
    Membership.deleteMany({}),
    Organization.deleteMany({}),
    RefreshSession.deleteMany({}),
    User.deleteMany({}),
    Venue.deleteMany({}),
  ]);
});

test('venue and facility CRUD enforces hierarchy and records append-only audit events', async () => {
  const { account, organization } = await createTenant('venue-owner@example.test');
  const root = `/organizations/${organization.id}/venues`;

  const createdVenue = await request(root, account.accessToken, {
    method: 'POST',
    body: {
      name: 'Northstar Convention Center',
      code: 'NORTHSTAR',
      timezone: 'Asia/Kolkata',
      address: { city: 'Kolkata', countryCode: 'IN' },
    },
  });
  assert.equal(createdVenue.response.status, 201);
  const venueId = String(createdVenue.body.data?.venue && (createdVenue.body.data.venue as { _id: string })._id);
  assert.ok(venueId);

  const listed = await request(`${root}?search=northstar&page=1&limit=10`, account.accessToken);
  assert.equal(listed.response.status, 200);
  assert.equal((listed.body.data?.venues as unknown[]).length, 1);
  assert.equal((listed.body.data?.pagination as { total: number }).total, 1);

  const updatedVenue = await request(`${root}/${venueId}`, account.accessToken, {
    method: 'PATCH',
    body: { description: 'Primary event venue' },
  });
  assert.equal(updatedVenue.response.status, 200);

  const facilitiesPath = `${root}/${venueId}/facilities`;
  const building = await request(facilitiesPath, account.accessToken, {
    method: 'POST',
    body: { name: 'Main Building', code: 'MAIN-BLDG', type: 'building', capacity: 100 },
  });
  assert.equal(building.response.status, 201);
  const buildingId = String((building.body.data?.facility as { _id: string })._id);

  const hall = await request(facilitiesPath, account.accessToken, {
    method: 'POST',
    body: { name: 'Grand Hall', code: 'GRAND-HALL', type: 'hall', parentFacilityId: buildingId, capacity: 80 },
  });
  assert.equal(hall.response.status, 201);
  const hallId = String((hall.body.data?.facility as { _id: string })._id);

  const overCapacity = await request(facilitiesPath, account.accessToken, {
    method: 'POST',
    body: { name: 'Oversized Hall', code: 'OVER-HALL', type: 'hall', parentFacilityId: buildingId, capacity: 101 },
  });
  assert.equal(overCapacity.response.status, 400);
  assert.equal(overCapacity.body.error?.code, 'CAPACITY_EXCEEDS_PARENT');

  const reducedParent = await request(`${facilitiesPath}/${buildingId}`, account.accessToken, {
    method: 'PATCH',
    body: { capacity: 70 },
  });
  assert.equal(reducedParent.response.status, 409);
  assert.equal(reducedParent.body.error?.code, 'CAPACITY_BELOW_CHILDREN');

  const cannotDeactivateParent = await request(`${facilitiesPath}/${buildingId}`, account.accessToken, { method: 'DELETE' });
  assert.equal(cannotDeactivateParent.response.status, 409);

  const updatedHall = await request(`${facilitiesPath}/${hallId}`, account.accessToken, {
    method: 'PATCH',
    body: { name: 'Grand Hall A' },
  });
  assert.equal(updatedHall.response.status, 200);

  const deactivatedHall = await request(`${facilitiesPath}/${hallId}`, account.accessToken, { method: 'DELETE' });
  assert.equal(deactivatedHall.response.status, 200);
  const deactivatedBuilding = await request(`${facilitiesPath}/${buildingId}`, account.accessToken, { method: 'DELETE' });
  assert.equal(deactivatedBuilding.response.status, 200);
  const deactivatedVenue = await request(`${root}/${venueId}`, account.accessToken, { method: 'DELETE' });
  assert.equal(deactivatedVenue.response.status, 200);

  const actions = await AuditEvent.find({ organizationId: organization._id }).distinct('action');
  assert.ok(actions.includes('venue.created'));
  assert.ok(actions.includes('venue.updated'));
  assert.ok(actions.includes('facility.created'));
  assert.ok(actions.includes('facility.updated'));
  assert.ok(actions.includes('facility.deactivated'));
  assert.ok(actions.includes('venue.deactivated'));
});

test('venue registry is tenant-isolated and read-only roles cannot mutate it', async () => {
  const owner = await createTenant('tenant-owner@example.test');
  const venueResponse = await request(`/organizations/${owner.organization.id}/venues`, owner.account.accessToken, {
    method: 'POST',
    body: { name: 'Private Venue', code: 'PRIVATE' },
  });
  assert.equal(venueResponse.response.status, 201);

  const viewerAccount = await register({
    email: 'tenant-viewer@example.test',
    displayName: 'Read Only Viewer',
    password: 'a-strong-test-password',
  });
  await Membership.create({
    organizationId: owner.organization._id,
    userId: viewerAccount.user.id,
    role: 'viewer',
    status: 'active',
  });
  const viewerList = await request(`/organizations/${owner.organization.id}/venues`, viewerAccount.accessToken);
  assert.equal(viewerList.response.status, 200);
  const viewerWrite = await request(`/organizations/${owner.organization.id}/venues`, viewerAccount.accessToken, {
    method: 'POST',
    body: { name: 'Forbidden Venue', code: 'FORBIDDEN' },
  });
  assert.equal(viewerWrite.response.status, 403);

  const outsider = await createTenant('tenant-outsider@example.test');
  const crossTenant = await request(`/organizations/${owner.organization.id}/venues`, outsider.account.accessToken);
  assert.equal(crossTenant.response.status, 404);
});

test('duplicate venue codes and invalid facility capacities return safe validation errors', async () => {
  const { account, organization } = await createTenant('validation-owner@example.test');
  const root = `/organizations/${organization.id}/venues`;
  const first = await request(root, account.accessToken, {
    method: 'POST',
    body: { name: 'Venue One', code: 'DUPLICATE' },
  });
  assert.equal(first.response.status, 201);
  const duplicate = await request(root, account.accessToken, {
    method: 'POST',
    body: { name: 'Venue Two', code: 'DUPLICATE' },
  });
  assert.equal(duplicate.response.status, 409);
  assert.equal(duplicate.body.error?.code, 'VENUE_CODE_TAKEN');

  const venueId = String((first.body.data?.venue as { _id: string })._id);
  const invalidCapacity = await request(`${root}/${venueId}/facilities`, account.accessToken, {
    method: 'POST',
    body: { name: 'Invalid Room', code: 'BAD-ROOM', type: 'room', capacity: 0 },
  });
  assert.equal(invalidCapacity.response.status, 400);
  assert.equal(invalidCapacity.body.error?.code, 'VALIDATION_ERROR');
});


test('facility parents are valid ObjectIds scoped to the same venue and tenant', async () => {
  const owner = await createTenant('facility-parent-owner@example.test');
  const root = `/organizations/${owner.organization.id}/venues`;
  const firstVenueResponse = await request(root, owner.account.accessToken, {
    method: 'POST',
    body: { name: 'Primary Venue', code: 'PRIMARY' },
  });
  const secondVenueResponse = await request(root, owner.account.accessToken, {
    method: 'POST',
    body: { name: 'Secondary Venue', code: 'SECONDARY' },
  });
  assert.equal(firstVenueResponse.response.status, 201);
  assert.equal(secondVenueResponse.response.status, 201);
  const firstVenueId = String((firstVenueResponse.body.data?.venue as { _id: string })._id);
  const secondVenueId = String((secondVenueResponse.body.data?.venue as { _id: string })._id);

  const buildingResponse = await request(`${root}/${firstVenueId}/facilities`, owner.account.accessToken, {
    method: 'POST',
    body: { name: 'Primary Building', code: 'PRIMARY-BLDG', type: 'building', capacity: 120 },
  });
  assert.equal(buildingResponse.response.status, 201);
  const buildingId = String((buildingResponse.body.data?.facility as { _id: string })._id);
  assert.match(buildingId, /^[a-f0-9]{24}$/i);

  const validChild = await request(`${root}/${firstVenueId}/facilities`, owner.account.accessToken, {
    method: 'POST',
    body: { name: 'Primary Hall', code: 'PRIMARY-HALL', type: 'hall', parentFacilityId: buildingId, capacity: 90 },
  });
  assert.equal(validChild.response.status, 201);

  const foreignVenueParent = await request(`${root}/${secondVenueId}/facilities`, owner.account.accessToken, {
    method: 'POST',
    body: { name: 'Misplaced Hall', code: 'MISPLACED-HALL', type: 'hall', parentFacilityId: buildingId },
  });
  assert.equal(foreignVenueParent.response.status, 400);
  assert.equal(foreignVenueParent.body.error?.code, 'INVALID_PARENT_FACILITY');

  const outsider = await createTenant('facility-parent-outsider@example.test');
  const childId = String((validChild.body.data?.facility as { _id: string })._id);
  const crossTenantRead = await request(`${root}/${firstVenueId}/facilities/${childId}`, outsider.account.accessToken);
  assert.equal(crossTenantRead.response.status, 404);
});
