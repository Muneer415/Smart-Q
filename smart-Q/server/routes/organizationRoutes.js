import express from 'express';
import { protect, authorize } from '../middleware/authMiddleware.js';
import { browseOrganizations, publicOrganizationDetails, registerOrganization, listOrganizations, updateOrganizationStatus, addBranch, addDepartment, listStaff, createStaff, updateStaffStatus, getOrganization } from '../controllers/organizationController.js';
import validateRequest from '../middleware/validateRequest.js';
import { body, param } from 'express-validator';

const router = express.Router();

router.get('/', browseOrganizations);
router.get('/:id/public', publicOrganizationDetails);
router.post('/register', protect, authorize('customer', 'organization_admin'), registerOrganization);
router.get('/admin/all', protect, authorize('super_admin'), listOrganizations);
router.patch('/:id/status', protect, authorize('super_admin'), updateOrganizationStatus);
router.post('/:id/branches', protect, authorize('organization_admin', 'super_admin'), addBranch);
router.post('/:id/departments', protect, authorize('organization_admin', 'super_admin'), addDepartment);
router.get('/:id/staff', protect, authorize('organization_admin', 'super_admin'), listStaff);
router.post('/:id/staff', protect, authorize('organization_admin', 'super_admin'), createStaff);
router.patch('/:id/staff/:staffId', protect, authorize('organization_admin', 'super_admin'), [
  param('id').isMongoId().withMessage('Invalid organization id'),
  param('staffId').isMongoId().withMessage('Invalid staff id'),
  body('isActive').isBoolean().withMessage('isActive must be true or false'),
  validateRequest
], updateStaffStatus);
router.get('/:id', protect, authorize('organization_admin', 'staff', 'super_admin'), getOrganization);

export default router;
