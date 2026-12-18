import QueueToken from '../models/QueueToken.js';
import Appointment from '../models/Appointment.js';
import Organization from '../models/Organization.js';
import Service from '../models/Service.js';
import AuditLog from '../models/AuditLog.js';

const dayPattern = /^\d{4}-\d{2}-\d{2}$/;
const today = () => new Date().toISOString().slice(0, 10);

const getDateRange = (query) => {
  const endDate = query.to || today();
  const defaultStart = new Date(`${endDate}T00:00:00.000Z`);
  defaultStart.setUTCDate(defaultStart.getUTCDate() - 29);
  const startDate = query.from || defaultStart.toISOString().slice(0, 10);
  if (!dayPattern.test(startDate) || !dayPattern.test(endDate) || startDate > endDate) {
    const error = new Error('Provide a valid date range using YYYY-MM-DD values');
    error.status = 400;
    throw error;
  }
  const start = new Date(`${startDate}T00:00:00.000Z`);
  const end = new Date(`${endDate}T00:00:00.000Z`);
  end.setUTCDate(end.getUTCDate() + 1);
  return { startDate, endDate, start, end };
};

const summarizeOrganizationAnalytics = async (organizationId, range, includePlatform = false) => {
  const match = { createdAt: { $gte: range.start, $lt: range.end } };
  const tokenMatch = organizationId ? { organization: organizationId, ...match } : match;
  const appointmentMatch = organizationId ? { organization: organizationId, ...match } : match;

  const [
    dailyTokens,
    peakHours,
    serviceMetrics,
    queueCounts,
    appointmentCounts,
    queueBusiestServices,
    appointmentBusiestServices,
    staffPerformance
  ] = await Promise.all([
    QueueToken.aggregate([
      { $match: { ...tokenMatch, status: 'completed', completedAt: { $gte: range.start, $lt: range.end } } },
      { $group: { _id: { $dateTrunc: { date: '$completedAt', unit: 'day' } }, count: { $sum: 1 } } },
      { $project: { _id: 0, date: { $dateToString: { format: '%Y-%m-%d', date: '$_id' } }, count: 1 } },
      { $sort: { date: 1 } }
    ]),
    QueueToken.aggregate([
      { $match: tokenMatch },
      { $group: { _id: { $hour: '$createdAt' }, count: { $sum: 1 } } },
      { $project: { _id: 0, hour: '$_id', label: { $concat: [{ $toString: '$_id' }, ':00'] }, count: 1 } },
      { $sort: { hour: 1 } }
    ]),
    QueueToken.aggregate([
      { $match: { ...tokenMatch, status: 'completed', completedAt: { $gte: range.start, $lt: range.end } } },
      { $lookup: { from: 'services', localField: 'service', foreignField: '_id', as: 'serviceInfo' } },
      { $unwind: '$serviceInfo' },
      {
        $group: {
          _id: '$service',
          serviceName: { $first: '$serviceInfo.name' },
          averageWaitMinutes: {
            $avg: {
              $cond: [
                { $and: [{ $ne: ['$calledAt', null] }, { $ne: ['$createdAt', null] }] },
                { $divide: [{ $subtract: ['$calledAt', '$createdAt'] }, 60000] },
                null
              ]
            }
          },
          averageServiceMinutes: {
            $avg: {
              $cond: [
                { $and: [{ $ne: ['$startedAt', null] }, { $ne: ['$completedAt', null] }] },
                { $divide: [{ $subtract: ['$completedAt', '$startedAt'] }, 60000] },
                null
              ]
            }
          },
          tokens: { $sum: 1 }
        }
      },
      { $project: { _id: 0, serviceId: '$_id', serviceName: 1, averageWaitMinutes: { $round: ['$averageWaitMinutes', 1] }, averageServiceMinutes: { $round: ['$averageServiceMinutes', 1] }, tokens: 1 } },
      { $sort: { tokens: -1 } }
    ]),
    QueueToken.aggregate([
      { $match: tokenMatch },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]),
    Appointment.aggregate([
      { $match: appointmentMatch },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]),
    QueueToken.aggregate([
      { $match: tokenMatch },
      { $group: { _id: '$service', count: { $sum: 1 } } },
      { $lookup: { from: 'services', localField: '_id', foreignField: '_id', as: 'serviceInfo' } },
      { $unwind: '$serviceInfo' },
      { $project: { _id: 0, serviceId: '$_id', name: '$serviceInfo.name', count: 1 } },
      { $sort: { count: -1 } },
      { $limit: 8 }
    ]),
    Appointment.aggregate([
      { $match: appointmentMatch },
      { $group: { _id: '$service', count: { $sum: 1 } } },
      { $lookup: { from: 'services', localField: '_id', foreignField: '_id', as: 'serviceInfo' } },
      { $unwind: '$serviceInfo' },
      { $project: { _id: 0, serviceId: '$_id', name: '$serviceInfo.name', count: 1 } }
    ]),
    QueueToken.aggregate([
      { $match: { ...tokenMatch, status: 'completed', handledBy: { $ne: null }, completedAt: { $gte: range.start, $lt: range.end } } },
      { $lookup: { from: 'users', localField: 'handledBy', foreignField: '_id', as: 'staffInfo' } },
      { $unwind: '$staffInfo' },
      { $group: { _id: '$handledBy', staffName: { $first: '$staffInfo.name' }, completed: { $sum: 1 }, averageServiceMinutes: { $avg: { $divide: [{ $subtract: ['$completedAt', '$startedAt'] }, 60000] } } } },
      { $project: { _id: 0, staffId: '$_id', staffName: 1, completed: 1, averageServiceMinutes: { $round: ['$averageServiceMinutes', 1] } } },
      { $sort: { completed: -1 } }
    ])
  ]);

  const statusCount = (items, ...statuses) => items.filter((item) => statuses.includes(item._id)).reduce((sum, item) => sum + item.count, 0);
  const noShows = statusCount(queueCounts, 'no_show') + statusCount(appointmentCounts, 'no_show');
  const totalVisits = queueCounts.reduce((sum, item) => sum + item.count, 0) + appointmentCounts.reduce((sum, item) => sum + item.count, 0);
  const bookingMix = [
    { name: 'Walk-ins', count: queueCounts.reduce((sum, item) => sum + item.count, 0) },
    { name: 'Appointments', count: appointmentCounts.reduce((sum, item) => sum + item.count, 0) }
  ];
  const serviceVisits = new Map();
  for (const service of [...queueBusiestServices, ...appointmentBusiestServices]) {
    const key = service.serviceId.toString();
    const current = serviceVisits.get(key) || { serviceId: service.serviceId, name: service.name, count: 0 };
    current.count += service.count;
    serviceVisits.set(key, current);
  }
  const busiestServices = [...serviceVisits.values()].sort((first, second) => second.count - first.count).slice(0, 8);
  const averageWait = serviceMetrics.length
    ? Math.round(serviceMetrics.reduce((sum, item) => sum + (item.averageWaitMinutes || 0), 0) / serviceMetrics.length)
    : 0;
  const peak = peakHours.reduce((best, item) => item.count > (best?.count || 0) ? item : best, null);
  const insight = peak
    ? `Peak hour is ${peak.label}; average wait is ${averageWait} min across completed services.`
    : 'No queue activity was recorded in this date range yet.';

  const data = {
    range: { from: range.startDate, to: range.endDate },
    dailyTokens,
    peakHours,
    serviceMetrics,
    noShowRate: { noShows, total: totalVisits, rate: totalVisits ? Number(((noShows / totalVisits) * 100).toFixed(1)) : 0 },
    busiestServices,
    bookingMix,
    staffPerformance,
    insight
  };

  if (includePlatform) {
    const [organizationsByStatus, organizationGrowth, audit] = await Promise.all([
      Organization.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }, { $project: { _id: 0, status: '$_id', count: 1 } }, { $sort: { status: 1 } }]),
      Organization.aggregate([
        { $match: { createdAt: { $gte: range.start, $lt: range.end } } },
        { $group: { _id: { $dateTrunc: { date: '$createdAt', unit: 'week', startOfWeek: 'Monday' } }, count: { $sum: 1 } } },
        { $project: { _id: 0, week: { $dateToString: { format: '%Y-%m-%d', date: '$_id' } }, count: 1 } },
        { $sort: { week: 1 } }
      ]),
      AuditLog.find({ createdAt: { $gte: range.start, $lt: range.end } }).populate('actor', 'name').sort({ createdAt: -1 }).limit(20).lean()
    ]);
    data.organizationsByStatus = organizationsByStatus;
    data.organizationGrowth = organizationGrowth;
    data.audit = audit;
  }

  return data;
};

const csvCell = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
const toCsv = (data) => {
  const rows = [['section', 'label', 'value']];
  data.dailyTokens.forEach((item) => rows.push(['tokens_served_per_day', item.date, item.count]));
  data.peakHours.forEach((item) => rows.push(['peak_hour', item.label, item.count]));
  data.serviceMetrics.forEach((item) => rows.push(['service_metric', item.serviceName, `wait=${item.averageWaitMinutes};service=${item.averageServiceMinutes};tokens=${item.tokens}`]));
  data.busiestServices.forEach((item) => rows.push(['busiest_service', item.name, item.count]));
  data.bookingMix.forEach((item) => rows.push(['booking_mix', item.name, item.count]));
  data.staffPerformance.forEach((item) => rows.push(['staff_performance', item.staffName, `completed=${item.completed};avg_service=${item.averageServiceMinutes}`]));
  data.organizationsByStatus?.forEach((item) => rows.push(['organizations_by_status', item.status, item.count]));
  data.organizationGrowth?.forEach((item) => rows.push(['organization_growth_per_week', item.week, item.count]));
  rows.push(['no_show_rate', 'percent', data.noShowRate.rate]);
  rows.push(['insight', 'summary', data.insight]);
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
};

const sendAnalytics = (includePlatform = false, csv = false) => async (req, res, next) => {
  try {
    const range = getDateRange(req.query);
    const organizationId = includePlatform ? null : req.user.organization;
    if (!includePlatform && !organizationId) { res.status(400); throw new Error('Organization membership is required'); }
    const analytics = await summarizeOrganizationAnalytics(organizationId, range, includePlatform);
    if (csv) {
      res.set('Content-Type', 'text/csv; charset=utf-8');
      res.set('Content-Disposition', `attachment; filename="smartq-analytics-${range.startDate}-to-${range.endDate}.csv"`);
      res.send(toCsv(analytics));
      return;
    }
    res.json({ success: true, data: analytics });
  } catch (error) { next(error); }
};

export const superAdminReports = async (req, res, next) => {
  try {
    const [organizations, pending, services, todayTokens, todayAppointments, audit] = await Promise.all([
      Organization.countDocuments(),
      Organization.countDocuments({ status: 'pending' }),
      Service.countDocuments(),
      QueueToken.countDocuments({ date: today() }),
      Appointment.countDocuments({ date: today() }),
      AuditLog.find().populate('actor', 'name').sort({ createdAt: -1 }).limit(8)
    ]);
    res.json({ success: true, data: { organizations, pending, services, todayTokens, todayAppointments, audit } });
  } catch (error) { next(error); }
};

export const publicLandingSummary = async (req, res, next) => {
  try {
    const organizations = await Organization.find({ status: 'approved' }).select('_id').lean();
    const organizationIds = organizations.map((organization) => organization._id);
    const [services, tokensServedToday] = await Promise.all([
      Service.countDocuments({ organization: { $in: organizationIds }, isActive: true }),
      QueueToken.countDocuments({ date: today(), status: 'completed' })
    ]);
    res.json({
      success: true,
      data: { organizations: organizations.length, services, tokensServedToday }
    });
  } catch (error) { next(error); }
};

export const organizationReports = async (req, res, next) => {
  try {
    const organizationId = req.user.organization;
    if (!organizationId) { res.status(400); throw new Error('Organization membership is required'); }
    const [services, waiting, completed, appointments, noShows] = await Promise.all([
      Service.countDocuments({ organization: organizationId }),
      QueueToken.countDocuments({ organization: organizationId, status: 'waiting' }),
      QueueToken.countDocuments({ organization: organizationId, status: 'completed' }),
      Appointment.countDocuments({ organization: organizationId }),
      Appointment.countDocuments({ organization: organizationId, status: 'no_show' })
    ]);
    const dailyTokens = await QueueToken.aggregate([
      { $match: { organization: organizationId } },
      { $group: { _id: '$date', count: { $sum: 1 } } },
      { $sort: { _id: -1 } },
      { $limit: 7 }
    ]);
    res.json({ success: true, data: { services, waiting, completed, appointments, noShows, dailyTokens } });
  } catch (error) { next(error); }
};

export const organizationAnalytics = sendAnalytics(false);
export const organizationAnalyticsCsv = sendAnalytics(false, true);
export const superAdminAnalytics = sendAnalytics(true);
export const superAdminAnalyticsCsv = sendAnalytics(true, true);

export const listAuditLogs = async (req, res, next) => {
  try {
    const range = getDateRange(req.query);
    const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 25, 1), 100);
    const filter = { createdAt: { $gte: range.start, $lt: range.end } };
    if (req.query.action) filter.action = String(req.query.action).slice(0, 100);
    if (req.query.entityType) filter.entityType = String(req.query.entityType).slice(0, 100);
    if (req.query.organization && req.query.organization !== 'all') filter.organization = req.query.organization;
    const [data, total] = await Promise.all([
      AuditLog.find(filter).populate('actor', 'name email').populate('organization', 'name').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      AuditLog.countDocuments(filter)
    ]);
    res.json({ success: true, data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
};
