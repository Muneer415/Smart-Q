import express from 'express';
import { protect, authorize } from '../middleware/authMiddleware.js';
import { scanCode } from '../controllers/checkInController.js';

const router = express.Router();

router.post('/scan', protect, authorize('staff', 'organization_admin', 'super_admin'), scanCode);

export default router;
