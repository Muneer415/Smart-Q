import Notification from '../models/Notification.js';
import pagination from '../utils/pagination.js';

export const listMyNotifications = async (req, res, next) => {
  try {
    const filter = { user: req.user._id };
    const { page, limit, skip } = pagination(req.query, { defaultLimit: 25 });
    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
      Notification.countDocuments(filter),
      Notification.countDocuments({ ...filter, read: false })
    ]);
    res.json({ success: true, data: notifications, unreadCount, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
};

export const markNotificationRead = async (req, res, next) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      { $set: { read: true } },
      { returnDocument: 'after' }
    );
    if (!notification) { res.status(404); throw new Error('Notification not found'); }
    res.json({ success: true, data: notification });
  } catch (error) { next(error); }
};
