import { Router } from 'express';
import prisma from './db';
import { demoEmails } from './demo';
import { verifyToken, verifyAdmin, Role } from './middleware';

const router = Router();

router.use(verifyToken, verifyAdmin);

// password hash kokhono client-e pathabo na
const safe = { id: true, name: true, email: true, role: true, blocked: true };

router.get('/users', async (req, res) =>
  res.json(await prisma.user.findMany({ select: safe, orderBy: { createdAt: 'desc' } })));

router.get('/stats', async (req, res) =>
  res.json(await prisma.user.groupBy({ by: ['role'], _count: true })));

router.patch('/users/:id', async (req, res) => {
  const id = Number(req.params.id);
  const { role, blocked } = req.body;
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) return res.status(400).json({ message: 'Bad id' });
  if (req.user!.id === id) return res.status(400).json({ message: 'You cannot change yourself' });
  const data: { role?: Role; blocked?: boolean } = {};
  if (['player', 'owner', 'admin'].includes(role)) data.role = role;
  if (typeof blocked === 'boolean') data.blocked = blocked;
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) return res.status(404).json({ message: 'User not found' });
  if (demoEmails.includes(target.email)) return res.status(403).json({ message: 'Demo accounts cannot be changed' });
  res.json(await prisma.user.update({ where: { id }, data, select: safe }));
});

export default router;
