import { Router } from 'express';
import { z } from 'zod';
import prisma from './db';
import { verifyToken, allow } from './middleware';

const router = Router();
const body = z.object({
  name: z.string().trim().min(3), area: z.string().trim().min(2),
  price: z.coerce.number().int().min(100).max(100000), details: z.string().trim().min(5),
});
export const id = z.coerce.number().int().positive();

router.get('/', async (req, res) => {
  const q = z.object({
    search: z.string().default(''), area: z.string().default(''),
    sort: z.enum(['new', 'low', 'high']).default('new'), page: id.default(1),
  }).parse(req.query);
  const where = {
    name: { contains: q.search, mode: 'insensitive' as const },
    area: { contains: q.area, mode: 'insensitive' as const },
  };
  const orderBy = q.sort === 'new' ? { createdAt: 'desc' as const } : { price: q.sort === 'low' ? 'asc' as const : 'desc' as const };
  const [items, total] = await Promise.all([
    prisma.turf.findMany({ where, orderBy, skip: (q.page - 1) * 6, take: 6 }),
    prisma.turf.count({ where }),
  ]);
  res.json({ items, pages: Math.max(1, Math.ceil(total / 6)) });
});

router.get('/mine', verifyToken, allow('owner'), async (req, res) =>
  res.json(await prisma.turf.findMany({ where: { ownerId: req.user!.id } })));

router.get('/:id', async (req, res) => {
  const turfId = id.parse(req.params.id);
  const turf = await prisma.turf.findUnique({ where: { id: turfId } });
  if (!turf) return res.status(404).json({ message: 'Turf not found' });
  const taken = await prisma.booking.findMany({
    where: { turfId, date: String(req.query.date ?? ''), slotKey: { not: null },
      OR: [{ status: { not: 'PENDING' } }, { createdAt: { gt: new Date(Date.now() - 15 * 60000) } }] },
    select: { hour: true },
  });
  res.json({ ...turf, taken: taken.map((b) => b.hour) });
});

router.post('/', verifyToken, allow('owner'), async (req, res) =>
  res.status(201).json(await prisma.turf.create({ data: { ...body.parse(req.body), ownerId: req.user!.id } })));

// where-e ownerId thakay onner turf edit/delete kora jay na
router.put('/:id', verifyToken, allow('owner'), async (req, res) =>
  res.json(await prisma.turf.update({ where: { id: id.parse(req.params.id), ownerId: req.user!.id }, data: body.parse(req.body) })));

router.delete('/:id', verifyToken, allow('owner'), async (req, res) => {
  await prisma.turf.delete({ where: { id: id.parse(req.params.id), ownerId: req.user!.id } });
  res.json({ ok: true });
});

export default router;
