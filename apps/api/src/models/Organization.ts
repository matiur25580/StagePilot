import mongoose, { Schema } from 'mongoose';

const organizationSchema = new Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 160 },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 64 },
  status: { type: String, enum: ['active', 'suspended'], default: 'active', index: true },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
}, { timestamps: true, versionKey: false });
export const Organization = (mongoose.models.Organization as mongoose.Model<any> | undefined) ?? mongoose.model<any>('Organization', organizationSchema);
