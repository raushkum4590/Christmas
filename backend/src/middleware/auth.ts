import type { NextFunction, Request, Response } from 'express';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { eq } from 'drizzle-orm';
import { env } from '../config/env.js';
import { db } from '../db/index.js';
import { users } from '../db/schema.js';
import { forbidden, unauthorized } from '../utils/http-error.js';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: 'admin' | 'viewer';
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

interface TokenPayload {
  sub: string;
}

export function signSession(res: Response, userId: number): void {
  const token = jwt.sign({ sub: String(userId) } satisfies TokenPayload, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as SignOptions['expiresIn'],
  });
  res.cookie(env.cookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProd,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export function clearSession(res: Response): void {
  res.clearCookie(env.cookieName, { path: '/' });
}

function readToken(req: Request): string | null {
  const cookie = req.cookies?.[env.cookieName] as string | undefined;
  if (cookie) return cookie;
  const header = req.headers.authorization;
  return header?.startsWith('Bearer ') ? header.slice(7) : null;
}

/** Verifies the session token and loads the current user from the database (so role changes / deletions apply immediately). */
export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const token = readToken(req);
  if (!token) throw unauthorized();

  let payload: TokenPayload;
  try {
    payload = jwt.verify(token, env.jwtSecret) as TokenPayload;
  } catch {
    throw unauthorized('Your session has expired. Please sign in again.');
  }

  const [user] = await db
    .select({ id: users.id, name: users.name, email: users.email, role: users.role })
    .from(users)
    .where(eq(users.id, Number(payload.sub)))
    .limit(1);
  if (!user) throw unauthorized();

  req.user = user;
  next();
}

/** Administrative operations (create / edit / delete / sync) require the admin role. */
export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (req.user?.role !== 'admin') throw forbidden('Only administrators can make changes.');
  next();
}
