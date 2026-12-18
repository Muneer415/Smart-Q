import mongoose from 'mongoose';

const AppointmentSchema = new mongoose.Schema({
  organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
  branch: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true },
  service: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true, index: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  date: { type: String, required: true, index: true },
  startTime: { type: String, required: true },
  endTime: { type: String, required: true },
  status: { type: String, enum: ['booked', 'checked_in', 'completed', 'cancelled', 'no_show'], default: 'booked', index: true },
  isActive: { type: Boolean, default: true },
  qrCode: String,
  reminderSent: { type: Boolean, default: false },
  demoSeedKey: { type: String, default: null, index: true }
}, { timestamps: true });

AppointmentSchema.index({ service: 1, date: 1, startTime: 1 });
AppointmentSchema.index(
  { customer: 1, service: 1, date: 1, startTime: 1 },
  { unique: true, partialFilterExpression: { isActive: true } }
);

export default mongoose.model('Appointment', AppointmentSchema);
