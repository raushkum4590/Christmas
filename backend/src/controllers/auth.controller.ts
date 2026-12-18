import type { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { and, asc, count, eq, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.js';
import { users } from '../db/schema.js';
import { clearSession, signSession } from '../middleware/auth.js';
import { badRequest, conflict, notFound, unauthorized } from '../utils/http-error.js';
import { idParam, parse } from '../utils/validate.js';

const password = z.string().min(8, 'Password must be at least 8 characters').max(128);
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser-not-a-real-password', 12);

export async function login(req: Request, res: Response) {
  const body = parse(
    z.object({ email: z.string().trim().toLowerCase().email('Enter a valid email'), password: z.string().min(1, 'Password is required') }),
    req.body,
  );
  const [user] = await db.select().from(users).where(eq(users.email, body.email)).limit(1);
  // Always run a hash comparison so response timing does not reveal whether the email exists.
  const ok = await bcrypt.compare(body.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) throw unauthorized('Incorrect email or password.');

  signSession(res, user.id);
  res.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
}

export function logout(_req: Request, res: Response) {
  clearSession(res);
  res.json({ ok: true });
}

export function me(req: Request, res: Response) {
  res.json({ user: req.user });
}

export async function changePassword(req: Request, res: Response) {
  const body = parse(z.object({ currentPassword: z.string().min(1, 'Current password is required'), newPassword: password }), req.body);
  const [user] = await db.select().from(users).where(eq(users.id, req.user!.id));
  if (!user || !(await bcrypt.compare(body.currentPassword, user.passwordHash))) {
    throw badRequest('Current password is incorrect.', { currentPassword: 'Current password is incorrect.' });
  }
  await db.update(users).set({ passwordHash: await bcrypt.hash(body.newPassword, 12) }).where(eq(users.id, user.id));
  res.json({ ok: true });
}

// ---- User management (admin only) ----

const userSelect = { id: users.id, name: users.name, email: users.email, role: users.role, createdAt: users.createdAt };

export async function listUsers(_req: Request, res: Response) {
  res.json(await db.select(userSelect).from(users).orderBy(asc(users.name)));
}

export async function createUser(req: Request, res: Response) {
  const body = parse(
    z.object({
      name: z.string().trim().min(1, 'Name is required').max(120),
      email: z.string().trim().toLowerCase().email('Enter a valid email'),
      password,
      role: z.enum(['admin', 'viewer']),
    }),
    req.body,
  );
  const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.email, body.email));
  if (exists) throw conflict('A user with this email already exists.');
  const [user] = await db
    .insert(users)
    .values({ name: body.name, email: body.email, role: body.role, passwordHash: await bcrypt.hash(body.password, 12) })
    .returning(userSelect);
  res.status(201).json(user);
}

async function adminCountExcluding(id: number) {
  const [row] = await db.select({ n: count() }).from(users).where(and(eq(users.role, 'admin'), ne(users.id, id)));
  return row?.n ?? 0;
}

export async function updateUser(req: Request, res: Response) {
  const { id } = parse(idParam, req.params);
  const body = parse(
    z.object({
      name: z.string().trim().min(1).max(120).optional(),
      role: z.enum(['admin', 'viewer']).optional(),
      password: password.optional().or(z.literal('').transform(() => undefined)),
    }),
    req.body,
  );
  const [target] = await db.select().from(users).where(eq(users.id, id));
  if (!target) throw notFound('User');
  if (target.role === 'admin' && body.role === 'viewer' && (await adminCountExcluding(id)) === 0) {
    throw badRequest('At least one administrator is required.');
  }
  const [user] = await db
    .update(users)
    .set({
      ...(body.name ? { name: body.name } : {}),
      ...(body.role ? { role: body.role } : {}),
      ...(body.password ? { passwordHash: await bcrypt.hash(body.password, 12) } : {}),
    })
    .where(eq(users.id, id))
    .returning(userSelect);
  res.json(user);
}

export async function deleteUser(req: Request, res: Response) {
  const { id } = parse(idParam, req.params);
  if (id === req.user!.id) throw badRequest('You cannot delete your own account.');
  const [target] = await db.select().from(users).where(eq(users.id, id));
  if (!target) throw notFound('User');
  if (target.role === 'admin' && (await adminCountExcluding(id)) === 0) throw badRequest('At least one administrator is required.');
  await db.delete(users).where(eq(users.id, id));
  res.json({ ok: true });
}

/** True when no user exists yet - used by the login page to hint at running the seed script. */
export async function setupStatus(_req: Request, res: Response) {
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(users);
  res.json({ hasUsers: (row?.n ?? 0) > 0 });
}
