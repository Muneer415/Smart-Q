import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { listMyNotifications, markNotificationRead } from '../controllers/notificationController.js';

const router = express.Router();

router.get('/mine', protect, listMyNotifications);
router.patch('/:id/read', protect, markNotificationRead);

export default router;
