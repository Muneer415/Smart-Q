import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import OTPVerification from '../models/OTPVerification.js';
import generateToken from '../utils/generateToken.js';
import { isValidE164PhoneNumber } from '../utils/phone.js';
import { sendOtp } from '../services/notificationProviders.js';

const publicUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  role: user.role,
  organization: user.organization,
  branch: user.branch,
  token: generateToken(user._id)
});

const hashCode = (code) => crypto.createHash('sha256').update(code).digest('hex');
const sendError = (res, status, message) => {
  res.status(status);
  throw new Error(message);
};

export const registerUser = async (req, res, next) => {
  const { name, password } = req.body;
  const email = String(req.body.email || '').trim().toLowerCase();
  const phone = String(req.body.phone || '').trim();
  const role = req.body.role === 'organization_admin' ? 'organization_admin' : 'customer';
  const registrationToken = String(req.body.registrationToken || '');

  try {
    if (phone && !isValidE164PhoneNumber(phone)) {
      res.status(400); throw new Error('Enter a valid phone number with its country calling code');
    }
    if (process.env.OTP_REQUIRED === 'true' && (!phone || !registrationToken)) {
      sendError(res, 400, 'Complete phone OTP verification before registering');
    }
    if (registrationToken) {
      let verified;
      try {
        verified = jwt.verify(registrationToken, process.env.JWT_SECRET);
      } catch {
        sendError(res, 400, 'Phone verification expired; request a new code');
      }
      if (verified.purpose !== 'phone-registration' || verified.phone !== phone || verified.email !== email || verified.role !== role) {
        sendError(res, 400, 'Phone verification does not match this registration');
      }
    }
    const userExists = await User.findOne({ email });

    if (userExists) {
      res.status(400);
      throw new Error('User already exists');
    }

    if (phone) {
      const phoneExists = await User.findOne({ phone });
      if (phoneExists) {
        res.status(400);
        throw new Error('Phone number already registered');
      }
    }

    const user = await User.create({
      name,
      email,
      password,
      ...(phone ? { phone } : {}),
      role
    });

    if (user) {
      res.status(201).json({
        success: true,
        message: 'User registered successfully',
        data: {
          _id: user._id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
          organization: user.organization,
          branch: user.branch,
          token: generateToken(user._id)
        }
      });
    } else {
      res.status(400);
      throw new Error('Invalid user data');
    }
  } catch (error) {
    next(error);
  }
};

export const requestOtp = async (req, res, next) => {
  try {
    const purpose = req.body.purpose || 'login';
    const channel = req.body.channel || (req.body.phone ? 'phone' : 'email');
    const destination = channel === 'phone'
      ? String(req.body.phone || '').trim()
      : String(req.body.email || '').trim().toLowerCase();
    if (!['login', 'register'].includes(purpose) || !['phone', 'email'].includes(channel)) {
      sendError(res, 400, 'Choose a supported OTP purpose and delivery channel');
    }
    if (!destination || (channel === 'phone' && !isValidE164PhoneNumber(destination)) ||
      (channel === 'email' && !/^\S+@\S+\.\S+$/.test(destination))) {
      sendError(res, 400, 'Enter a valid phone number or email address');
    }
    if (purpose === 'register' && channel !== 'phone') {
      sendError(res, 400, 'Phone verification is required to register with OTP');
    }

    let registration;
    if (purpose === 'register') {
      const email = String(req.body.email || '').trim().toLowerCase();
      const name = String(req.body.name || '').trim();
      const role = req.body.role === 'organization_admin' ? 'organization_admin' : 'customer';
      if (name.length < 2 || !/^\S+@\S+\.\S+$/.test(email)) {
        sendError(res, 400, 'Provide a name and valid email address to register');
      }
      if (await User.exists({ $or: [{ email }, { phone: destination }] })) {
        sendError(res, 409, 'An account already uses this email or phone number');
      }
      registration = { name, email, role };
    } else {
      const user = await User.findOne(channel === 'phone' ? { phone: destination } : { email: destination });
      if (!user || !user.isActive) {
        sendError(res, 404, 'No active account is registered with this contact');
      }
    }

    const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    await OTPVerification.deleteMany({ destination, channel, purpose });
    await OTPVerification.create({
      destination,
      channel,
      purpose,
      codeHash: hashCode(code),
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      ...(registration ? { registration } : {})
    });
    const delivery = await sendOtp({ channel, destination, code, purpose });
    res.json({
      success: true,
      message: `Verification code sent to ${destination}`,
      ...(delivery.demoOtp ? { demoOtp: delivery.demoOtp } : {})
    });
  } catch (error) {
    next(error);
  }
};

export const verifyOtp = async (req, res, next) => {
  try {
    const purpose = req.body.purpose || 'login';
    const channel = req.body.channel || (req.body.phone ? 'phone' : 'email');
    const destination = channel === 'phone'
      ? String(req.body.phone || '').trim()
      : String(req.body.email || '').trim().toLowerCase();
    const code = String(req.body.code || '').trim();
    if (!['login', 'register'].includes(purpose) || !['phone', 'email'].includes(channel) || !/^\d{6}$/.test(code)) {
      sendError(res, 400, 'Enter a valid verification code and delivery channel');
    }
    const verification = await OTPVerification.findOne({ destination, channel, purpose });
    if (!verification || verification.expiresAt <= new Date()) {
      sendError(res, 400, 'Verification code is invalid or expired');
    }
    if (verification.attempts >= 5) {
      await verification.deleteOne();
      sendError(res, 429, 'Too many verification attempts; request a new code');
    }
    const expected = Buffer.from(verification.codeHash, 'hex');
    const supplied = Buffer.from(hashCode(code), 'hex');
    if (!crypto.timingSafeEqual(expected, supplied)) {
      verification.attempts += 1;
      await verification.save();
      sendError(res, 400, 'Verification code is incorrect');
    }
    await verification.deleteOne();
    if (purpose === 'register') {
      const registrationToken = jwt.sign({
        purpose: 'phone-registration',
        phone: destination,
        ...verification.registration
      }, process.env.JWT_SECRET, { expiresIn: '10m' });
      res.json({
        success: true,
        message: 'Phone verified. Finish registration with your password.',
        data: { registrationToken }
      });
      return;
    }
    const user = await User.findOne(channel === 'phone' ? { phone: destination } : { email: destination });
    if (!user || !user.isActive) sendError(res, 404, 'No active account is registered with this contact');
    res.json({ success: true, message: 'OTP login successful', data: publicUser(user) });
  } catch (error) {
    next(error);
  }
};

export const loginUser = async (req, res, next) => {
  const { password } = req.body;
  const email = String(req.body.email || '').trim().toLowerCase();

  try {
    if (!email || !password) {
      res.status(400);
      throw new Error('Please provide email and password');
    }

    const user = await User.findOne({ email });

    if (user && user.isActive && (await user.comparePassword(password))) {
      res.json({
        success: true,
        message: 'Login successful',
        data: publicUser(user)
      });
    } else {
      res.status(401);
      throw new Error('Invalid email or password');
    }
  } catch (error) {
    next(error);
  }
};

// @desc    Get user profile
// @route   GET /api/auth/me
// @access  Private
export const getUserProfile = async (req, res, next) => {
  try {
    res.json({
      success: true,
      message: 'Profile retrieved successfully',
      data: req.user
    });
  } catch (error) {
    next(error);
  }
};
