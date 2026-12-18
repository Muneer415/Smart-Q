import express from 'express';
import { protect, authorize } from '../middleware/authMiddleware.js';
import { listServices, createService, getVenueQr } from '../controllers/serviceController.js';

const router = express.Router();

router.get('/', listServices);
router.get('/:serviceId/venue-qr', protect, authorize('organization_admin', 'super_admin'), getVenueQr);
router.post('/', protect, authorize('organization_admin', 'super_admin'), createService);

export default router;
