import Notification from '../models/Notification.js';

const notifyUser = async ({ io, user, title, message, type = 'system' }) => {
  const notification = await Notification.create({ user, title, message, type });
  io?.to(`user:${user}`).emit('notification:new', notification);
  return notification;
};

export default notifyUser;
