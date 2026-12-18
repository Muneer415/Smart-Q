import mongoose from 'mongoose';

const SlotCapacitySchema = new mongoose.Schema({
  service: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true },
  date: { type: String, required: true },
  startTime: { type: String, required: true },
  capacity: { type: Number, required: true, min: 1 },
  booked: { type: Number, required: true, min: 0, default: 0 }
}, { timestamps: true });

SlotCapacitySchema.index({ service: 1, date: 1, startTime: 1 }, { unique: true });

export default mongoose.model('SlotCapacity', SlotCapacitySchema);
