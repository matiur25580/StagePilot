import { model, Schema } from 'mongoose';

const venueAddressSchema = new Schema(
  {
    line1: { type: String, trim: true, maxlength: 160, default: '' },
    line2: { type: String, trim: true, maxlength: 160, default: '' },
    city: { type: String, trim: true, maxlength: 100, default: '' },
    region: { type: String, trim: true, maxlength: 100, default: '' },
    postalCode: { type: String, trim: true, maxlength: 24, default: '' },
    countryCode: { type: String, trim: true, uppercase: true, minlength: 2, maxlength: 2, default: undefined },
  },
  { _id: false },
);

const venueSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    code: { type: String, required: true, trim: true, uppercase: true, minlength: 2, maxlength: 32 },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    timezone: { type: String, trim: true, maxlength: 80, default: 'UTC' },
    address: { type: venueAddressSchema, default: () => ({}) },
    status: { type: String, enum: ['active', 'inactive'], default: 'active', required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

venueSchema.index({ organizationId: 1, code: 1 }, { unique: true });
venueSchema.index({ organizationId: 1, status: 1, name: 1 });
venueSchema.index({ organizationId: 1, createdAt: -1 });

export const Venue = model('Venue', venueSchema);
