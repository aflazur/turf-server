import bcrypt from 'bcryptjs';
import prisma from './db';

export const demoEmails = ['player@demo.com', 'owner@demo.com', 'admin@demo.com'];

// server start hole demo account gula thik obosthay niye ashe
export async function seedDemo() {
  const password = await bcrypt.hash('demo1234', 10);
  for (const role of ['player', 'owner', 'admin'] as const) {
    const data = { name: `Demo ${role}`, role, password, blocked: false };
    const email = `${role}@demo.com`;
    const user = await prisma.user.upsert({ where: { email }, update: data, create: { ...data, email } });
    if (role === 'owner' && !(await prisma.turf.findFirst({ where: { ownerId: user.id } }))) {
      await prisma.turf.create({ data: { name: 'Demo Arena', area: 'Mirpur', price: 1200, details: 'Sample turf for testing', ownerId: user.id } });
    }
  }
}
