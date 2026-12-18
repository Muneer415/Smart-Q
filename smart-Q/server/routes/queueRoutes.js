import express from 'express';
import { protect, authorize } from '../middleware/authMiddleware.js';
import { joinQueue, getQueue, myTokens, updateQueueToken, simulateCrowd } from '../controllers/queueController.js';
import validateRequest from '../middleware/validateRequest.js';
import { body, param } from 'express-validator';

const router = express.Router();

router.post('/:serviceId/join', protect, authorize('customer'), joinQueue);
router.get('/customer/tokens', protect, myTokens);
router.patch('/tokens/:id', protect, authorize('staff', 'organization_admin', 'super_admin'), [
  param('id').isMongoId().withMessage('Invalid token id'),
  body('action').isIn(['call', 'recall', 'start', 'complete', 'skip', 'no_show', 'cancel']).withMessage('Invalid queue action'),
  validateRequest
], updateQueueToken);
router.post('/:serviceId/simulate', protect, authorize('organization_admin', 'super_admin'), [
  param('serviceId').isMongoId().withMessage('Invalid service id'),
  body('count').optional().isInt({ min: 1, max: 20 }).withMessage('Crowd size must be between 1 and 20'),
  validateRequest
], simulateCrowd);
router.get('/:serviceId', protect, getQueue);

export default router;
