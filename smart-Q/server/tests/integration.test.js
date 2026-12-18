import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import mongoose from 'mongoose';
import { Server as SocketIOServer } from 'socket.io';
import { io as connectSocket } from 'socket.io-client';
import app from '../app.js';
import { configureSocketServer } from '../realtime/socketServer.js';
import User from '../models/User.js';
import Organization from '../models/Organization.js';
import Service from '../models/Service.js';
import QueueToken from '../models/QueueToken.js';
import Appointment from '../models/Appointment.js';
import SlotCapacity from '../models/SlotCapacity.js';
import QRCheckIn from '../models/QRCheckIn.js';
import Notification from '../models/Notification.js';
import AuditLog from '../models/AuditLog.js';

let server;
let realtimeServer;
let apiBase;
let socketUrl;
let phoneCounter = 0;
let adminToken;
let superAdminToken;
let staffToken;
let customerToken;
let otherOrganizationServiceId;
let organizationId;
let branchId;
let departmentId;
let liveServiceId;
let appointmentServiceId;
let otherCustomerToken;

const request = async (path, { method = 'GET', token, body } = {}) => {
  const response = await fetch(`${apiBase}${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  return { status: response.status, data: await response.json() };
};

const registerCustomer = async (label, role = 'customer') => {
  const email = `integration-${process.pid}-${Date.now()}-${label}@example.test`;
  const phone = `+9198765${String(++phoneCounter).padStart(5, '0')}`;
  const result = await request('/auth/register', {
    method: 'POST',
    body: { name: `Integration ${label}`, email, password: 'TestPass123', phone, role }
  });
  assert.equal(result.status, 201, result.data.message);
  return { token: result.data.data.token, user: result.data.data };
};

const nextWeekday = () => {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  while (![1, 2, 3, 4, 5].includes(date.getDay())) date.setDate(date.getDate() + 1);
  return date.toISOString().slice(0, 10);
};

before(async () => {
  process.env.NODE_ENV = 'development';
  process.env.JWT_SECRET ||= 'smartq-integration-test-secret-0123456789';
  const sourceUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/smartq';
  const testUri = new URL(sourceUri);
  testUri.pathname = `/smartq_test_${process.pid}_${Date.now()}`;
  await mongoose.connect(testUri.toString());

  const owner = await User.create({
    name: 'Test Organization Admin',
    email: 'admin@integration.test',
    password: 'TestPass123',
    role: 'organization_admin'
  });
  const staff = await User.create({
    name: 'Test Staff',
    email: 'staff@integration.test',
    password: 'TestPass123',
    role: 'staff'
  });
  const customer = await User.create({
    name: 'Test Customer',
    email: 'customer@integration.test',
    password: 'TestPass123',
    phone: '+919876543210',
    role: 'customer'
  });
  const superAdmin = await User.create({
    name: 'Test Super Admin',
    email: 'super-admin@integration.test',
    password: 'TestPass123',
    role: 'super_admin'
  });

  const organization = await Organization.create({
    name: 'Integration Clinic',
    category: 'Clinic',
    phone: '+15550101001',
    email: 'clinic@integration.test',
    status: 'approved',
    owner: owner._id,
    branches: [{ name: 'Test Branch', address: '1 Test Road' }],
    departments: [{ name: 'Test Department' }]
  });
  organizationId = organization._id.toString();
  branchId = organization.branches[0]._id.toString();
  departmentId = organization.departments[0]._id.toString();
  await Promise.all([
    User.updateOne({ _id: owner._id }, { $set: { organization: organization._id } }),
    User.updateOne({ _id: staff._id }, { $set: { organization: organization._id, branch: organization.branches[0]._id } }),
    User.updateOne({ _id: customer._id }, { $set: { organization: organization._id } })
  ]);

  const services = await Service.create([
    {
      organization: organization._id,
      branch: organization.branches[0]._id,
      department: organization.departments[0]._id,
      name: 'Test Live Queue',
      bookingMode: 'live'
    },
    {
      organization: organization._id,
      branch: organization.branches[0]._id,
      department: organization.departments[0]._id,
      name: 'Test Appointment',
      bookingMode: 'appointment',
      operatingDays: [1, 2, 3, 4, 5],
      slots: [{ startTime: '10:00', endTime: '10:30', capacity: 2 }]
    }
  ]);
  liveServiceId = services[0]._id.toString();
  appointmentServiceId = services[1]._id.toString();

  const otherOrganization = await Organization.create({
    name: 'Other Integration Clinic',
    category: 'Clinic',
    phone: '+15550101002',
    email: 'other@integration.test',
    status: 'approved',
    owner: owner._id,
    branches: [{ name: 'Other Branch', address: '2 Test Road' }],
    departments: [{ name: 'Other Department' }]
  });
  const otherService = await Service.create({
    organization: otherOrganization._id,
    branch: otherOrganization.branches[0]._id,
    department: otherOrganization.departments[0]._id,
    name: 'Other Queue',
    bookingMode: 'live'
  });
  otherOrganizationServiceId = otherService._id.toString();

  server = createServer(app);
  realtimeServer = new SocketIOServer(server, { cors: { origin: '*' } });
  app.set('io', realtimeServer);
  configureSocketServer(realtimeServer);
  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  apiBase = `http://127.0.0.1:${server.address().port}/api`;
  socketUrl = `http://127.0.0.1:${server.address().port}`;

  await Promise.all([
    User.init(),
    Organization.init(),
    Service.init(),
    QueueToken.init(),
    Appointment.init(),
    SlotCapacity.init(),
    QRCheckIn.init()
  ]);

  const [adminLogin, staffLogin, customerLogin, superLogin] = await Promise.all([
    request('/auth/login', { method: 'POST', body: { email: owner.email, password: 'TestPass123' } }),
    request('/auth/login', { method: 'POST', body: { email: staff.email, password: 'TestPass123' } }),
    request('/auth/login', { method: 'POST', body: { email: customer.email, password: 'TestPass123' } }),
    request('/auth/login', { method: 'POST', body: { email: superAdmin.email, password: 'TestPass123' } })
  ]);
  adminToken = adminLogin.data.data.token;
  staffToken = staffLogin.data.data.token;
  customerToken = customerLogin.data.data.token;
  superAdminToken = superLogin.data.data.token;
  await Notification.create({
    user: customer._id,
    title: 'Test notification',
    message: 'Integration test notification',
    type: 'system'
  });

  const otherCustomer = await registerCustomer('other-org');
  otherCustomerToken = otherCustomer.token;
});

after(async () => {
  if (realtimeServer) await new Promise((resolve) => realtimeServer.close(resolve));
  else if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});

test('SmartQ core workflows respect roles, queue order, capacity, and QR check-in', async (t) => {
  await t.test('live queue sockets authenticate users and enforce organization access', async () => {
    const unauthenticatedError = await new Promise((resolve) => {
      const socket = connectSocket(socketUrl, { reconnection: false, timeout: 3000 });
      socket.once('connect_error', (error) => {
        socket.close();
        resolve(error);
      });
    });
    assert.match(unauthenticatedError.message, /Authentication required/);

    const customerSocket = connectSocket(socketUrl, {
      auth: { token: customerToken },
      reconnection: false,
      timeout: 3000
    });
    await new Promise((resolve, reject) => {
      customerSocket.once('connect', resolve);
      customerSocket.once('connect_error', reject);
    });

    const allowed = await new Promise((resolve) => {
      customerSocket.emit('join:service', liveServiceId, resolve);
    });
    assert.equal(allowed.success, true);

    const updatePromise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timed out waiting for live queue update')), 2000);
      customerSocket.once('queue:update', (update) => {
        clearTimeout(timer);
        resolve(update);
      });
    });
    realtimeServer.to(`service:${liveServiceId}`).emit('queue:update', {
      serviceId: liveServiceId,
      action: 'test'
    });
    assert.deepEqual(await updatePromise, { serviceId: liveServiceId, action: 'test' });

    const staffSocket = connectSocket(socketUrl, {
      auth: { token: staffToken },
      reconnection: false,
      timeout: 3000
    });
    try {
      await new Promise((resolve, reject) => {
        staffSocket.once('connect', resolve);
        staffSocket.once('connect_error', reject);
      });
      const allowedStaff = await new Promise((resolve) => {
        staffSocket.emit('join:service', liveServiceId, resolve);
      });
      assert.equal(allowedStaff.success, true);
      const forbidden = await new Promise((resolve) => {
        staffSocket.emit('join:service', otherOrganizationServiceId, resolve);
      });
      assert.equal(forbidden.success, false);
    } finally {
      customerSocket.close();
      staffSocket.close();
    }
  });

  await t.test('Super Admin approval unlocks organization services and live operations', async () => {
    const applicant = await registerCustomer('new-organization');
    const registration = await request('/organizations/register', {
      method: 'POST',
      token: applicant.token,
      body: {
        name: 'Approved Integration Center',
        category: 'Clinic',
        description: 'Organization created through the public registration workflow.',
        phone: '+15550101999',
        email: 'approved-center@integration.test'
      }
    });
    assert.equal(registration.status, 201, registration.data.message);
    const newOrganizationId = registration.data.data._id;
    assert.equal(registration.data.data.status, 'pending');

    const approval = await request(`/organizations/${newOrganizationId}/status`, {
      method: 'PATCH',
      token: superAdminToken,
      body: { status: 'approved', reason: 'Integration test approval' }
    });
    assert.equal(approval.status, 200, approval.data.message);

    const branch = await request(`/organizations/${newOrganizationId}/branches`, {
      method: 'POST',
      token: applicant.token,
      body: { name: 'Integration Branch', address: '9 Test Road' }
    });
    const department = await request(`/organizations/${newOrganizationId}/departments`, {
      method: 'POST',
      token: applicant.token,
      body: { name: 'General Service', description: 'Integration department' }
    });
    assert.equal(branch.status, 201, branch.data.message);
    assert.equal(department.status, 201, department.data.message);

    const liveService = await request('/services', {
      method: 'POST',
      token: applicant.token,
      body: {
        name: 'Integration Live Queue',
        bookingMode: 'live',
        branch: branch.data.data._id,
        department: department.data.data._id,
        averageDuration: 10
      }
    });
    const appointmentService = await request('/services', {
      method: 'POST',
      token: applicant.token,
      body: {
        name: 'Integration Time Slots',
        bookingMode: 'appointment',
        branch: branch.data.data._id,
        department: department.data.data._id,
        operatingDays: [0, 1, 2, 3, 4, 5, 6],
        slots: [{ startTime: '10:00', endTime: '10:30', capacity: 1 }]
      }
    });
    assert.equal(liveService.status, 201, liveService.data.message);
    assert.equal(appointmentService.status, 201, appointmentService.data.message);

    const staff = await request(`/organizations/${newOrganizationId}/staff`, {
      method: 'POST',
      token: applicant.token,
      body: {
        name: 'Integration Counter Staff',
        email: 'approved-center-staff@integration.test',
        password: 'TestPass123',
        branch: branch.data.data._id
      }
    });
    assert.equal(staff.status, 201, staff.data.message);
    const staffLogin = await request('/auth/login', {
      method: 'POST',
      body: { email: 'approved-center-staff@integration.test', password: 'TestPass123' }
    });
    assert.equal(staffLogin.status, 200, staffLogin.data.message);

    const queueCustomer = await registerCustomer('approved-center-queue');
    const queueSocket = connectSocket(socketUrl, {
      auth: { token: queueCustomer.token },
      reconnection: false,
      timeout: 3000
    });
    try {
      await new Promise((resolve, reject) => {
        queueSocket.once('connect', resolve);
        queueSocket.once('connect_error', reject);
      });
      const subscription = await new Promise((resolve) => {
        queueSocket.emit('join:service', liveService.data.data._id, resolve);
      });
      assert.equal(subscription.success, true);

      const waitForQueueUpdate = (action) => new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${action} queue update`)), 2000);
        const onUpdate = (update) => {
          if (update.action !== action) return;
          clearTimeout(timer);
          queueSocket.off('queue:update', onUpdate);
          resolve(update);
        };
        queueSocket.on('queue:update', onUpdate);
      });
      const joinedEvent = waitForQueueUpdate('joined');
      const token = await request(`/queues/${liveService.data.data._id}/join`, {
        method: 'POST',
        token: queueCustomer.token
      });
      assert.equal(token.status, 201, token.data.message);
      assert.match(token.data.data.qrCode, /^data:image\/png;base64,/);
      assert.equal((await joinedEvent).tokenId, token.data.data._id);
      const customerTokens = await request('/queues/customer/tokens', { token: queueCustomer.token });
      const liveToken = customerTokens.data.data.find((item) => item._id === token.data.data._id);
      assert.equal(liveToken.livePosition, 1);
      assert.equal(liveToken.queueLength, 1);
      assert.ok(await AuditLog.exists({ entityId: token.data.data._id, action: 'queue.joined' }));

      const checkIn = await request('/checkins/scan', {
        method: 'POST',
        token: staffLogin.data.data.token,
        body: { code: `SMARTQ|QUEUE|${token.data.data._id}` }
      });
      assert.equal(checkIn.status, 201, checkIn.data.message);

      for (const action of ['call', 'start', 'complete']) {
        const updateEvent = waitForQueueUpdate(action);
        const update = await request(`/queues/tokens/${token.data.data._id}`, {
          method: 'PATCH',
          token: staffLogin.data.data.token,
          body: { action }
        });
        assert.equal(update.status, 200, update.data.message);
        assert.equal((await updateEvent).action, action);
      }

      const date = nextWeekday();
      const booking = await request('/appointments/book', {
        method: 'POST',
        token: queueCustomer.token,
        body: {
          serviceId: appointmentService.data.data._id,
          date,
          startTime: '10:00',
          endTime: '10:30'
        }
      });
      assert.equal(booking.status, 201, booking.data.message);
      assert.match(booking.data.data.qrCode, /^data:image\/png;base64,/);
      assert.ok(await AuditLog.exists({ entityId: booking.data.data._id, action: 'appointment.booked' }));

      const rescheduledDate = new Date(`${date}T00:00:00.000Z`);
      rescheduledDate.setUTCDate(rescheduledDate.getUTCDate() + 7);
      const reschedule = await request(`/appointments/${booking.data.data._id}`, {
        method: 'PATCH',
        token: queueCustomer.token,
        body: {
          action: 'reschedule',
          date: rescheduledDate.toISOString().slice(0, 10),
          startTime: '10:00',
          endTime: '10:30'
        }
      });
      assert.equal(reschedule.status, 200, reschedule.data.message);
      assert.equal(reschedule.data.data.date, rescheduledDate.toISOString().slice(0, 10));
      const cancel = await request(`/appointments/${booking.data.data._id}`, {
        method: 'PATCH',
        token: queueCustomer.token,
        body: { action: 'cancel' }
      });
      assert.equal(cancel.status, 200, cancel.data.message);
      assert.equal(cancel.data.data.status, 'cancelled');
    } finally {
      queueSocket.close();
    }
  });

  await t.test('customers can register, sign in, and use services without SMS verification', async () => {
    const credentials = {
      name: 'Password Only Customer',
      email: 'password-only@integration.test',
      password: 'TestPass123'
    };
    const registration = await request('/auth/register', {
      method: 'POST',
      body: credentials
    });
    assert.equal(registration.status, 201);
    assert.equal(Object.hasOwn(registration.data.data, 'phone'), false);
    assert.equal(Object.hasOwn(registration.data.data, 'phoneVerified'), false);

    const login = await request('/auth/login', { method: 'POST', body: credentials });
    assert.equal(login.status, 200, login.data.message);
    assert.equal(Object.hasOwn(login.data.data, 'phoneVerified'), false);

    const liveService = await Service.create({
      organization: organizationId,
      branch: branchId,
      department: departmentId,
      name: 'Password Only Queue',
      bookingMode: 'live'
    });
    const appointmentService = await Service.create({
      organization: organizationId,
      branch: branchId,
      department: departmentId,
      name: 'Password Only Appointment',
      bookingMode: 'appointment',
      slots: [{ startTime: '11:00', endTime: '11:30', capacity: 1 }]
    });

    const queueJoin = await request(`/queues/${liveService._id}/join`, {
      method: 'POST',
      token: login.data.data.token
    });
    assert.equal(queueJoin.status, 201, queueJoin.data.message);
    const appointment = await request('/appointments/book', {
      method: 'POST',
      token: login.data.data.token,
      body: {
        serviceId: appointmentService._id,
        date: nextWeekday(),
        startTime: '11:00',
        endTime: '11:30'
      }
    });
    assert.equal(appointment.status, 201, appointment.data.message);
    assert.equal((await request('/auth/phone-verification/request', {
      method: 'POST',
      token: login.data.data.token
    })).status, 404);
  });

  await t.test('public registration cannot grant staff access', async () => {
    const publicOrganization = await request(`/organizations/${organizationId}/public`);
    assert.equal(publicOrganization.status, 200);
    assert.equal(publicOrganization.data.data.name, 'Integration Clinic');
    const registration = await registerCustomer('role-guard', 'staff');
    assert.equal(registration.user.role, 'customer');
    const forbidden = await request('/organizations/admin/all', { token: registration.token });
    assert.equal(forbidden.status, 403);
  });

  await t.test('staff setup stays within the organization', async () => {
    const organization = await request(`/organizations/${organizationId}`, { token: adminToken });
    assert.equal(organization.status, 200);
    const result = await request(`/organizations/${organizationId}/staff`, {
      method: 'POST',
      token: adminToken,
      body: { name: 'Created Staff', email: 'created-staff@integration.test', password: 'TestPass123', branch: branchId }
    });
    assert.equal(result.status, 201, result.data.message);
    const staffLogin = await request('/auth/login', {
      method: 'POST',
      body: { email: 'created-staff@integration.test', password: 'TestPass123' }
    });
    assert.equal(staffLogin.status, 200);
    assert.equal(staffLogin.data.data.role, 'staff');
    const deactivated = await request(`/organizations/${organizationId}/staff/${result.data.data._id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { isActive: false }
    });
    assert.equal(deactivated.status, 200);
    assert.equal(deactivated.data.data.isActive, false);
    const reactivated = await request(`/organizations/${organizationId}/staff/${result.data.data._id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { isActive: true }
    });
    assert.equal(reactivated.data.data.isActive, true);

    const unauthorized = await request(`/organizations/${organizationId}/staff`, { token: customerToken });
    assert.equal(unauthorized.status, 403);
    const crossOrganization = await request(`/queues/${otherOrganizationServiceId}`, { token: staffToken });
    assert.equal(crossOrganization.status, 403);
  });

  await t.test('queue tokens are unique, ordered, private, and limited to one current call', async () => {
    const firstCustomer = await registerCustomer('queue-one');
    const secondCustomer = await registerCustomer('queue-two');
    const thirdCustomer = await registerCustomer('queue-three');

    const first = await request(`/queues/${liveServiceId}/join`, { method: 'POST', token: firstCustomer.token });
    const second = await request(`/queues/${liveServiceId}/join`, { method: 'POST', token: secondCustomer.token });
    assert.equal(first.status, 201);
    assert.equal(second.status, 201);
    const duplicate = await request(`/queues/${liveServiceId}/join`, { method: 'POST', token: firstCustomer.token });
    assert.equal(duplicate.status, 409);

    assert.equal((await request(`/queues/tokens/${first.data.data._id}`, { method: 'PATCH', token: staffToken, body: { action: 'call' } })).status, 200);
    assert.equal((await request(`/queues/tokens/${second.data.data._id}`, { method: 'PATCH', token: staffToken, body: { action: 'call' } })).status, 409);
    const qrCode = `SMARTQ|QUEUE|${first.data.data._id}`;
    assert.equal((await request('/checkins/scan', { method: 'POST', token: staffToken, body: { code: qrCode } })).status, 201);
    assert.equal((await request('/checkins/scan', { method: 'POST', token: staffToken, body: { code: qrCode } })).status, 200);
    assert.equal((await request('/checkins/scan', { method: 'POST', token: customerToken, body: { code: qrCode } })).status, 403);

    assert.equal((await request(`/queues/tokens/${first.data.data._id}`, { method: 'PATCH', token: staffToken, body: { action: 'skip' } })).status, 200);
    assert.equal((await request(`/queues/tokens/${second.data.data._id}`, { method: 'PATCH', token: staffToken, body: { action: 'call' } })).status, 200);
    assert.equal((await request(`/queues/tokens/${first.data.data._id}`, { method: 'PATCH', token: staffToken, body: { action: 'recall' } })).status, 409);
    await request(`/queues/tokens/${second.data.data._id}`, { method: 'PATCH', token: staffToken, body: { action: 'start' } });
    await request(`/queues/tokens/${second.data.data._id}`, { method: 'PATCH', token: staffToken, body: { action: 'complete' } });
    assert.equal((await request(`/queues/tokens/${first.data.data._id}`, { method: 'PATCH', token: staffToken, body: { action: 'recall' } })).status, 200);
    await request(`/queues/tokens/${first.data.data._id}`, { method: 'PATCH', token: staffToken, body: { action: 'start' } });
    await request(`/queues/tokens/${first.data.data._id}`, { method: 'PATCH', token: staffToken, body: { action: 'complete' } });

    const third = await request(`/queues/${liveServiceId}/join`, { method: 'POST', token: thirdCustomer.token });
    assert.equal(third.status, 201);
    const queueView = await request(`/queues/${liveServiceId}`, { token: thirdCustomer.token });
    const waiting = queueView.data.data.tokens.find((token) => token._id === third.data.data._id);
    assert.equal(waiting.position, 1);
    assert.equal(Object.hasOwn(waiting, 'customer'), false);

    const otherQueue = await request(`/queues/${otherOrganizationServiceId}/join`, { method: 'POST', token: otherCustomerToken });
    assert.equal(otherQueue.status, 201);
    assert.equal((await request(`/queues/tokens/${otherQueue.data.data._id}`, { method: 'PATCH', token: staffToken, body: { action: 'call' } })).status, 403);
    const simulated = await request(`/queues/${liveServiceId}/simulate`, { method: 'POST', token: adminToken, body: { count: 1 } });
    assert.equal(simulated.status, 201, simulated.data.message);
    assert.equal(simulated.data.data.created, 1);
    assert.equal((await request(`/queues/${liveServiceId}/simulate`, { method: 'POST', token: customerToken, body: { count: 1 } })).status, 403);
    const venueQr = await request(`/services/${liveServiceId}/venue-qr`, { token: adminToken });
    assert.equal(venueQr.status, 200, venueQr.data.message);
    assert.match(venueQr.data.data.qrCode, /^data:image\/png;base64,/);
    assert.match(venueQr.data.data.url, new RegExp(organizationId));
    assert.equal((await request(`/services/${liveServiceId}/venue-qr`, { token: customerToken })).status, 403);
  });

  await t.test('appointment capacity is enforced concurrently and freed on cancellation', async () => {
    const customers = await Promise.all([
      registerCustomer('appointment-one'),
      registerCustomer('appointment-two'),
      registerCustomer('appointment-overflow')
    ]);
    const date = nextWeekday();
    const booking = { serviceId: appointmentServiceId, date, startTime: '10:00', endTime: '10:30' };
    const appointmentSocket = connectSocket(socketUrl, {
      auth: { token: customers[0].token },
      reconnection: false,
      timeout: 3000
    });
    await new Promise((resolve, reject) => {
      appointmentSocket.once('connect', resolve);
      appointmentSocket.once('connect_error', reject);
    });
    const subscription = await new Promise((resolve) => {
      appointmentSocket.emit('join:service', appointmentServiceId, resolve);
    });
    assert.equal(subscription.success, true);
    const liveAppointmentUpdate = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timed out waiting for appointment update')), 2000);
      appointmentSocket.once('appointment:update', (update) => {
        clearTimeout(timer);
        resolve(update);
      });
    });
    const results = await Promise.all(customers.map((customer) =>
      request('/appointments/book', { method: 'POST', token: customer.token, body: booking })
    ));
    const appointmentUpdate = await liveAppointmentUpdate;
    appointmentSocket.close();
    assert.equal(appointmentUpdate.serviceId, appointmentServiceId);
    assert.equal(appointmentUpdate.action, 'booked');
    const accepted = results.filter((result) => result.status === 201);
    const rejected = results.filter((result) => result.status === 409);
    assert.equal(accepted.length, 2);
    assert.equal(rejected.length, 1);

    const checkInTarget = accepted[0];
    const checkInCustomer = customers[results.indexOf(checkInTarget)];
    const appointmentCode = `SMARTQ|APPOINTMENT|${checkInTarget.data.data._id}`;
    assert.equal((await request('/checkins/scan', { method: 'POST', token: staffToken, body: { code: appointmentCode } })).status, 201);
    assert.equal((await request('/checkins/scan', { method: 'POST', token: staffToken, body: { code: appointmentCode } })).status, 200);

    const cancelled = await request(`/appointments/${checkInTarget.data.data._id}`, {
      method: 'PATCH',
      token: checkInCustomer.token,
      body: { action: 'cancel' }
    });
    assert.equal(cancelled.status, 200);
    const overflowIndex = results.findIndex((result) => result.status === 409);
    const replacement = await request('/appointments/book', {
      method: 'POST',
      token: customers[overflowIndex].token,
      body: booking
    });
    assert.equal(replacement.status, 201, replacement.data.message);

    const counter = await SlotCapacity.findOne({ service: appointmentServiceId, date, startTime: '10:00' });
    assert.equal(counter.booked, 2);

    const remainingIndex = results.findIndex((result) => result.status === 201 && result.data.data._id !== checkInTarget.data.data._id);
    const laterDate = new Date(`${date}T00:00:00.000Z`);
    laterDate.setUTCDate(laterDate.getUTCDate() + 7);
    const reschedule = await request(`/appointments/${accepted.find((item) => item.data.data._id !== checkInTarget.data.data._id).data.data._id}`, {
      method: 'PATCH',
      token: customers[remainingIndex].token,
      body: {
        action: 'reschedule',
        date: laterDate.toISOString().slice(0, 10),
        startTime: '10:00',
        endTime: '10:30'
      }
    });
    assert.equal(reschedule.status, 200, reschedule.data.message);
    assert.equal(reschedule.data.data.date, laterDate.toISOString().slice(0, 10));
    const releasedCapacity = await SlotCapacity.findOne({ service: appointmentServiceId, date, startTime: '10:00' });
    assert.equal(releasedCapacity.booked, 1);
  });

  await t.test('customer notifications are isolated and can be marked read', async () => {
    const notifications = await request('/notifications/mine', { token: customerToken });
    assert.equal(notifications.status, 200);
    const notification = notifications.data.data[0];
    assert.ok(notification);
    const marked = await request(`/notifications/${notification._id}/read`, { method: 'PATCH', token: customerToken });
    assert.equal(marked.status, 200);
    assert.equal(marked.data.data.read, true);
  });

  await t.test('date-filtered analytics are role-protected and export CSV', async () => {
    const date = new Date().toISOString().slice(0, 10);
    const publicSummary = await request('/reports/public/summary');
    assert.equal(publicSummary.status, 200, publicSummary.data.message);
    const approvedOrganizations = await Organization.find({ status: 'approved' }).select('_id').lean();
    assert.equal(publicSummary.data.data.organizations, approvedOrganizations.length);
    assert.equal(publicSummary.data.data.services, await Service.countDocuments({
      organization: { $in: approvedOrganizations.map((organization) => organization._id) },
      isActive: true
    }));
    assert.equal(typeof publicSummary.data.data.tokensServedToday, 'number');

    const organizationAnalytics = await request(`/reports/organization/analytics?from=${date}&to=${date}`, { token: adminToken });
    assert.equal(organizationAnalytics.status, 200, organizationAnalytics.data.message);
    assert.deepEqual(organizationAnalytics.data.data.range, { from: date, to: date });
    assert.ok(Array.isArray(organizationAnalytics.data.data.dailyTokens));
    assert.equal(typeof organizationAnalytics.data.data.noShowRate.rate, 'number');
    assert.equal((await request(`/reports/organization/analytics?from=invalid&to=${date}`, { token: adminToken })).status, 400);
    assert.equal((await request(`/reports/organization/analytics?from=${date}&to=${date}`, { token: customerToken })).status, 403);

    const platformAnalytics = await request(`/reports/super-admin/analytics?from=${date}&to=${date}`, { token: superAdminToken });
    assert.equal(platformAnalytics.status, 200, platformAnalytics.data.message);
    assert.ok(Array.isArray(platformAnalytics.data.data.organizationsByStatus));
    assert.ok(Array.isArray(platformAnalytics.data.data.organizationGrowth));
    const platformCsvResponse = await fetch(`${apiBase}/reports/super-admin/analytics.csv?from=${date}&to=${date}`, {
      headers: { Authorization: `Bearer ${superAdminToken}` }
    });
    assert.equal(platformCsvResponse.status, 200);
    const platformCsv = await platformCsvResponse.text();
    assert.match(platformCsv, /"booking_mix"/);
    assert.match(platformCsv, /"organizations_by_status"/);
    assert.match(platformCsv, /"organization_growth_per_week"/);
    const auditLogs = await request(`/reports/audit?from=${date}&to=${date}&action=queue.complete`, { token: superAdminToken });
    assert.equal(auditLogs.status, 200, auditLogs.data.message);
    assert.ok(Array.isArray(auditLogs.data.data));
    assert.equal((await request(`/reports/audit?from=${date}&to=${date}`, { token: customerToken })).status, 403);

    const csvResponse = await fetch(`${apiBase}/reports/organization/analytics.csv?from=${date}&to=${date}`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(csvResponse.status, 200);
    assert.match(csvResponse.headers.get('content-type'), /text\/csv/);
    assert.match(await csvResponse.text(), /"section","label","value"/);
  });

  await t.test('OTP registration and phone/email login use one-time codes', async () => {
    const registrationPayload = {
      purpose: 'register',
      channel: 'phone',
      phone: '+14155552671',
      name: 'OTP Customer',
      email: 'otp-customer@integration.test',
      role: 'customer'
    };
    const requested = await request('/auth/otp/request', { method: 'POST', body: registrationPayload });
    assert.equal(requested.status, 200, requested.data.message);
    assert.match(requested.data.demoOtp, /^\d{6}$/);
    const verified = await request('/auth/otp/verify', {
      method: 'POST',
      body: { purpose: 'register', channel: 'phone', phone: registrationPayload.phone, code: requested.data.demoOtp }
    });
    assert.equal(verified.status, 200, verified.data.message);
    assert.equal((await request('/auth/otp/verify', {
      method: 'POST',
      body: { purpose: 'register', channel: 'phone', phone: registrationPayload.phone, code: requested.data.demoOtp }
    })).status, 400);
    const registration = await request('/auth/register', {
      method: 'POST',
      body: {
        ...registrationPayload,
        password: 'TestPass123',
        registrationToken: verified.data.data.registrationToken
      }
    });
    assert.equal(registration.status, 201, registration.data.message);
    assert.equal(registration.data.data.phone, registrationPayload.phone);

    const loginCode = await request('/auth/otp/request', {
      method: 'POST',
      body: { purpose: 'login', channel: 'phone', phone: registrationPayload.phone }
    });
    assert.equal(loginCode.status, 200, loginCode.data.message);
    const login = await request('/auth/otp/verify', {
      method: 'POST',
      body: { purpose: 'login', channel: 'phone', phone: registrationPayload.phone, code: loginCode.data.demoOtp }
    });
    assert.equal(login.status, 200, login.data.message);
    assert.equal(login.data.data.email, registrationPayload.email);

    const emailCode = await request('/auth/otp/request', {
      method: 'POST',
      body: { purpose: 'login', channel: 'email', email: registrationPayload.email }
    });
    assert.equal(emailCode.status, 200, emailCode.data.message);
    const emailLogin = await request('/auth/otp/verify', {
      method: 'POST',
      body: { purpose: 'login', channel: 'email', email: registrationPayload.email, code: emailCode.data.demoOtp }
    });
    assert.equal(emailLogin.status, 200, emailLogin.data.message);
  });
});
