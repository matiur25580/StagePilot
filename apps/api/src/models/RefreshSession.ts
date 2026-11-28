import mongoose, { Schema } from 'mongoose';

const refreshSessionSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  familyId: { type: String, required: true, index: true },
  tokenHash: { type: String, required: true, unique: true, select: false },
  replacedByHash: { type: String, default: null, select: false },
  expiresAt: { type: Date, required: true, index: true },
  revokedAt: { type: Date, default: null, index: true },
  userAgent: { type: String, maxlength: 500 },
  ipAddress: { type: String, maxlength: 80 },
}, { timestamps: true, versionKey: false });
refreshSessionSchema.index({ userId: 1, familyId: 1, revokedAt: 1 });
export const RefreshSession = (mongoose.models.RefreshSession as mongoose.Model<any> | undefined) ?? mongoose.model<any>('RefreshSession', refreshSessionSchema);
