import 'dotenv/config';
import express, { ErrorRequestHandler } from 'express';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcryptjs';
import prisma from './db';
import { seedDemo } from './demo';
import authRoutes from './auth';
import adminRoutes from './admin';
import turfRoutes from './turfs';
import bookingRoutes from './bookings';
import paymentRoutes from './payment';
import { ZodError } from 'zod';

const app = express();
app.use(express.json(), cookieParser(), express.urlencoded({ extended: false }));
app.use('/api/turfs', turfRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/payment', paymentRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
const onError: ErrorRequestHandler = (err, req, res, next) => {
  if (err instanceof ZodError) return void res.status(400).json({ message: 'Invalid input: ' + err.issues[0].path.join('.') });
  const known: Record<string, string> = { P2002: 'This slot is already booked', P2003: 'It has bookings, cannot delete', P2025: 'Not found or not yours' };
  if (known[err.code]) return void res.status(409).json({ message: known[err.code] });
  console.error(err);
  res.status(err.status || 500).json({ message: 'Something went wrong' });
};
app.use(onError);

async function start() {
  await prisma.$connect();
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (ADMIN_EMAIL && ADMIN_PASSWORD && !(await prisma.user.findFirst({ where: { role: 'admin' } }))) {
    await prisma.user.create({ data: { name: 'Admin', email: ADMIN_EMAIL, role: 'admin',
      password: await bcrypt.hash(ADMIN_PASSWORD, 10) } });
  }
  if (process.env.DEMO_LOGIN === 'true') await seedDemo();
  app.listen(process.env.PORT || 5000, () => console.log('Server running'));
}
start();
