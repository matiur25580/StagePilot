import { model, Schema } from 'mongoose';

export const EVENT_TYPES = ['conference', 'concert', 'exhibition', 'festival', 'sport', 'corporate', 'community', 'other'] as const;
export const EVENT_STATUSES = ['draft', 'planned', 'confirmed', 'in_progress', 'completed', 'cancelled'] as const;

const statusHistorySchema = new Schema({
  from: { type: String, enum: [...EVENT_STATUSES, null], default: null },
  to: { type: String, enum: EVENT_STATUSES, required: true },
  actorUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  reason: { type: String, trim: true, maxlength: 500, default: '' },
  at: { type: Date, required: true, default: Date.now },
}, { _id: false });

const eventSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, immutable: true },
  venueId: { type: Schema.Types.ObjectId, ref: 'Venue', required: true },
  facilityId: { type: Schema.Types.ObjectId, ref: 'Facility', default: null },
  name: { type: String, required: true, trim: true, minlength: 3, maxlength: 160 },
  code: { type: String, required: true, trim: true, uppercase: true, minlength: 2, maxlength: 32 },
  type: { type: String, enum: EVENT_TYPES, required: true },
  description: { type: String, trim: true, maxlength: 2000, default: '' },
  startAt: { type: Date, required: true },
  endAt: { type: Date, required: true },
  timezone: { type: String, required: true, trim: true, maxlength: 80 },
  expectedAttendance: { type: Number, min: 0, max: 1_000_000, default: 0 },
  status: { type: String, enum: EVENT_STATUSES, default: 'draft', required: true },
  statusHistory: { type: [statusHistorySchema], default: [] },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

eventSchema.index({ organizationId: 1, code: 1 }, { unique: true });
eventSchema.index({ organizationId: 1, status: 1, startAt: 1 });
eventSchema.index({ organizationId: 1, venueId: 1, startAt: 1, endAt: 1, status: 1 });
eventSchema.index({ organizationId: 1, facilityId: 1, startAt: 1, endAt: 1, status: 1 });
export const Event = model('Event', eventSchema);
