import express from 'express';
import { protect, authorize } from '../middleware/authMiddleware.js';
import { getAvailability, bookAppointment, myAppointments, organizationAppointments, updateAppointment } from '../controllers/appointmentController.js';
import validateRequest from '../middleware/validateRequest.js';
import { body, param } from 'express-validator';

const router = express.Router();

router.get('/availability', getAvailability);
router.post('/book', protect, authorize('customer'), [
  body('serviceId').isMongoId().withMessage('Select a valid service'),
  body('date').matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('Use a valid appointment date'),
  body('startTime').matches(/^\d{2}:\d{2}$/).withMessage('Select a valid start time'),
  body('endTime').matches(/^\d{2}:\d{2}$/).withMessage('Select a valid end time'),
  validateRequest
], bookAppointment);
router.get('/mine', protect, myAppointments);
router.get('/organization', protect, authorize('staff', 'organization_admin', 'super_admin'), organizationAppointments);
router.patch('/:id', protect, [
  param('id').isMongoId().withMessage('Invalid appointment id'),
  body('action').isIn(['cancel', 'check_in', 'complete', 'no_show', 'reschedule']).withMessage('Invalid appointment action'),
  validateRequest
], updateAppointment);

export default router;
