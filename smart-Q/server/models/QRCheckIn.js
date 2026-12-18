import mongoose from 'mongoose';

const QRCheckInSchema = new mongoose.Schema({
  staff: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
  branch: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true },
  queueToken: { type: mongoose.Schema.Types.ObjectId, ref: 'QueueToken', default: undefined },
  appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', default: undefined },
  scannedAt: { type: Date, default: Date.now }
}, { timestamps: true });

QRCheckInSchema.index({ queueToken: 1 }, { unique: true, sparse: true });
QRCheckInSchema.index({ appointment: 1 }, { unique: true, sparse: true });

export default mongoose.model('QRCheckIn', QRCheckInSchema);
