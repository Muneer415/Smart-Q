import QRCode from 'qrcode';
import Appointment from '../models/Appointment.js';
import Service from '../models/Service.js';
import SlotCapacity from '../models/SlotCapacity.js';
import Organization from '../models/Organization.js';
import { assertOrganizationAccess } from '../utils/organizationAccess.js';
import AuditLog from '../models/AuditLog.js';
import notifyUser from '../utils/notifyUser.js';
import pagination from '../utils/pagination.js';

const isValidDate = (date) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || date < new Date().toISOString().slice(0, 10)) return false;
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
};

const reserveCapacity = async (service, date, startTime, capacity) => {
  const filter = { service: service._id, date, startTime, booked: { $lt: capacity } };
  const update = {
    $inc: { booked: 1 },
    $set: { capacity },
    $setOnInsert: { service: service._id, date, startTime }
  };
  try {
    return await SlotCapacity.findOneAndUpdate(filter, update, {
      returnDocument: 'after', upsert: true, setDefaultsOnInsert: true
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    return SlotCapacity.findOneAndUpdate(filter, { $inc: { booked: 1 }, $set: { capacity } }, { returnDocument: 'after' });
  }
};

const releaseCapacity = async (serviceId, date, startTime) => {
  const counter = await SlotCapacity.findOneAndUpdate(
    { service: serviceId, date, startTime, booked: { $gt: 0 } },
    { $inc: { booked: -1 } },
    { returnDocument: 'after' }
  );
  if (!counter) throw new Error('Appointment capacity reservation could not be released');
};

export const getAvailability = async (req, res, next) => {
  try {
    const { serviceId, date } = req.query;
    if (!isValidDate(date)) { res.status(400); throw new Error('A valid current or future date is required'); }
    const service = await Service.findById(serviceId);
    if (!service || service.bookingMode !== 'appointment') { res.status(400); throw new Error('Appointments are not available'); }
    const organization = await Organization.findById(service.organization);
    if (!service.isActive || !organization || organization.status !== 'approved') {
      res.status(400); throw new Error('Appointments are not available');
    }
    const weekday = new Date(`${date}T00:00:00`).getDay();
    if (service.operatingDays.length && !service.operatingDays.includes(weekday)) {
      res.json({ success: true, data: [] }); return;
    }
    const availability = await Promise.all((service.slots || []).map(async (slot) => {
      const counter = await SlotCapacity.findOne({ service: serviceId, date, startTime: slot.startTime });
      const booked = counter?.booked || 0;
      return { ...slot.toObject(), available: Math.max(slot.capacity - booked, 0) };
    }));
    res.json({ success: true, data: availability });
  } catch (error) { next(error); }
};

export const bookAppointment = async (req, res, next) => {
  try {
    const { serviceId, date, startTime, endTime } = req.body;
    if (!isValidDate(date)) { res.status(400); throw new Error('A valid current or future date is required'); }
    const service = await Service.findById(serviceId);
    if (!service || service.bookingMode !== 'appointment') { res.status(400); throw new Error('Appointments are not available'); }
    const organization = await Organization.findById(service.organization);
    if (!service.isActive || !organization || organization.status !== 'approved') {
      res.status(400); throw new Error('Appointments are not available');
    }
    const weekday = new Date(`${date}T00:00:00`).getDay();
    if (service.operatingDays.length && !service.operatingDays.includes(weekday)) {
      res.status(400); throw new Error('Service is closed on this date');
    }
    const slot = service.slots.find((item) => item.startTime === startTime);
    if (!slot || slot.endTime !== endTime) { res.status(400); throw new Error('Invalid appointment slot'); }
    const reserved = await reserveCapacity(service, date, startTime, slot.capacity);
    if (!reserved) { res.status(409); throw new Error('This time slot is full'); }
    let appointment;
    try {
      appointment = await Appointment.create({
        organization: service.organization, branch: service.branch, service: serviceId,
        customer: req.user._id, date, startTime, endTime, isActive: true
      });
      appointment.qrCode = await QRCode.toDataURL(`SMARTQ|APPOINTMENT|${appointment._id}`);
      await appointment.save();
    } catch (error) {
      if (appointment) await Appointment.deleteOne({ _id: appointment._id });
      await releaseCapacity(serviceId, date, startTime);
      if (error.code === 11000) {
        res.status(409);
        error.message = 'You already booked this slot';
      }
      throw error;
    }
    await AuditLog.create({
      actor: req.user._id,
      organization: service.organization,
      action: 'appointment.booked',
      entityType: 'Appointment',
      entityId: appointment._id,
      metadata: { date, startTime }
    });
    await notifyUser({
      io: req.app.get('io'),
      user: req.user._id,
      title: 'Appointment confirmed',
      message: `Booking confirmed for ${date} at ${startTime}`,
      type: 'appointment'
    });
    req.app.get('io')?.to(`service:${serviceId}`).emit('appointment:update', {
      serviceId: String(serviceId),
      appointmentId: appointment._id,
      action: 'booked'
    });
    res.status(201).json({ success: true, data: appointment });
  } catch (error) { next(error); }
};

export const myAppointments = async (req, res, next) => {
  try {
    const filter = { customer: req.user._id };
    const { page, limit, skip } = pagination(req.query);
    const [appointments, total] = await Promise.all([
      Appointment.find(filter)
        .populate('service', 'name')
        .populate('organization', 'name')
        .sort({ date: 1, startTime: 1 })
        .skip(skip)
        .limit(limit),
      Appointment.countDocuments(filter)
    ]);
    res.json({ success: true, data: appointments, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
};

export const organizationAppointments = async (req, res, next) => {
  try {
    const organizationId = req.user.role === 'super_admin' ? req.query.organization : req.user.organization;
    if (!organizationId) { res.status(400); throw new Error('Organization membership is required'); }
    const filter = { organization: organizationId };
    if (req.user.role === 'staff') {
      if (!req.user.branch) { res.status(403); throw new Error('Staff account has no assigned branch'); }
      filter.branch = req.user.branch;
    }
    if (req.query.date) filter.date = req.query.date;
    if (req.query.status) filter.status = req.query.status;
    const { page, limit, skip } = pagination(req.query);
    const [appointments, total] = await Promise.all([
      Appointment.find(filter)
        .populate('customer', 'name phone')
        .populate('service', 'name')
        .sort({ date: 1, startTime: 1 })
        .skip(skip)
        .limit(limit),
      Appointment.countDocuments(filter)
    ]);
    res.json({ success: true, data: appointments, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
};

export const updateAppointment = async (req, res, next) => {
  try {
    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) { res.status(404); throw new Error('Appointment not found'); }
    if (appointment.customer.toString() !== req.user._id.toString() && !['organization_admin', 'staff', 'super_admin'].includes(req.user.role)) {
      res.status(403); throw new Error('You cannot modify this appointment');
    }
    const { action, date, startTime, endTime } = req.body;
    const service = await Service.findById(appointment.service);
    if (!service) { res.status(404); throw new Error('Appointment service not found'); }
    assertOrganizationAccess(req.user, appointment.organization, appointment.branch);
    const staffAction = ['check_in', 'complete', 'no_show'].includes(action);
    if (staffAction && !['staff', 'organization_admin', 'super_admin'].includes(req.user.role)) {
      res.status(403); throw new Error('Only staff can update appointment service status');
    }
    if (!['cancel', 'check_in', 'complete', 'no_show', 'reschedule'].includes(action)) {
      res.status(400); throw new Error('Invalid appointment action');
    }
    if (action === 'cancel' && !['booked', 'checked_in'].includes(appointment.status)) {
      res.status(409); throw new Error('Only active appointments can be cancelled');
    }
    if (action === 'check_in' && appointment.status !== 'booked') {
      res.status(409); throw new Error('Only booked appointments can be checked in');
    }
    if (action === 'complete' && appointment.status !== 'checked_in') {
      res.status(409); throw new Error('Only checked-in appointments can be completed');
    }
    if (action === 'no_show' && appointment.status !== 'booked') {
      res.status(409); throw new Error('Only booked appointments can be marked as no-show');
    }
    const previousStatus = appointment.status;
    const previousDate = appointment.date;
    const previousStartTime = appointment.startTime;
    let newReservation = false;
    if (action === 'cancel') { appointment.status = 'cancelled'; appointment.isActive = false; }
    if (action === 'check_in') appointment.status = 'checked_in';
    if (action === 'complete') { appointment.status = 'completed'; appointment.isActive = false; }
    if (action === 'no_show') { appointment.status = 'no_show'; appointment.isActive = false; }
    if (action === 'reschedule') {
      if (appointment.status !== 'booked') {
        res.status(409); throw new Error('Only booked appointments can be rescheduled');
      }
      if (!isValidDate(date) || !startTime || !endTime) { res.status(400); throw new Error('A valid new date and slot are required'); }
      const slot = service.slots.find((item) => item.startTime === startTime);
      if (!slot || slot.endTime !== endTime) { res.status(400); throw new Error('Invalid appointment slot'); }
      const weekday = new Date(`${date}T00:00:00`).getDay();
      if (service.operatingDays.length && !service.operatingDays.includes(weekday)) {
        res.status(400); throw new Error('Service is closed on this date');
      }
      if (date !== previousDate || startTime !== previousStartTime) {
        const reserved = await reserveCapacity(service, date, startTime, slot.capacity);
        if (!reserved) { res.status(409); throw new Error('This time slot is full'); }
        newReservation = true;
      }
      appointment.date = date; appointment.startTime = startTime; appointment.endTime = endTime;
      appointment.status = 'booked'; appointment.isActive = true;
    }
    try {
      await appointment.save();
    } catch (error) {
      if (newReservation) await releaseCapacity(appointment.service, date, startTime);
      throw error;
    }
    if (previousStatus !== appointment.status && previousStatus !== 'cancelled' && previousStatus !== 'completed' && previousStatus !== 'no_show' && !appointment.isActive) {
      await releaseCapacity(appointment.service, previousDate, previousStartTime);
    }
    if (action === 'reschedule' && newReservation) {
      await releaseCapacity(appointment.service, previousDate, previousStartTime);
    }
    await notifyUser({
      io: req.app.get('io'),
      user: appointment.customer,
      title: 'Appointment updated',
      message: `Your appointment is now ${appointment.status}`,
      type: 'appointment'
    });
    await AuditLog.create({
      actor: req.user._id,
      organization: appointment.organization,
      action: `appointment.${action}`,
      entityType: 'Appointment',
      entityId: appointment._id,
      metadata: { date: appointment.date, startTime: appointment.startTime, status: appointment.status }
    });
    req.app.get('io')?.to(`service:${appointment.service}`).emit('appointment:update', {
      serviceId: String(appointment.service),
      appointmentId: appointment._id,
      action
    });
    res.json({ success: true, data: appointment });
  } catch (error) { next(error); }
};
