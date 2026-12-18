import mongoose from 'mongoose';

const SlotSchema = new mongoose.Schema({
  startTime: { type: String, required: true },
  endTime: { type: String, required: true },
  capacity: { type: Number, required: true, min: 1, default: 1 }
}, { _id: true });

const ServiceSchema = new mongoose.Schema({
  organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
  branch: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true },
  department: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization.departments', required: true },
  name: { type: String, required: true, trim: true },
  description: String,
  bookingMode: { type: String, enum: ['live', 'appointment'], required: true },
  averageDuration: { type: Number, default: 15, min: 1 },
  capacity: { type: Number, default: 1, min: 1 },
  operatingDays: [{ type: Number, min: 0, max: 6 }],
  operatingHours: { open: String, close: String },
  slots: [SlotSchema],
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

ServiceSchema.index({ organization: 1, branch: 1, department: 1, name: 1 });

export default mongoose.model('Service', ServiceSchema);
