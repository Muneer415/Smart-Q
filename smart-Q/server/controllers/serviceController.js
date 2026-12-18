import Service from '../models/Service.js';
import Organization from '../models/Organization.js';
import { assertOrganizationAccess } from '../utils/organizationAccess.js';
import QRCode from 'qrcode';
import AuditLog from '../models/AuditLog.js';

export const listServices = async (req, res, next) => {
  try {
    const approvedOrganizations = await Organization.find({ status: 'approved' }).select('_id');
    const filter = { isActive: true };
    filter.organization = { $in: approvedOrganizations.map((organization) => organization._id) };
    if (req.query.organization) {
      filter.organization.$in = filter.organization.$in.filter((id) => id.toString() === req.query.organization);
    }
    if (req.query.branch) filter.branch = req.query.branch;
    const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 100, 1), 100);
    const [services, total] = await Promise.all([
      Service.find(filter).populate('organization', 'name status').sort({ name: 1 }).skip((page - 1) * limit).limit(limit),
      Service.countDocuments(filter)
    ]);
    res.json({ success: true, data: services, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
};

export const createService = async (req, res, next) => {
  try {
    const organizationId = req.user.role === 'super_admin' ? req.body.organization : req.user.organization;
    if (!organizationId) { res.status(400); throw new Error('Organization is required'); }
    const organization = await Organization.findById(organizationId);
    if (!organization) { res.status(404); throw new Error('Organization not found'); }
    if (organization.status !== 'approved') { res.status(403); throw new Error('Organization must be approved before adding services'); }
    assertOrganizationAccess(req.user, organization._id, req.body.branch);
    if (!organization.branches.id(req.body.branch)) { res.status(400); throw new Error('Branch not found in organization'); }
    if (!organization.departments.id(req.body.department)) { res.status(400); throw new Error('Department not found in organization'); }
    const service = await Service.create({ ...req.body, organization: organizationId });
    await AuditLog.create({
      actor: req.user._id,
      organization: organization._id,
      action: 'service.created',
      entityType: 'Service',
      entityId: service._id,
      metadata: { name: service.name, bookingMode: service.bookingMode }
    });
    res.status(201).json({ success: true, data: service });
  } catch (error) { next(error); }
};

export const getVenueQr = async (req, res, next) => {
  try {
    const service = await Service.findById(req.params.serviceId);
    if (!service) { res.status(404); throw new Error('Service not found'); }
    assertOrganizationAccess(req.user, service.organization, service.branch);
    const publicUrl = new URL(`/organizations/${service.organization}?service=${service._id}`, process.env.CLIENT_URL || 'http://localhost:5173').toString();
    const qrCode = await QRCode.toDataURL(publicUrl, { width: 640, margin: 2 });
    res.json({ success: true, data: { qrCode, url: publicUrl } });
  } catch (error) { next(error); }
};
