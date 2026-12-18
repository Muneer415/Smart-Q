import mongoose from 'mongoose';

const DailyQueueSequenceSchema = new mongoose.Schema({
  service: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true },
  date: { type: String, required: true },
  value: { type: Number, required: true, default: 0 }
}, { timestamps: true });

DailyQueueSequenceSchema.index({ service: 1, date: 1 }, { unique: true });

export default mongoose.model('DailyQueueSequence', DailyQueueSequenceSchema);
