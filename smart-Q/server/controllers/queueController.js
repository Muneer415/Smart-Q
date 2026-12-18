import QRCode from 'qrcode';
import QueueToken from '../models/QueueToken.js';
import Service from '../models/Service.js';
import Organization from '../models/Organization.js';
import User from '../models/User.js';
import { assertOrganizationAccess } from '../utils/organizationAccess.js';
import AuditLog from '../models/AuditLog.js';
import notifyUser from '../utils/notifyUser.js';
import nextTokenNumber from '../utils/queueSequence.js';
import pagination from '../utils/pagination.js';

const today = () => new Date().toISOString().slice(0, 10);

export const joinQueue = async (req, res, next) => {
  try {
    const { serviceId } = req.params;
    const service = await Service.findById(serviceId);
    if (!service || service.bookingMode !== 'live' || !service.isActive) {
      res.status(400); throw new Error('Live queue is not available');
    }
    const organization = await Organization.findById(service.organization);
    if (!organization || organization.status !== 'approved') {
      res.status(400); throw new Error('This organization is not accepting queue requests');
    }
    const date = today();
    const existing = await QueueToken.findOne({
      customer: req.user._id, service: serviceId, date, isActive: true
    });
    if (existing) { res.status(409); throw new Error('You already have an active token for this service'); }
    const tokenNumber = await nextTokenNumber(serviceId, date);
    const token = await QueueToken.create({
      organization: service.organization,
      branch: service.branch,
      service: serviceId,
      customer: req.user._id,
      tokenNumber,
      date,
      position: await QueueToken.countDocuments({ service: serviceId, date, isActive: true }) + 1,
      isActive: true
    });
    token.qrCode = await QRCode.toDataURL(`SMARTQ|QUEUE|${token._id}`);
    await token.save();
    await AuditLog.create({
      actor: req.user._id,
      organization: service.organization,
      action: 'queue.joined',
      entityType: 'QueueToken',
      entityId: token._id
    });
    await notifyUser({
      io: req.app.get('io'),
      user: req.user._id,
      title: 'Queue joined',
      message: `You joined ${service.name} as token ${tokenNumber}`,
      type: 'queue'
    });
    req.app.get('io')?.to(`service:${serviceId}`).emit('queue:update', { serviceId, action: 'joined', tokenId: token._id });
    res.status(201).json({ success: true, data: token });
  } catch (error) {
    if (error.code === 11000) {
      res.status(409);
      error.message = 'You already have an active token for this service';
    }
    next(error);
  }
};

export const getQueue = async (req, res, next) => {
  try {
    const { serviceId } = req.params;
    const date = req.query.date || today();
    const service = await Service.findById(serviceId);
    if (!service) { res.status(404); throw new Error('Service not found'); }
    if (['staff', 'organization_admin'].includes(req.user.role)) {
      assertOrganizationAccess(req.user, service.organization, service.branch);
    }
    let query = QueueToken.find({ service: serviceId, date })
      .select('tokenNumber date status position calledAt startedAt completedAt service')
      .sort({ tokenNumber: 1 });
    if (['staff', 'organization_admin', 'super_admin'].includes(req.user.role)) {
      query = query.populate('customer', 'name');
    }
    const tokens = await query;
    let waitingPosition = 0;
    const positionedTokens = tokens.map((token) => {
      if (token.status === 'waiting') {
        waitingPosition += 1;
        token.position = waitingPosition;
      } else {
        token.position = 0;
      }
      return token;
    });
    const nowServing = positionedTokens.find((token) => ['called', 'serving'].includes(token.status));
    res.json({ success: true, data: { tokens: positionedTokens, nowServing: nowServing || null } });
  } catch (error) { next(error); }
};

export const myTokens = async (req, res, next) => {
  try {
    const { page, limit, skip } = pagination(req.query);
    const filter = { customer: req.user._id };
    const query = QueueToken.find(filter)
      .populate('service', 'name averageDuration')
      .populate('organization', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();
    const [tokens, total] = await Promise.all([query, QueueToken.countDocuments(filter)]);
    const todayTokens = tokens.filter((token) => token.date === today() && token.isActive);
    const serviceIds = [...new Set(todayTokens.map((token) => token.service?._id?.toString()).filter(Boolean))];
    const queueTokens = serviceIds.length
      ? await QueueToken.find({ service: { $in: serviceIds }, date: today(), isActive: true })
        .select('service tokenNumber status')
        .sort({ tokenNumber: 1 })
        .lean()
      : [];

    for (const token of todayTokens) {
      const currentQueue = queueTokens.filter((queued) => queued.service.toString() === token.service._id.toString());
      const nowServing = currentQueue.find((queued) => ['called', 'serving'].includes(queued.status));
      const waitingAhead = currentQueue.filter((queued) =>
        queued.tokenNumber < token.tokenNumber && queued.status === 'waiting'
      ).length;
      token.queueLength = currentQueue.length;
      token.livePosition = ['called', 'serving'].includes(token.status) ? 0 : waitingAhead + 1;
      token.nowServingTokenNumber = nowServing?.tokenNumber ?? null;
      token.estimatedWaitMinutes = token.status === 'waiting'
        ? (waitingAhead + (nowServing && nowServing.tokenNumber < token.tokenNumber ? 1 : 0)) * (token.service.averageDuration || 15)
        : 0;
    }
    res.json({ success: true, data: tokens, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
};

export const updateQueueToken = async (req, res, next) => {
  try {
    const { action } = req.body;
    const token = await QueueToken.findById(req.params.id);
    if (!token) { res.status(404); throw new Error('Queue token not found'); }
    assertOrganizationAccess(req.user, token.organization, token.branch);
    const allowed = {
      call: ['waiting'], recall: ['skipped'], start: ['called'], complete: ['serving'],
      skip: ['waiting', 'called', 'serving'], no_show: ['waiting', 'called'], cancel: ['waiting', 'called']
    };

    if (!Object.prototype.hasOwnProperty.call(allowed, action)) {
      res.status(400); throw new Error('Invalid queue action');
    }
    if (!allowed[action].includes(token.status)) {
      res.status(409); throw new Error(`Token cannot be ${action}ed in ${token.status} status`);
    }
    if (action === 'call' || action === 'recall') {
      const current = await QueueToken.exists({
        service: token.service,
        date: token.date,
        status: { $in: ['called', 'serving'] },
        _id: { $ne: token._id }
      });
      if (current) { res.status(409); throw new Error('Complete or skip the current token before calling another'); }
    }
    const statusMap = { call: 'called', recall: 'called', start: 'serving', complete: 'completed', skip: 'skipped', no_show: 'no_show', cancel: 'cancelled' };
    token.status = statusMap[action];
    token.handledBy = req.user._id;
    if (['complete', 'no_show', 'cancel'].includes(action)) token.isActive = false;
    if (action === 'call' || action === 'recall') token.calledAt = new Date();
    if (action === 'start') token.startedAt = new Date();
    if (action === 'complete') token.completedAt = new Date();
    await token.save();
    if (action === 'complete' && token.startedAt) {
      const recentServices = await QueueToken.aggregate([
        { $match: { service: token.service, status: 'completed', startedAt: { $exists: true }, completedAt: { $exists: true } } },
        { $sort: { completedAt: -1 } },
        { $limit: 20 },
        { $group: { _id: null, average: { $avg: { $divide: [{ $subtract: ['$completedAt', '$startedAt'] }, 60000] } } } }
      ]);
      if (recentServices[0]?.average > 0) {
        await Service.updateOne({ _id: token.service }, { $set: { averageDuration: Math.max(1, Math.round(recentServices[0].average)) } });
      }
    }
    await AuditLog.create({
      actor: req.user._id,
      organization: token.organization,
      action: `queue.${action}`,
      entityType: 'QueueToken',
      entityId: token._id
    });
    const io = req.app.get('io');
    await notifyUser({
      io,
      user: token.customer,
      title: `Token ${token.tokenNumber}`,
      message: `Your queue status changed to ${token.status.replace('_', ' ')}`,
      type: 'queue'
    });
    const nearTokens = await QueueToken.find({
      service: token.service,
      date: token.date,
      status: 'waiting',
      turnNearNotified: { $ne: true }
    }).sort({ tokenNumber: 1 }).limit(4).select('_id customer tokenNumber');
    for (const waitingToken of nearTokens) {
      const claimed = await QueueToken.findOneAndUpdate(
        { _id: waitingToken._id, status: 'waiting', turnNearNotified: { $ne: true } },
        { $set: { turnNearNotified: true } },
        { returnDocument: 'after' }
      );
      if (claimed) {
        await notifyUser({
          io,
          user: waitingToken.customer,
          title: 'Your turn is near',
          message: `There are three or fewer tokens ahead of you for token ${waitingToken.tokenNumber}.`,
          type: 'queue'
        });
      }
    }
    req.app.get('io')?.to(`service:${token.service}`).emit('queue:update', { serviceId: token.service, action, tokenId: token._id });
    res.json({ success: true, data: token });
  } catch (error) { next(error); }
};

export const simulateCrowd = async (req, res, next) => {
  try {
    const service = await Service.findById(req.params.serviceId);
    if (!service || service.bookingMode !== 'live' || !service.isActive) {
      res.status(400); throw new Error('Choose an active live queue service');
    }
    const organization = await Organization.findById(service.organization);
    if (!organization || organization.status !== 'approved') {
      res.status(400); throw new Error('This organization is not accepting queue requests');
    }
    assertOrganizationAccess(req.user, service.organization, service.branch);
    const count = Number(req.body.count || 5);
    if (!Number.isInteger(count) || count < 1 || count > 20) {
      res.status(400); throw new Error('Crowd size must be between 1 and 20');
    }
    const date = today();
    const customers = await User.find({ role: 'customer', isActive: true }).select('_id').limit(200).lean();
    const activeTokens = await QueueToken.find({
      service: service._id,
      date,
      isActive: true,
      customer: { $in: customers.map((customer) => customer._id) }
    }).select('customer').lean();
    const alreadyQueued = new Set(activeTokens.map((token) => token.customer.toString()));
    const eligible = customers.filter((customer) => !alreadyQueued.has(customer._id.toString())).slice(0, count);
    if (!eligible.length) {
      res.status(409); throw new Error('No eligible demo customers are available; seed more customer accounts');
    }

    const created = [];
    for (const customer of eligible) {
      const token = await QueueToken.create({
        organization: service.organization,
        branch: service.branch,
        service: service._id,
        customer: customer._id,
        tokenNumber: await nextTokenNumber(service._id, date),
        date,
        position: await QueueToken.countDocuments({ service: service._id, date, status: 'waiting' }) + 1,
        isActive: true
      });
      token.qrCode = await QRCode.toDataURL(`SMARTQ|QUEUE|${token._id}`);
      await token.save();
      created.push(token);
    }

    const current = await QueueToken.findOne({
      service: service._id,
      date,
      status: { $in: ['called', 'serving'] }
    }).sort({ tokenNumber: 1 });
    let progress = 'queued';
    if (!current) {
      const next = await QueueToken.findOne({ service: service._id, date, status: 'waiting' }).sort({ tokenNumber: 1 });
      if (next) {
        next.status = 'called';
        next.calledAt = new Date();
        next.handledBy = req.user._id;
        await next.save();
        progress = `called-${next.tokenNumber}`;
      }
    } else if (current.status === 'called') {
      current.status = 'serving';
      current.startedAt = new Date();
      current.handledBy = req.user._id;
      await current.save();
      progress = `started-${current.tokenNumber}`;
    } else {
      current.status = 'completed';
      current.completedAt = new Date();
      current.isActive = false;
      current.handledBy = req.user._id;
      await current.save();
      progress = `completed-${current.tokenNumber}`;
    }

    await AuditLog.create({
      actor: req.user._id,
      organization: service.organization,
      action: 'queue.simulated',
      entityType: 'Service',
      entityId: service._id,
      metadata: { created: created.length, progress }
    });
    req.app.get('io')?.to(`service:${service._id}`).emit('queue:update', {
      serviceId: String(service._id),
      action: 'simulated',
      created: created.length,
      progress
    });
    res.status(201).json({ success: true, data: { created: created.length, progress, tokens: created } });
  } catch (error) { next(error); }
};
