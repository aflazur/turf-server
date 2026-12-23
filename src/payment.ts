import { Router } from 'express';
import prisma from './db';
import { verifyToken, allow } from './middleware';
import { id } from './turfs';

const router = Router();
const base = 'https://sandbox.sslcommerz.com';
const store = () => ({ store_id: process.env.SSL_STORE_ID!, store_passwd: process.env.SSL_STORE_PASSWORD! });

router.post('/init/:id', verifyToken, allow('player'), async (req, res) => {
  const b = await prisma.booking.findFirst({
    where: { id: id.parse(req.params.id), userId: req.user!.id, status: 'PENDING',
      createdAt: { gt: new Date(Date.now() - 15 * 60000) } },
  });
  if (!b) return res.status(409).json({ message: 'Booking expired or already paid' });
  const tran_id = b.tranId ?? `TURF-${b.id}-${Date.now()}`;
  await prisma.booking.update({ where: { id: b.id }, data: { tranId: tran_id } });
  const url = `${process.env.SERVER_URL}/api/payment`;
  const r = await fetch(`${base}/gwprocess/v4/api.php`, {
    method: 'POST',
    body: new URLSearchParams({
      ...store(), tran_id, total_amount: String(b.amount), currency: 'BDT',
      success_url: `${url}/success`, fail_url: `${url}/fail`, cancel_url: `${url}/fail`, ipn_url: `${url}/ipn`,
      cus_name: req.user!.name, cus_email: req.user!.email, cus_add1: 'Dhaka', cus_city: 'Dhaka',
      cus_country: 'Bangladesh', cus_phone: '01700000000', shipping_method: 'NO',
      product_name: 'Turf slot', product_category: 'booking', product_profile: 'non-physical-goods',
    }),
  });
  const data = (await r.json()) as { GatewayPageURL?: string };
  data.GatewayPageURL ? res.json({ url: data.GatewayPageURL }) : res.status(502).json({ message: 'Payment could not start' });
});

// browser-er kotha bishwas na kore SSLCommerz theke verify kori
async function confirm(valId: string) {
  const q = new URLSearchParams({ ...store(), val_id: valId, format: 'json' });
  const v = (await (await fetch(`${base}/validator/api/validationserverAPI.php?${q}`)).json()) as
    { status: string; tran_id: string; currency_type: string; currency_amount: string };
  if (!['VALID', 'VALIDATED'].includes(v.status)) return;
  const b = await prisma.booking.findUnique({ where: { tranId: v.tran_id } });
  if (!b || v.currency_type !== 'BDT' || Number(v.currency_amount) !== b.amount) return;
  await prisma.booking.updateMany({ where: { id: b.id, status: 'PENDING' }, data: { status: 'PAID', paymentStatus: 'PAID' } });
  // deri-te payment ashle refund dite hobe
  await prisma.booking.updateMany({ where: { id: b.id, status: 'CANCELLED' }, data: { paymentStatus: 'REFUND_DUE' } });
}

router.post('/success', async (req, res) => {
  await confirm(String(req.body.val_id));
  res.redirect(303, `${process.env.CLIENT_URL}/dashboard`);
});
router.post('/ipn', async (req, res) => { await confirm(String(req.body.val_id)); res.send('OK'); });
router.post('/fail', (req, res) => res.redirect(303, `${process.env.CLIENT_URL}/dashboard`));

export default router;
