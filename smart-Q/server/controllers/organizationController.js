import Organization from '../models/Organization.js';
import User from '../models/User.js';
import AuditLog from '../models/AuditLog.js';
import { assertOrganizationAccess } from '../utils/organizationAccess.js';
import Service from '../models/Service.js';
import QueueToken from '../models/QueueToken.js';
import pagination from '../utils/pagination.js';

export const browseOrganizations = async (req, res, next) => {
  try {
    const { search, category } = req.query;
    const filter = { status: 'approved' };
    if (category) filter.category = category;
    if (search) filter.$text = { $search: search };
    const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 50, 1), 100);
    const [organizations, total] = await Promise.all([
      Organization.find(filter).sort({ name: 1 }).skip((page - 1) * limit).limit(limit).lean(),
      Organization.countDocuments(filter)
    ]);
    const organizationIds = organizations.map((organization) => organization._id);
    const [services, waitingCounts] = await Promise.all([
      Service.find({ organization: { $in: organizationIds }, isActive: true }).select('organization averageDuration operatingHours operatingDays'),
      QueueToken.aggregate([
        { $match: { organization: { $in: organizationIds }, date: new Date().toISOString().slice(0, 10), status: 'waiting' } },
        { $group: { _id: '$organization', count: { $sum: 1 } } }
      ])
    ]);
    const waitByOrganization = new Map(waitingCounts.map((item) => [item._id.toString(), item.count]));
    const servicesByOrganization = new Map();
    for (const service of services) {
      const key = service.organization.toString();
      const current = servicesByOrganization.get(key) || [];
      current.push(service);
      servicesByOrganization.set(key, current);
    }
    const now = new Date();
    const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const data = organizations.map((organization) => {
      const activeServices = servicesByOrganization.get(organization._id.toString()) || [];
      const currentWaiting = waitByOrganization.get(organization._id.toString()) || 0;
      const averageDuration = activeServices.length
        ? activeServices.reduce((totalDuration, service) => totalDuration + (service.averageDuration || 15), 0) / activeServices.length
        : 0;
      const estimatedWaitMinutes = activeServices.length
        ? Math.round((currentWaiting / activeServices.length) * averageDuration)
        : 0;
      const isOpen = activeServices.some((service) =>
        (!service.operatingDays?.length || service.operatingDays.includes(now.getDay())) &&
        (!service.operatingHours?.open || (currentTime >= service.operatingHours.open && currentTime < service.operatingHours.close)));
      return {
        ...organization,
        isOpen,
        currentWaiting,
        estimatedWaitMinutes
      };
    });
    res.json({ success: true, data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
};

export const publicOrganizationDetails = async (req, res, next) => {
  try {
    const organization = await Organization.findOne({ _id: req.params.id, status: 'approved' })
      .select('name category description branches departments status');
    if (!organization) { res.status(404); throw new Error('Organization not found'); }
    res.json({ success: true, data: organization });
  } catch (error) { next(error); }
};

export const registerOrganization = async (req, res, next) => {
  try {
    if (req.user.organization) {
      res.status(409); throw new Error('Your account already belongs to an organization');
    }
    const organization = await Organization.create({
      name: req.body.name,
      category: req.body.category,
      description: req.body.description,
      phone: req.body.phone,
      email: req.body.email,
      owner: req.user._id,
      status: 'pending'
    });
    await User.findByIdAndUpdate(req.user._id, { role: 'organization_admin', organization: organization._id });
    await AuditLog.create({ actor: req.user._id, organization: organization._id, action: 'organization.registered', entityType: 'Organization', entityId: organization._id });
    res.status(201).json({ success: true, message: 'Organization submitted for approval', data: organization });
  } catch (error) { next(error); }
};

export const listOrganizations = async (req, res, next) => {
  try {
    const { page, limit, skip } = pagination(req.query);
    const [organizations, total] = await Promise.all([
      Organization.find().populate('owner', 'name email').sort({ createdAt: -1 }).skip(skip).limit(limit),
      Organization.countDocuments()
    ]);
    res.json({ success: true, data: organizations, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
};

export const updateOrganizationStatus = async (req, res, next) => {
  try {
    const { status, reason } = req.body;
    if (!['approved', 'rejected', 'suspended', 'pending'].includes(status)) {
      res.status(400); throw new Error('Invalid organization status');
    }
    const organization = await Organization.findByIdAndUpdate(req.params.id, { status }, { returnDocument: 'after' });
    if (!organization) { res.status(404); throw new Error('Organization not found'); }
    await AuditLog.create({
      actor: req.user._id,
      organization: organization._id,
      action: `organization.${status}`,
      entityType: 'Organization',
      entityId: organization._id,
      metadata: { reason: String(reason || '').trim().slice(0, 500) }
    });
    res.json({ success: true, message: `Organization ${status}`, data: organization });
  } catch (error) { next(error); }
};

export const addBranch = async (req, res, next) => {
  try {
    const organization = await Organization.findById(req.params.id);
    if (!organization) { res.status(404); throw new Error('Organization not found'); }
    assertOrganizationAccess(req.user, organization._id);
    organization.branches.push({
      name: req.body.name,
      address: req.body.address,
      phone: req.body.phone
    });
    await organization.save();
    await AuditLog.create({ actor: req.user._id, organization: organization._id, action: 'branch.created', entityType: 'Organization', entityId: organization._id, metadata: { branchId: organization.branches.at(-1)._id } });
    res.status(201).json({ success: true, data: organization.branches.at(-1) });
  } catch (error) { next(error); }
};

export const addDepartment = async (req, res, next) => {
  try {
    const organization = await Organization.findById(req.params.id);
    if (!organization) { res.status(404); throw new Error('Organization not found'); }
    assertOrganizationAccess(req.user, organization._id);
    organization.departments.push({
      name: req.body.name,
      description: req.body.description
    });
    await organization.save();
    await AuditLog.create({ actor: req.user._id, organization: organization._id, action: 'department.created', entityType: 'Organization', entityId: organization._id, metadata: { departmentId: organization.departments.at(-1)._id } });
    res.status(201).json({ success: true, data: organization.departments.at(-1) });
  } catch (error) { next(error); }
};

export const listStaff = async (req, res, next) => {
  try {
    const organization = await Organization.findById(req.params.id);
    if (!organization) { res.status(404); throw new Error('Organization not found'); }
    assertOrganizationAccess(req.user, organization._id);
    const filter = { organization: organization._id, role: 'staff' };
    const { page, limit, skip } = pagination(req.query);
    const [staff, total] = await Promise.all([
      User.find(filter).select('name email phone branch isActive createdAt').sort({ name: 1 }).skip(skip).limit(limit),
      User.countDocuments(filter)
    ]);
    res.json({ success: true, data: staff, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
};

export const createStaff = async (req, res, next) => {
  try {
    const organization = await Organization.findById(req.params.id);
    if (!organization) { res.status(404); throw new Error('Organization not found'); }
    if (organization.status !== 'approved') { res.status(403); throw new Error('Organization must be approved before adding staff'); }
    assertOrganizationAccess(req.user, organization._id, req.body.branch);
    if (!organization.branches.id(req.body.branch)) { res.status(400); throw new Error('Branch not found in organization'); }
    const email = String(req.body.email || '').trim().toLowerCase();
    const staff = await User.create({
      name: req.body.name,
      email,
      password: req.body.password,
      phone: req.body.phone,
      role: 'staff',
      organization: organization._id,
      branch: req.body.branch,
      isActive: true
    });
    await AuditLog.create({
      actor: req.user._id,
      organization: organization._id,
      action: 'staff.created',
      entityType: 'User',
      entityId: staff._id
    });
    res.status(201).json({
      success: true,
      data: { _id: staff._id, name: staff.name, email: staff.email, phone: staff.phone, branch: staff.branch, isActive: staff.isActive }
    });
  } catch (error) { next(error); }
};

export const updateStaffStatus = async (req, res, next) => {
  try {
    const organization = await Organization.findById(req.params.id);
    if (!organization) { res.status(404); throw new Error('Organization not found'); }
    assertOrganizationAccess(req.user, organization._id);
    const staff = await User.findOneAndUpdate(
      { _id: req.params.staffId, organization: organization._id, role: 'staff' },
      { $set: { isActive: req.body.isActive === true || req.body.isActive === 'true' } },
      { returnDocument: 'after' }
    ).select('name email phone branch isActive createdAt');
    if (!staff) { res.status(404); throw new Error('Staff member not found'); }
    await AuditLog.create({
      actor: req.user._id,
      organization: organization._id,
      action: staff.isActive ? 'staff.activated' : 'staff.deactivated',
      entityType: 'User',
      entityId: staff._id
    });
    res.json({ success: true, data: staff });
  } catch (error) { next(error); }
};

export const getOrganization = async (req, res, next) => {
  try {
    const organization = await Organization.findById(req.params.id);
    if (!organization) { res.status(404); throw new Error('Organization not found'); }
    if (req.user.role !== 'super_admin' && req.user.organization?.toString() !== organization._id.toString()) {
      res.status(404); throw new Error('Organization not found');
    }
    res.json({ success: true, data: organization });
  } catch (error) { next(error); }
};
