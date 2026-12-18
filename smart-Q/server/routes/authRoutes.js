import express from 'express';
import {
  registerUser,
  loginUser,
  getUserProfile,
  requestOtp,
  verifyOtp
} from '../controllers/authController.js';
import { protect } from '../middleware/authMiddleware.js';
import validateRequest from '../middleware/validateRequest.js';
import { body } from 'express-validator';
import rateLimit from 'express-rate-limit';
import { isValidE164PhoneNumber } from '../utils/phone.js';

const router = express.Router();
const otpRateLimit = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many verification requests; try again later' }
});

router.post('/register', [
  body('name').trim().isLength({ min: 2 }).withMessage('Name must be at least 2 characters'),
  body('email').isEmail().withMessage('Enter a valid email address'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('phone').optional({ checkFalsy: true }).custom(isValidE164PhoneNumber).withMessage('Enter a valid international phone number'),
  validateRequest
], registerUser);
router.post('/login', [
  body('email').isEmail().withMessage('Enter a valid email address'),
  body('password').isString().notEmpty().withMessage('Please provide a password'),
  validateRequest
], loginUser);
router.post('/otp/request', otpRateLimit, requestOtp);
router.post('/otp/verify', otpRateLimit, verifyOtp);
router.get('/me', protect, getUserProfile);

export default router;
