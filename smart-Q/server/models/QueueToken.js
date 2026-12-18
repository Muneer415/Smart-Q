import mongoose from 'mongoose';

const QueueTokenSchema = new mongoose.Schema({
  organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
  branch: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
  service: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true, index: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  handledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  tokenNumber: { type: Number, required: true },
  date: { type: String, required: true, index: true },
  status: { type: String, enum: ['waiting', 'called', 'serving', 'completed', 'skipped', 'cancelled', 'no_show'], default: 'waiting', index: true },
  isActive: { type: Boolean, default: true },
  turnNearNotified: { type: Boolean, default: false },
  demoSeedKey: { type: String, default: null, index: true },
  position: { type: Number, default: 1 },
  calledAt: Date,
  startedAt: Date,
  completedAt: Date,
  qrCode: String
}, { timestamps: true });

QueueTokenSchema.index({ service: 1, date: 1, tokenNumber: 1 }, { unique: true });
QueueTokenSchema.index({ customer: 1, service: 1, date: 1, status: 1 });
QueueTokenSchema.index(
  { customer: 1, service: 1, date: 1 },
  { unique: true, partialFilterExpression: { isActive: true } }
);

export default mongoose.model('QueueToken', QueueTokenSchema);
