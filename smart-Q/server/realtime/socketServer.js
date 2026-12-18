import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import Service from '../models/Service.js';
import User from '../models/User.js';

const rejectSubscription = (socket, acknowledgement) => {
  const result = { success: false, message: 'Not authorized for these live updates' };
  socket.emit('subscription:error', result);
  if (typeof acknowledgement === 'function') acknowledgement(result);
};

export const configureSocketServer = (io) => {
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token || !process.env.JWT_SECRET) throw new Error('Missing socket credentials');
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('role organization branch isActive');
      if (!user?.isActive) throw new Error('Inactive socket user');
      socket.data.user = user;
      next();
    } catch {
      next(new Error('Authentication required'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`user:${socket.data.user._id}`);
    socket.on('join:service', async (serviceId, acknowledgement) => {
      try {
        if (!mongoose.isValidObjectId(serviceId)) {
          rejectSubscription(socket, acknowledgement);
          return;
        }
        const service = await Service.findById(serviceId).select('organization branch isActive');
        if (!service?.isActive) {
          rejectSubscription(socket, acknowledgement);
          return;
        }

        const { role, organization, branch } = socket.data.user;
        const belongsToOrganization = String(organization) === String(service.organization);
        const canJoin = role === 'customer' ||
          role === 'super_admin' ||
          (role === 'organization_admin' && belongsToOrganization) ||
          (role === 'staff' && belongsToOrganization && String(branch) === String(service.branch));
        if (!canJoin) {
          rejectSubscription(socket, acknowledgement);
          return;
        }

        await socket.join(`service:${service._id}`);
        if (typeof acknowledgement === 'function') acknowledgement({ success: true });
      } catch (error) {
        console.error(`Socket service subscription failed: ${error.message}`);
        rejectSubscription(socket, acknowledgement);
      }
    });

    socket.on('join:organization', (organizationId, acknowledgement) => {
      const { role, organization } = socket.data.user;
      if (!mongoose.isValidObjectId(organizationId) ||
        (role !== 'super_admin' && (role !== 'organization_admin' || String(organization) !== String(organizationId)))) {
        rejectSubscription(socket, acknowledgement);
        return;
      }

      socket.join(`organization:${organizationId}`);
      if (typeof acknowledgement === 'function') acknowledgement({ success: true });
    });
  });
};
