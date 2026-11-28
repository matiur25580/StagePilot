import { model, Schema } from 'mongoose';

export const FACILITY_TYPES = ['building', 'hall', 'room', 'zone', 'stage'] as const;
export type FacilityType = (typeof FACILITY_TYPES)[number];

const facilitySchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    venueId: { type: Schema.Types.ObjectId, ref: 'Venue', required: true },
    parentFacilityId: { type: Schema.Types.ObjectId, ref: 'Facility', default: null },
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    code: { type: String, required: true, trim: true, uppercase: true, minlength: 2, maxlength: 32 },
    type: { type: String, enum: FACILITY_TYPES, required: true },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    floorLabel: { type: String, trim: true, maxlength: 40, default: '' },
    capacity: { type: Number, min: 1, max: 1_000_000, default: null },
    areaSqM: { type: Number, min: 0.1, max: 10_000_000, default: null },
    status: { type: String, enum: ['active', 'inactive'], default: 'active', required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

facilitySchema.index({ organizationId: 1, venueId: 1, code: 1 }, { unique: true });
facilitySchema.index({ organizationId: 1, venueId: 1, status: 1, type: 1 });
facilitySchema.index({ organizationId: 1, parentFacilityId: 1, status: 1 });
facilitySchema.index({ organizationId: 1, createdAt: -1 });

export const Facility = model('Facility', facilitySchema);
