import mongoose, { Schema } from 'mongoose';

const membershipSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, immutable: true },
  role: { type: String, enum: ['owner', 'admin', 'event_manager', 'venue_manager', 'operations_manager', 'crew_lead', 'crew', 'vendor', 'viewer'], required: true, default: 'owner' },
  status: { type: String, enum: ['active', 'invited', 'suspended'], required: true, default: 'active', index: true },
}, { timestamps: true, versionKey: false });
membershipSchema.index({ userId: 1, organizationId: 1 }, { unique: true });
membershipSchema.index({ organizationId: 1, role: 1, status: 1 });
export const Membership = (mongoose.models.Membership as mongoose.Model<any> | undefined) ?? mongoose.model<any>('Membership', membershipSchema);
