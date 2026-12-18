import cron from 'node-cron';
import Appointment from '../models/Appointment.js';
import notifyUser from '../utils/notifyUser.js';
import { sendAppointmentReminder } from '../services/notificationProviders.js';

export const startAppointmentReminderJob = (io) => {
  let running = false;
  return cron.schedule('*/5 * * * *', async () => {
    if (running) return;
    running = true;
    try {
      const now = new Date();
      const cutoff = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      const today = now.toISOString().slice(0, 10);
      const appointments = await Appointment.find({
        status: 'booked',
        reminderSent: false,
        date: { $gte: today }
      }).populate('customer', 'name email').populate('service', 'name');

      for (const appointment of appointments) {
        const scheduledAt = new Date(`${appointment.date}T${appointment.startTime}:00.000Z`);
        if (scheduledAt < now || scheduledAt > cutoff) continue;
        try {
          await sendAppointmentReminder(appointment, appointment.customer, appointment.service);
        } catch (error) {
          console.error(`Appointment email reminder failed for ${appointment._id}: ${error.message}`);
        }
        await notifyUser({
          io,
          user: appointment.customer._id,
          title: 'Appointment reminder',
          message: `${appointment.service.name} is scheduled for ${appointment.date} at ${appointment.startTime}.`,
          type: 'appointment'
        });
        await Appointment.updateOne({ _id: appointment._id, reminderSent: false }, { $set: { reminderSent: true } });
      }
    } catch (error) {
      console.error(`Appointment reminder job failed: ${error.message}`);
    } finally {
      running = false;
    }
  }, { timezone: process.env.APP_TIMEZONE || 'UTC' });
};
