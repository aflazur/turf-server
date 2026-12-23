import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { OAuth2Client, TokenPayload } from 'google-auth-library';
import prisma from './db';
import { verifyToken } from './middleware';

const router = Router();

const google = new OAuth2Client();

function sendToken(res: Response, user: { id: number; name: string; email: string; role: string; blocked: boolean }) {
  if (user.blocked) return res.status(403).json({ message: 'Account blocked' });
  const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET!, { expiresIn: '7d' });
  res.cookie('token', token, {
    httpOnly: true, sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  res.json({ name: user.name, email: user.email, role: user.role });
}

router.post('/register', async (req, res) => {
  const { name, email, password, role } = req.body;
  if (typeof name !== 'string' || !name.trim() || typeof email !== 'string' ||
      !/^\S+@\S+\.\S+$/.test(email) || typeof password !== 'string' || password.length < 6)
    return res.status(400).json({ message: 'Name, valid email and 6+ character password required' });
  if (await prisma.user.findUnique({ where: { email: email.toLowerCase().trim() } }))
    return res.status(409).json({ message: 'Email already registered' });
  const user = await prisma.user.create({ data: {
    name: name.trim(), email: email.toLowerCase().trim(),
    password: await bcrypt.hash(password, 10),
    role: role === 'owner' ? 'owner' : 'player', // keu nije admin hote parbe na
  } });
  sendToken(res, user);
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  if (typeof email !== 'string' || typeof password !== 'string')
    return res.status(400).json({ message: 'Email and password required' });
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase().trim() } });
  if (!user?.password || !(await bcrypt.compare(password, user.password)))
    return res.status(401).json({ message: 'Wrong email or password' });
  sendToken(res, user);
});

router.post('/google', async (req, res) => {
  let p: TokenPayload | undefined;
  try {
    const ticket = await google.verifyIdToken({
      idToken: req.body.credential, audience: process.env.GOOGLE_CLIENT_ID,
    });
    p = ticket.getPayload();
  } catch {
    return res.status(401).json({ message: 'Google login failed' });
  }
  if (!p?.email || !p.email_verified) return res.status(401).json({ message: 'Email not verified' });
  const email = p.email.toLowerCase();
  const user = await prisma.user.upsert({ where: { email }, update: {}, create: { name: p.name || email, email } });
  sendToken(res, user);
});

router.get('/me', verifyToken, (req, res) => {
  const { name, email, role } = req.user!;
  res.json({ name, email, role });
});

router.post('/logout', (req, res) => res.clearCookie('token').json({ ok: true }));

export default router;
