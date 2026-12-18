import express from 'express';
import { protect, authorize } from '../middleware/authMiddleware.js';
import {
  superAdminReports,
  publicLandingSummary,
  organizationReports,
  organizationAnalytics,
  organizationAnalyticsCsv,
  superAdminAnalytics,
  superAdminAnalyticsCsv,
  listAuditLogs
} from '../controllers/reportController.js';

const router = express.Router();

router.get('/public/summary', publicLandingSummary);
router.get('/super-admin', protect, authorize('super_admin'), superAdminReports);
router.get('/super-admin/analytics', protect, authorize('super_admin'), superAdminAnalytics);
router.get('/super-admin/analytics.csv', protect, authorize('super_admin'), superAdminAnalyticsCsv);
router.get('/audit', protect, authorize('super_admin'), listAuditLogs);
router.get('/organization', protect, authorize('organization_admin', 'staff'), organizationReports);
router.get('/organization/analytics', protect, authorize('organization_admin', 'staff'), organizationAnalytics);
router.get('/organization/analytics.csv', protect, authorize('organization_admin', 'staff'), organizationAnalyticsCsv);

export default router;
