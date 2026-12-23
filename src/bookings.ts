import { Router } from "express";
import { z } from "zod";
import prisma from "./db";
import { verifyToken, allow } from "./middleware";
import { id } from "./turfs";

const router = Router();
router.use(verifyToken);

const slot = z.object({
  date: z.iso.date(),
  hour: z.number().int().min(6).max(22),
});
const isPast = (date: string, hour: number) =>
  new Date(`${date}T${String(hour).padStart(2, "0")}:00:00+06:00`) < new Date();

// 15 minute-e pay na korle slot chere dey
const release = () =>
  prisma.booking.updateMany({
    where: {
      status: "PENDING",
      createdAt: { lt: new Date(Date.now() - 15 * 60000) },
    },
    data: { status: "CANCELLED", slotKey: null },
  });

const scope = (u: { id: number; role: string }) =>
  u.role === "admin"
    ? {}
    : u.role === "owner"
      ? { turf: { ownerId: u.id } }
      : { userId: u.id };

router.get("/", async (req, res) => {
  await release();
  res.json(
    await prisma.booking.findMany({
      where: scope(req.user!),
      orderBy: { createdAt: "desc" },
      include: {
        turf: { select: { name: true } },
        user: { select: { name: true } },
      },
    }),
  );
});

router.get("/stats", async (req, res) => {
  const rows = await prisma.booking.groupBy({
    by: ["status"],
    where: scope(req.user!),
    _count: true,
  });
  const money = await prisma.booking.aggregate({
    where: { ...scope(req.user!), paymentStatus: "PAID" },
    _sum: { amount: true },
  });
  res.json({
    rows: rows.map((r) => ({ status: r.status, count: r._count })),
    total: money._sum.amount ?? 0,
  });
});

router.post("/", allow("player"), async (req, res) => {
  const { turfId, date, hour } = slot.extend({ turfId: id }).parse(req.body);
  if (isPast(date, hour))
    return res.status(400).json({ message: "This time has passed" });
  const turf = await prisma.turf.findUnique({ where: { id: turfId } });
  if (!turf) return res.status(404).json({ message: "Turf not found" });
  await release();
  // slotKey unique, tai eki somoye duijon book korle ekjon-i pabe
  res.status(201).json(
    await prisma.booking.create({
      data: {
        turfId,
        date,
        hour,
        amount: turf.price,
        userId: req.user!.id,
        slotKey: `${turfId}-${date}-${hour}`,
      },
    }),
  );
});

router.put("/:id", allow("player"), async (req, res) => {
  const { date, hour } = slot.parse(req.body);
  if (isPast(date, hour))
    return res.status(400).json({ message: "This time has passed" });
  await release();
  const where = {
    id: id.parse(req.params.id),
    userId: req.user!.id,
    status: "PENDING" as const,
    tranId: null,
  };
  const b = await prisma.booking.findFirst({ where });
  if (!b)
    return res
      .status(409)
      .json({ message: "Only unpaid bookings can be changed" });
  res.json(
    await prisma.booking.update({
      where: { id: b.id, status: "PENDING" },
      data: { date, hour, slotKey: `${b.turfId}-${date}-${hour}` },
    }),
  );
});

router.delete("/:id", allow("player"), async (req, res) => {
  // payment shuru hoyeche emon booking delete hobe na, record lagbe
  const r = await prisma.booking.deleteMany({
    where: { id: id.parse(req.params.id), userId: req.user!.id, tranId: null },
  });
  r.count
    ? res.json({ ok: true })
    : res.status(409).json({ message: "Cannot delete this booking" });
});

router.patch("/:id/status", allow("owner"), async (req, res) => {
  const { status } = z
    .object({ status: z.enum(["APPROVED", "COMPLETED", "CANCELLED"]) })
    .parse(req.body);
  if (status === "COMPLETED") {
    const b = await prisma.booking.findFirst({
      where: { id: id.parse(req.params.id), turf: { ownerId: req.user!.id } },
    });
    if (b && !isPast(b.date, b.hour))
      return res
        .status(409)
        .json({ message: "The slot time has not passed yet" });
  }
  const from = {
    APPROVED: ["PAID"],
    COMPLETED: ["APPROVED"],
    CANCELLED: ["PAID", "APPROVED"],
  } as const;
  const r = await prisma.booking.updateMany({
    where: {
      id: id.parse(req.params.id),
      turf: { ownerId: req.user!.id },
      status: { in: [...from[status]] },
    },
    data:
      status === "CANCELLED"
        ? { status, slotKey: null, paymentStatus: "REFUND_DUE" }
        : { status },
  });
  r.count
    ? res.json({ ok: true })
    : res.status(409).json({ message: "This status change is not allowed" });
});

export default router;
