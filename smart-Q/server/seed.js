import dotenv from 'dotenv';
import mongoose from 'mongoose';
import QRCode from 'qrcode';
import connectDB from './config/db.js';
import User from './models/User.js';
import Organization from './models/Organization.js';
import Service from './models/Service.js';
import QueueToken from './models/QueueToken.js';
import Appointment from './models/Appointment.js';
import AuditLog from './models/AuditLog.js';

dotenv.config();

const demoPassword = 'Password123';
const organizationSpecs = [
  {
    name: 'City Care Clinic',
    category: 'Clinic',
    description: 'Primary care, diagnostics, and specialist consultations.',
    phone: '+15550101010',
    email: 'hello@citycare.local',
    admin: { name: 'City Care Admin', email: 'admin@citycare.local', role: 'organization_admin' },
    branchName: 'Central Branch',
    departmentName: 'General Medicine'
  },
  {
    name: 'Meridian Community Bank',
    category: 'Bank',
    description: 'Friendly branch banking, account support, and customer services.',
    phone: '+15550102010',
    email: 'hello@meridian.local',
    admin: { name: 'Meridian Bank Admin', email: 'admin@meridian.local', role: 'organization_admin' },
    branchName: 'Downtown Branch',
    departmentName: 'Customer Banking'
  },
  {
    name: 'Bloom & Style Salon',
    category: 'Salon',
    description: 'Book a beauty consultation or join the live styling queue.',
    phone: '+15550103010',
    email: 'hello@bloom.local',
    admin: { name: 'Bloom Salon Admin', email: 'admin@bloom.local', role: 'organization_admin' },
    branchName: 'Market Street Studio',
    departmentName: 'Styling'
  }
];

const serviceSpecs = [
  { suffix: 'Live Queue', bookingMode: 'live', description: 'Walk in remotely and follow the live queue.', averageDuration: 15, capacity: 1 },
  {
    suffix: 'Appointments',
    bookingMode: 'appointment',
    description: 'Reserve a time in advance with live slot availability.',
    averageDuration: 30,
    capacity: 3,
    operatingDays: [1, 2, 3, 4, 5, 6],
    operatingHours: { open: '09:00', close: '17:00' },
    slots: [
      { startTime: '09:00', endTime: '09:30', capacity: 3 },
      { startTime: '09:30', endTime: '10:00', capacity: 3 },
      { startTime: '10:00', endTime: '10:30', capacity: 3 },
      { startTime: '11:00', endTime: '11:30', capacity: 3 },
      { startTime: '13:00', endTime: '13:30', capacity: 3 },
      { startTime: '14:00', endTime: '14:30', capacity: 3 }
    ]
  }
];

const ensureUser = async (account) => {
  let user = await User.findOne({ email: account.email });
  if (!user) {
    const newAccount = { ...account, password: demoPassword, isActive: true };
    if (newAccount.phone && await User.exists({ phone: newAccount.phone, email: { $ne: newAccount.email } })) {
      delete newAccount.phone;
    }
    user = await User.create(newAccount);
  } else if (user.role !== account.role || !user.isActive) {
    user.role = account.role;
    user.isActive = true;
    await user.save();
  }
  return user;
};

const ensureOrganization = async (spec, owner) => {
  let organization = await Organization.findOne({ name: spec.name });
  if (!organization) {
    organization = await Organization.create({
      name: spec.name,
      category: spec.category,
      description: spec.description,
      phone: spec.phone,
      email: spec.email,
      status: 'approved',
      owner: owner._id,
      branches: [],
      departments: []
    });
  }
  let changed = false;
  organization.category = spec.category;
  organization.description = spec.description;
  organization.status = 'approved';
  organization.owner = owner._id;
  if (!organization.branches.some((branch) => branch.name === spec.branchName)) {
    organization.branches.push({ name: spec.branchName, address: `${spec.branchName}, ${spec.name}`, phone: spec.phone });
    changed = true;
  }
  if (!organization.departments.some((department) => department.name === spec.departmentName)) {
    organization.departments.push({ name: spec.departmentName, description: `${spec.name} service desk` });
    changed = true;
  }
  if (changed || organization.isModified()) await organization.save();
  return {
    organization,
    branch: organization.branches.find((item) => item.name === spec.branchName),
    department: organization.departments.find((item) => item.name === spec.departmentName)
  };
};

const ensureService = async (organization, branch, department, spec) => {
  const name = `${organization.name} ${spec.suffix}`;
  let service = await Service.findOne({ organization: organization._id, name });
  if (!service) {
    service = await Service.create({
      organization: organization._id,
      branch: branch._id,
      department: department._id,
      name,
      ...spec,
      isActive: true
    });
  } else {
    service.branch = branch._id;
    service.department = department._id;
    service.isActive = true;
    if (spec.bookingMode === 'appointment' && !service.slots.length) {
      service.slots = spec.slots;
      service.operatingDays = spec.operatingDays;
      service.operatingHours = spec.operatingHours;
    }
    await service.save();
  }
  return service;
};

const dateKey = (offsetDays) => {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() - offsetDays);
  return date.toISOString().slice(0, 10);
};

const ensureTodayQueue = async (organizations, customers) => {
  let tokensAdded = 0;
  const date = dateKey(0);
  for (const [organizationIndex, item] of organizations.entries()) {
    const activeTokens = await QueueToken.find({
      service: item.liveService._id,
      date,
      isActive: true
    }).select('customer tokenNumber status').lean();
    const activeCustomers = new Set(activeTokens.map((token) => token.customer.toString()));
    let waitingCount = activeTokens.filter((token) => token.status === 'waiting').length;
    let queueCount = activeTokens.length;
    let lastToken = await QueueToken.findOne({ service: item.liveService._id, date }).sort({ tokenNumber: -1 }).select('tokenNumber').lean();
    let nextNumber = (lastToken?.tokenNumber || 0) + 1;

    while (waitingCount < 3) {
      const customer = customers.find((account, index) =>
        !activeCustomers.has(account._id.toString()) &&
        index >= organizationIndex * 3
      ) || customers.find((account) => !activeCustomers.has(account._id.toString()));
      if (!customer) break;

      const createdAt = new Date(Date.now() - Math.max(3 - waitingCount, 0) * 5 * 60 * 1000);
      const token = await QueueToken.create({
        organization: item.liveService.organization,
        branch: item.liveService.branch,
        service: item.liveService._id,
        customer: customer._id,
        tokenNumber: nextNumber,
        date,
        status: 'waiting',
        demoSeedKey: `live-queue-${item.liveService._id}-${date}-${nextNumber}`,
        isActive: true,
        position: queueCount + 1
      });
      token.qrCode = await QRCode.toDataURL(`SMARTQ|QUEUE|${token._id}`);
      await token.save();
      await QueueToken.collection.updateOne(
        { _id: token._id },
        { $set: { createdAt, updatedAt: createdAt } }
      );
      await AuditLog.create({
        actor: customer._id,
        organization: item.organization._id,
        action: 'queue.joined',
        entityType: 'QueueToken',
        entityId: token._id,
        metadata: { seedKey: `demo-live-queue-${token._id}` },
        createdAt,
        updatedAt: createdAt
      });
      activeCustomers.add(customer._id.toString());
      waitingCount += 1;
      queueCount += 1;
      nextNumber += 1;
      tokensAdded += 1;
    }
  }
  return tokensAdded;
};

const ensureHistory = async (organizations, customers) => {
  let tokensAdded = 0;
  let appointmentsAdded = 0;
  for (let orgIndex = 0; orgIndex < organizations.length; orgIndex += 1) {
    const { liveService, appointmentService, staff } = organizations[orgIndex];
    for (let offset = 1; offset <= 30; offset += 1) {
      const date = dateKey(offset);
      const base = new Date(`${date}T09:00:00.000Z`);
      for (let tokenNumber = 1; tokenNumber <= 5; tokenNumber += 1) {
        const customer = customers[(offset * 5 + tokenNumber + orgIndex) % customers.length];
        const createdAt = new Date(base.getTime() + ((tokenNumber % 5) * 55 + (tokenNumber % 2) * 15) * 60000);
        const calledAt = new Date(createdAt.getTime() + (5 + tokenNumber % 8) * 60000);
        const startedAt = new Date(calledAt.getTime() + 2 * 60000);
        const completedAt = new Date(startedAt.getTime() + (7 + (tokenNumber * 3) % 18) * 60000);
        const statusCode = (offset + tokenNumber + orgIndex) % 10;
        const status = statusCode === 0 ? 'no_show' : statusCode === 1 ? 'skipped' : 'completed';
        const demoSeedKey = `queue-${liveService._id}-${date}-${tokenNumber}`;
        const existing = await QueueToken.findOne({ service: liveService._id, date, tokenNumber }).lean();
        if (existing) {
          if (String(existing.customer) === String(customer._id) &&
            String(existing.handledBy) === String(staff._id) &&
            existing.isActive === false) {
            await QueueToken.collection.updateOne(
              { _id: existing._id },
              { $set: { createdAt, updatedAt: status === 'completed' ? completedAt : calledAt, demoSeedKey } }
            );
          }
          continue;
        }
        const token = await QueueToken.create({
          organization: liveService.organization,
          branch: liveService.branch,
          service: liveService._id,
          customer: customer._id,
          handledBy: staff._id,
          tokenNumber,
          date,
          status,
          demoSeedKey,
          isActive: false,
          position: tokenNumber,
          calledAt,
          ...(status === 'completed' ? { startedAt, completedAt } : {})
        });
        token.qrCode = await QRCode.toDataURL(`SMARTQ|QUEUE|${token._id}`);
        await token.save();
        await QueueToken.collection.updateOne(
          { _id: token._id },
          { $set: { createdAt, updatedAt: status === 'completed' ? completedAt : calledAt } }
        );
        tokensAdded += 1;
      }

      const slots = appointmentService.slots || [];
      for (let slotIndex = 0; slotIndex < Math.min(slots.length, 2); slotIndex += 1) {
        const slot = slots[(offset + slotIndex + orgIndex) % slots.length];
        const customer = customers[(offset * 3 + slotIndex + orgIndex * 7) % customers.length];
        const demoSeedKey = `appointment-${appointmentService._id}-${date}-${slot.startTime}`;
        const existing = await Appointment.findOne({
          service: appointmentService._id,
          customer: customer._id,
          date,
          startTime: slot.startTime
        }).lean();
        if (existing) {
          if (existing.isActive === false && existing.reminderSent === true) {
            await Appointment.collection.updateOne(
              { _id: existing._id },
              { $set: { createdAt: new Date(`${date}T08:00:00.000Z`), updatedAt: new Date(`${date}T08:00:00.000Z`), demoSeedKey } }
            );
          }
          continue;
        }
        const appointmentStatus = (offset + slotIndex + orgIndex) % 9 === 0 ? 'no_show' : 'completed';
        const createdAt = new Date(`${date}T08:00:00.000Z`);
        const appointment = await Appointment.create({
          organization: appointmentService.organization,
          branch: appointmentService.branch,
          service: appointmentService._id,
          customer: customer._id,
          date,
          startTime: slot.startTime,
          endTime: slot.endTime,
          status: appointmentStatus,
          isActive: false,
          reminderSent: true,
          demoSeedKey
        });
        appointment.qrCode = await QRCode.toDataURL(`SMARTQ|APPOINTMENT|${appointment._id}`);
        await appointment.save();
        await Appointment.collection.updateOne(
          { _id: appointment._id },
          { $set: { createdAt, updatedAt: createdAt } }
        );
        appointmentsAdded += 1;
      }
    }
  }
  return { tokensAdded, appointmentsAdded };
};

const ensureDemoAuditLogs = async (superAdmin, organizations) => {
  const ensureEvent = async ({ actor, organization, action, entityType, entityId, seedKey, createdAt }) => {
    if (await AuditLog.exists({ 'metadata.seedKey': seedKey })) return;
    await AuditLog.create({
      actor,
      organization,
      action,
      entityType,
      entityId,
      metadata: { seedKey },
      createdAt,
      updatedAt: createdAt
    });
  };

  for (const [index, item] of organizations.entries()) {
    const approvalDate = new Date(Date.now() - (10 - index) * 24 * 60 * 60 * 1000);
    await ensureEvent({
      actor: superAdmin._id,
      organization: item.organization._id,
      action: 'organization.approved',
      entityType: 'Organization',
      entityId: item.organization._id,
      seedKey: `demo-approval-${item.organization._id}`,
      createdAt: approvalDate
    });

    for (const [staffIndex, member] of item.staffMembers.entries()) {
      await ensureEvent({
        actor: item.owner._id,
        organization: item.organization._id,
        action: 'staff.created',
        entityType: 'User',
        entityId: member._id,
        seedKey: `demo-staff-created-${member._id}`,
        createdAt: new Date(Date.now() - (6 - index + staffIndex) * 24 * 60 * 60 * 1000)
      });
    }

    const calledToken = await QueueToken.findOne({
      service: item.liveService._id,
      date: dateKey(1),
      tokenNumber: 1
    }).select('_id handledBy organization calledAt createdAt').lean();
    if (calledToken) {
      await ensureEvent({
        actor: calledToken.handledBy || item.staff._id,
        organization: calledToken.organization,
        action: 'queue.call',
        entityType: 'QueueToken',
        entityId: calledToken._id,
        seedKey: `demo-token-called-${calledToken._id}`,
        createdAt: calledToken.calledAt || calledToken.createdAt
      });
    }
  }
};

try {
  await connectDB();

  const superAdmin = await ensureUser({ name: 'Super Admin', email: 'admin@smartq.local', role: 'super_admin' });
  const organizations = [];
  for (const spec of organizationSpecs) {
    const owner = await ensureUser(spec.admin);
    const result = await ensureOrganization(spec, owner);
    await User.updateOne({ _id: owner._id }, { $set: { organization: result.organization._id } });
    const staffAccounts = spec.name === 'City Care Clinic'
      ? [
          { name: 'City Care Staff', email: 'staff@citycare.local', role: 'staff' },
          { name: 'City Care Staff 2', email: 'staff2@citycare.local', role: 'staff' }
        ]
      : spec.name === 'Meridian Community Bank'
        ? [{ name: 'Meridian Staff', email: 'staff@meridian.local', role: 'staff' }]
        : [{ name: 'Bloom Salon Staff', email: 'staff@bloom.local', role: 'staff' }];
    const staff = [];
    for (const account of staffAccounts) {
      const member = await ensureUser(account);
      member.organization = result.organization._id;
      member.branch = result.branch._id;
      await member.save();
      staff.push(member);
    }
    const liveService = await ensureService(result.organization, result.branch, result.department, serviceSpecs[0]);
    const appointmentService = await ensureService(result.organization, result.branch, result.department, serviceSpecs[1]);
    organizations.push({ ...result, owner, liveService, appointmentService, staff: staff[0], staffMembers: staff });
  }

  const customers = [];
  const primaryCustomer = await ensureUser({ name: 'Alex Customer', email: 'customer@smartq.local', phone: '+442079460001', role: 'customer' });
  customers.push(primaryCustomer);
  for (let index = 1; index < 20; index += 1) {
    const suffix = String(index).padStart(2, '0');
    const account = await ensureUser({
      name: `Demo Customer ${suffix}`,
      email: `customer${suffix}@smartq.local`,
      phone: `+9198765${String(10000 + index).slice(-5)}`,
      role: 'customer'
    });
    customers.push(account);
  }

  const history = await ensureHistory(organizations, customers);
  const waitingTokensAdded = await ensureTodayQueue(organizations, customers);
  await ensureDemoAuditLogs(superAdmin, organizations);
  console.log('SmartQ demo data is ready. Existing user passwords and unrelated records were preserved.');
  console.log(`Organizations: ${organizations.map(({ organization }) => organization.name).join(', ')}`);
  console.log(`Historical records added: ${history.tokensAdded} queue tokens, ${history.appointmentsAdded} appointments.`);
  console.log(`Today's waiting tokens added: ${waitingTokensAdded}.`);
  console.log('Demo logins (new demo accounts use Password123):');
  console.log('Super Admin: admin@smartq.local');
  console.log('Organization Admins: admin@citycare.local, admin@meridian.local, admin@bloom.local');
  console.log('Staff: staff@citycare.local, staff2@citycare.local, staff@meridian.local, staff@bloom.local');
  console.log('Customers: customer@smartq.local, customer01@smartq.local … customer19@smartq.local');
  console.log(`Password for newly created accounts: ${demoPassword}`);
} catch (error) {
  console.error(`SmartQ seed failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
