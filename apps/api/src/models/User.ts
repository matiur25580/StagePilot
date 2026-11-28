import mongoose, { Schema } from 'mongoose';

const userSchema = new Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  fullName: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  passwordHash: { type: String, required: true, select: false },
  status: { type: String, enum: ['active', 'suspended'], default: 'active', index: true },
  lastLoginAt: { type: Date, default: null },
}, { timestamps: true, versionKey: false });
export const User = (mongoose.models.User as mongoose.Model<any> | undefined) ?? mongoose.model<any>('User', userSchema);
