import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import prisma from './db';

export type Role = 'player' | 'owner' | 'admin';
type AuthUser = { id: number; name: string; email: string; role: Role; blocked: boolean };

declare global {
  namespace Express {
    interface Request { user?: AuthUser }
  }
}

export async function verifyToken(req: Request, res: Response, next: NextFunction) {
  let id: number;
  try {
    ({ id } = jwt.verify(req.cookies.token, process.env.JWT_SECRET!) as { id: number });
  } catch {
    return res.status(401).json({ message: 'Please log in' });
  }
  // DB theke ani, jate block ba role change sathe sathe kaj kore
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || user.blocked) return res.status(403).json({ message: 'Access denied' });
  req.user = user;
  next();
}

export const allow = (...roles: Role[]) => (req: Request, res: Response, next: NextFunction) =>
  roles.includes(req.user!.role) ? next() : res.status(403).json({ message: 'Not allowed for your role' });

export const verifyAdmin = allow('admin');
