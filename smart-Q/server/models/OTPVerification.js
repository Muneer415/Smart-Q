import mongoose from 'mongoose';

const OTPVerificationSchema = new mongoose.Schema({
  destination: { type: String, required: true, index: true },
  channel: { type: String, enum: ['phone', 'email'], required: true },
  purpose: { type: String, enum: ['login', 'register'], required: true },
  codeHash: { type: String, required: true },
  attempts: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
  registration: {
    name: String,
    email: String,
    role: String
  }
}, { timestamps: true });

OTPVerificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
OTPVerificationSchema.index({ destination: 1, channel: 1, purpose: 1 }, { unique: true });

export default mongoose.model('OTPVerification', OTPVerificationSchema);
