import dotenv from 'dotenv';
import app from './app.js';
import connectDB from './config/db.js';
import http from 'http';
import { Server } from 'socket.io';
import { configureSocketServer } from './realtime/socketServer.js';
import { startAppointmentReminderJob } from './jobs/appointmentReminders.js';

// Load Environment Variables
dotenv.config();

const PORT = process.env.PORT || 5000;
if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET must be set before starting SmartQ');
  process.exit(1);
}
const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    methods: ['GET', 'POST', 'PATCH']
  }
});

app.set('io', io);
configureSocketServer(io);

// Connect to MongoDB
connectDB().then(() => {
  startAppointmentReminderJob(io);
  // Start server after successful db connection
  httpServer.listen(PORT, () => {
    console.log(`Server is running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
  });
}).catch((err) => {
  console.error(`Database connection failed: ${err.message}`);
  process.exit(1);
});
