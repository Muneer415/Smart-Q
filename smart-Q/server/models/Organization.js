import mongoose from 'mongoose';

const BranchSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  address: { type: String, required: true, trim: true },
  phone: String,
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

const DepartmentSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  description: String,
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

const OrganizationSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, unique: true },
  category: { type: String, required: true, trim: true },
  description: String,
  phone: { type: String, required: true, trim: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  status: { type: String, enum: ['pending', 'approved', 'rejected', 'suspended'], default: 'pending', index: true },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  branches: [BranchSchema],
  departments: [DepartmentSchema]
}, { timestamps: true });

OrganizationSchema.index({ name: 'text', category: 'text', description: 'text' });

export default mongoose.model('Organization', OrganizationSchema);
