import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { app } from '../src/app.js';
import { AuditEvent } from '../src/models/audit-event.model.js';
import { Event } from '../src/models/event.model.js';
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
  const account = await register({ email, displayName: 'Event Test User', password: 'a-strong-test-password' });
  const organization = await Organization.create({ name: 'Event Test Organization', slug: email.split('@')[0].replace(/[^a-z0-9-]/g, '-') + '-org', createdBy: account.user.id });
  await Membership.create({ organizationId: organization._id, userId: account.user.id, role, status: 'active' });
  return { account, organization };
}
async function request(path: string, token: string, options: { method?: string; body?: unknown } = {}) {
  const response = await fetch(`${apiOrigin}/api/v1${path}`, {
    method: options.method ?? 'GET',
    headers: { authorization: `Bearer ${token}`, ...(options.body ? { 'content-type': 'application/json' } : {}) },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });
  return { response, body: (await response.json()) as { success: boolean; data?: Record<string, unknown>; error?: { code: string } } };
}
async function createVenueAndFacility(organizationId: string, userId: string) {
  const venue = await Venue.create({ organizationId, name: 'Event Hall', code: 'EVENT-HALL', timezone: 'Asia/Kolkata', createdBy: userId, updatedBy: userId });
  const facility = await Facility.create({ organizationId, venueId: venue._id, name: 'Main Hall', code: 'MAIN-HALL', type: 'hall', capacity: 500, createdBy: userId, updatedBy: userId });
  return { venue, facility };
}
const eventInput = (venueId: string, facilityId: string, code: string, startAt = '2027-01-10T10:00:00.000Z') => ({
  venueId, facilityId, name: 'Northstar Product Summit', code, type: 'conference',
  startAt, endAt: '2027-01-10T18:00:00.000Z', expectedAttendance: 250,
});

before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await Promise.all([AuditEvent.init(), Event.init(), Facility.init(), Membership.init(), Organization.init(), RefreshSession.init(), User.init(), Venue.init()]);
  server = app.listen(0);
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  apiOrigin = `http://127.0.0.1:${address.port}`;
});
after(async () => {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  await mongoose.disconnect();
  await mongo.stop();
});
beforeEach(async () => {
  await Promise.all([AuditEvent.deleteMany({}), Event.deleteMany({}), Facility.deleteMany({}), Membership.deleteMany({}), Organization.deleteMany({}), RefreshSession.deleteMany({}), User.deleteMany({}), Venue.deleteMany({})]);
});

test('event lifecycle is validated and every transition is audited', async () => {
  const { account, organization } = await createTenant('event-owner@example.test');
  const { venue, facility } = await createVenueAndFacility(String(organization._id), account.user.id);
  const created = await request(`/organizations/${organization.id}/events`, account.accessToken, { method: 'POST', body: eventInput(String(venue._id), String(facility._id), 'NORTHSTAR-2027') });
  assert.equal(created.response.status, 201);
  const eventId = String((created.body.data?.event as { _id: string })._id);
  for (const status of ['planned', 'confirmed', 'in_progress', 'completed']) {
    const changed = await request(`/organizations/${organization.id}/events/${eventId}/status`, account.accessToken, { method: 'PATCH', body: { status, reason: 'Approved by event operations' } });
    assert.equal(changed.response.status, 200);
  }
  const invalid = await request(`/organizations/${organization.id}/events/${eventId}/status`, account.accessToken, { method: 'PATCH', body: { status: 'planned' } });
  assert.equal(invalid.response.status, 409);
  const audit = await AuditEvent.countDocuments({ organizationId: organization._id, targetType: 'event' });
  assert.equal(audit, 5);
});

test('overlapping planned events cannot reserve the same facility and capacity is enforced', async () => {
  const { account, organization } = await createTenant('event-schedule@example.test');
  const { venue, facility } = await createVenueAndFacility(String(organization._id), account.user.id);
  const first = await request(`/organizations/${organization.id}/events`, account.accessToken, { method: 'POST', body: eventInput(String(venue._id), String(facility._id), 'SUMMIT-ONE') });
  const firstId = String((first.body.data?.event as { _id: string })._id);
  const planned = await request(`/organizations/${organization.id}/events/${firstId}/status`, account.accessToken, { method: 'PATCH', body: { status: 'planned' } });
  assert.equal(planned.response.status, 200);
  const second = await request(`/organizations/${organization.id}/events`, account.accessToken, { method: 'POST', body: eventInput(String(venue._id), String(facility._id), 'SUMMIT-TWO') });
  const secondId = String((second.body.data?.event as { _id: string })._id);
  const conflict = await request(`/organizations/${organization.id}/events/${secondId}/status`, account.accessToken, { method: 'PATCH', body: { status: 'planned' } });
  assert.equal(conflict.response.status, 409);
  const tooMany = await request(`/organizations/${organization.id}/events`, account.accessToken, { method: 'POST', body: { ...eventInput(String(venue._id), String(facility._id), 'OVER-CAPACITY'), expectedAttendance: 501 } });
  assert.equal(tooMany.response.status, 400);
});

test('tenant boundaries and read-only membership roles are enforced', async () => {
  const owner = await createTenant('event-owner-tenant@example.test');
  const viewer = await createTenant('event-viewer-tenant@example.test', 'viewer');
  const { venue, facility } = await createVenueAndFacility(String(owner.organization._id), owner.account.user.id);
  const ownerEvent = await request(`/organizations/${owner.organization.id}/events`, owner.account.accessToken, { method: 'POST', body: eventInput(String(venue._id), String(facility._id), 'TENANT-EVENT') });
  assert.equal(ownerEvent.response.status, 201);
  const crossTenant = await request(`/organizations/${owner.organization.id}/events`, viewer.account.accessToken);
  assert.equal(crossTenant.response.status, 404);
  const { venue: viewerVenue, facility: viewerFacility } = await createVenueAndFacility(String(viewer.organization._id), viewer.account.user.id);
  const denied = await request(`/organizations/${viewer.organization.id}/events`, viewer.account.accessToken, { method: 'POST', body: eventInput(String(viewerVenue._id), String(viewerFacility._id), 'VIEWER-EVENT') });
  assert.equal(denied.response.status, 403);
});

test('partial event schedule updates preserve a valid event window', async () => {
  const { account, organization } = await createTenant('event-partial-window@example.test');
  const { venue, facility } = await createVenueAndFacility(String(organization._id), account.user.id);
  const created = await request(`/organizations/${organization.id}/events`, account.accessToken, {
    method: 'POST',
    body: eventInput(String(venue._id), String(facility._id), 'PARTIAL-WINDOW'),
  });
  assert.equal(created.response.status, 201);
  const eventId = String((created.body.data?.event as { _id: string })._id);

  const invalidStart = await request(`/organizations/${organization.id}/events/${eventId}`, account.accessToken, {
    method: 'PATCH',
    body: { startAt: '2027-01-10T19:00:00.000Z' },
  });
  assert.equal(invalidStart.response.status, 400);
  assert.equal(invalidStart.body.error?.code, 'INVALID_EVENT_WINDOW');

  const validStart = await request(`/organizations/${organization.id}/events/${eventId}`, account.accessToken, {
    method: 'PATCH',
    body: { startAt: '2027-01-10T09:00:00.000Z' },
  });
  assert.equal(validStart.response.status, 200);
  const event = validStart.body.data?.event as { startAt: string; endAt: string };
  assert.equal(new Date(event.startAt).toISOString(), '2027-01-10T09:00:00.000Z');
  assert.equal(new Date(event.endAt).toISOString(), '2027-01-10T18:00:00.000Z');
});
