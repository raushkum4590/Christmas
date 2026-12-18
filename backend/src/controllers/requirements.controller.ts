import type { Request, Response } from 'express';
import { count, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.js';
import { contributionRequirements, contributions } from '../db/schema.js';
import { listRequirements } from '../services/data.service.js';
import { scheduleAutoSync } from '../services/sheets.service.js';
import { conflict, notFound } from '../utils/http-error.js';
import { idParam, nonNegativeMoney, optionalText, parse, requiredText } from '../utils/validate.js';

const requirementBody = z.object({
  title: requiredText(200, 'Title'),
  description: optionalText(2000),
  // Optional: a blank target is stored as 0 ("no target").
  targetAmount: z.preprocess((v) => (v === '' || v === null || v === undefined ? 0 : v), nonNegativeMoney),
});

export async function list(_req: Request, res: Response) {
  res.json(await listRequirements());
}

export async function getOne(req: Request, res: Response) {
  const { id } = parse(idParam, req.params);
  const [item] = await listRequirements(id);
  if (!item) throw notFound('Contribution requirement');
  res.json(item);
}

export async function create(req: Request, res: Response) {
  const body = parse(requirementBody, req.body);
  const [row] = await db
    .insert(contributionRequirements)
    .values({ title: body.title, description: body.description ?? null, targetAmount: body.targetAmount })
    .returning();
  scheduleAutoSync();
  const [item] = await listRequirements(row!.id);
  res.status(201).json(item);
}

export async function update(req: Request, res: Response) {
  const { id } = parse(idParam, req.params);
  const body = parse(requirementBody, req.body);
  const [row] = await db
    .update(contributionRequirements)
    .set({ title: body.title, description: body.description ?? null, targetAmount: body.targetAmount })
    .where(eq(contributionRequirements.id, id))
    .returning();
  if (!row) throw notFound('Contribution requirement');
  scheduleAutoSync();
  const [item] = await listRequirements(id);
  res.json(item);
}

/**
 * Deleting a requirement that already has contributions would silently erase money records,
 * so it is refused unless the caller confirms with ?force=true (the UI asks first).
 */
export async function remove(req: Request, res: Response) {
  const { id } = parse(idParam, req.params);
  const force = req.query['force'] === 'true';

  await db.transaction(async (tx) => {
    const [existing] = await tx.select({ id: contributionRequirements.id }).from(contributionRequirements).where(eq(contributionRequirements.id, id));
    if (!existing) throw notFound('Contribution requirement');

    const [linked] = await tx.select({ n: count() }).from(contributions).where(eq(contributions.requirementId, id));
    const n = linked?.n ?? 0;
    if (n > 0 && !force) {
      throw conflict(`This requirement has ${n} contribution${n === 1 ? '' : 's'}. Confirm to delete them as well.`);
    }
    if (n > 0) await tx.delete(contributions).where(eq(contributions.requirementId, id));
    await tx.delete(contributionRequirements).where(eq(contributionRequirements.id, id));
  });

  scheduleAutoSync();
  res.json({ ok: true });
}
