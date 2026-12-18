import mongoose from 'mongoose';
import Appointment from '../models/Appointment.js';
import QueueToken from '../models/QueueToken.js';
import QRCheckIn from '../models/QRCheckIn.js';
import AuditLog from '../models/AuditLog.js';
import { assertOrganizationAccess } from '../utils/organizationAccess.js';
import notifyUser from '../utils/notifyUser.js';

export const scanCode = async (req, res, next) => {
  try {
    const parts = String(req.body.code || '').trim().split('|');
    if (parts.length !== 3 || parts[0] !== 'SMARTQ' || !mongoose.isValidObjectId(parts[2])) {
      res.status(400); throw new Error('Invalid SmartQ QR code');
    }

    const type = parts[1];
    const id = parts[2];
    let resource;
    let record;
    if (type === 'QUEUE') {
      resource = await QueueToken.findById(id);
      if (!resource) { res.status(404); throw new Error('Queue token not found'); }
      assertOrganizationAccess(req.user, resource.organization, resource.branch);
      if (!['waiting', 'called', 'serving'].includes(resource.status)) {
        res.status(409); throw new Error('This queue token is no longer active');
      }
      record = { queueToken: resource._id };
    } else if (type === 'APPOINTMENT') {
      resource = await Appointment.findById(id);
      if (!resource) { res.status(404); throw new Error('Appointment not found'); }
      assertOrganizationAccess(req.user, resource.organization, resource.branch);
      if (!['booked', 'checked_in'].includes(resource.status)) {
        res.status(409); throw new Error('This appointment is not active');
      }
      record = { appointment: resource._id };
    } else {
      res.status(400); throw new Error('Unsupported SmartQ QR code type');
    }

    const existing = await QRCheckIn.findOne(record);
    if (existing) {
      res.json({ success: true, message: 'Already checked in', data: existing });
      return;
    }

    let checkIn;
    try {
      checkIn = await QRCheckIn.create({
        ...record,
        staff: req.user._id,
        organization: resource.organization,
        branch: resource.branch
      });
    } catch (error) {
      if (error.code !== 11000) throw error;
      const previous = await QRCheckIn.findOne(record);
      if (previous) {
        res.json({ success: true, message: 'Already checked in', data: previous });
        return;
      }
      throw error;
    }

    if (type === 'APPOINTMENT') {
      const updated = await Appointment.findOneAndUpdate(
        { _id: resource._id, status: 'booked' },
        { $set: { status: 'checked_in' } },
        { returnDocument: 'after' }
      );
      if (!updated && resource.status !== 'checked_in') {
        await QRCheckIn.deleteOne({ _id: checkIn._id });
        res.status(409); throw new Error('Appointment status changed before check-in');
      }
    }

    await notifyUser({
      io: req.app.get('io'),
      user: resource.customer,
      title: 'Check-in complete',
      message: type === 'QUEUE' ? `Token ${resource.tokenNumber} checked in` : 'Your appointment has been checked in',
      type: type === 'QUEUE' ? 'queue' : 'appointment'
    });
    await AuditLog.create({
      actor: req.user._id,
      organization: resource.organization,
      action: 'qr.checked_in',
      entityType: type === 'QUEUE' ? 'QueueToken' : 'Appointment',
      entityId: resource._id
    });

    if (type === 'QUEUE') {
      req.app.get('io')?.to(`service:${resource.service}`).emit('queue:update', {
        serviceId: resource.service, action: 'checked_in', tokenId: resource._id
      });
    }
    res.status(201).json({ success: true, message: 'Check-in successful', data: checkIn });
  } catch (error) { next(error); }
};
