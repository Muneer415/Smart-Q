import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { isValidE164PhoneNumber } from '../utils/phone.js';

const UserSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      trim: true,
      lowercase: true,
      match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email address']
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters']
    },
    phone: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
      validate: {
        validator: (value) => !value || isValidE164PhoneNumber(value),
        message: 'Enter a valid international phone number'
      }
    },
    role: {
      type: String,
      enum: ['customer', 'staff', 'organization_admin', 'super_admin'],
      default: 'customer',
      index: true
    },
    organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', default: null },
    branch: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', default: null },
    isActive: { type: Boolean, default: true }
  },
  {
    timestamps: true
  }
);

// Hash password before saving
UserSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Compare password method
UserSchema.methods.comparePassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

export default mongoose.model('User', UserSchema);
