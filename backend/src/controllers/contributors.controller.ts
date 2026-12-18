import type { Request, Response } from 'express';
import { count, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.js';
import { contributions, contributors } from '../db/schema.js';
import { listContributions, listContributors } from '../services/data.service.js';
import { scheduleAutoSync } from '../services/sheets.service.js';
import { conflict, notFound } from '../utils/http-error.js';
import { idParam, optionalQueryString, optionalText, parse, requiredText } from '../utils/validate.js';

const contributorBody = z.object({
  name: requiredText(150, 'Name'),
  phone: optionalText(30),
});

export async function list(req: Request, res: Response) {
  const { search } = parse(z.object({ search: optionalQueryString }), req.query);
  res.json(await listContributors(search));
}

/** A contributor with their full individual contribution history. */
export async function getOne(req: Request, res: Response) {
  const { id } = parse(idParam, req.params);
  const all = await listContributors();
  const contributor = all.find((c) => c.id === id);
  if (!contributor) throw notFound('Contributor');
  res.json({ ...contributor, history: await listContributions({ contributorId: id }) });
}

export async function create(req: Request, res: Response) {
  const body = parse(contributorBody, req.body);
  const [row] = await db.insert(contributors).values({ name: body.name, phone: body.phone ?? null }).returning();
  scheduleAutoSync();
  res.status(201).json({ ...row, totalContributed: 0, contributionCount: 0, lastContributionDate: null });
}

export async function update(req: Request, res: Response) {
  const { id } = parse(idParam, req.params);
  const body = parse(contributorBody, req.body);
  const [row] = await db
    .update(contributors)
    .set({ name: body.name, phone: body.phone ?? null })
    .where(eq(contributors.id, id))
    .returning();
  if (!row) throw notFound('Contributor');
  scheduleAutoSync();
  res.json(row);
}

export async function remove(req: Request, res: Response) {
  const { id } = parse(idParam, req.params);
  const [linked] = await db.select({ n: count() }).from(contributions).where(eq(contributions.contributorId, id));
  if ((linked?.n ?? 0) > 0) {
    throw conflict('This contributor has contribution records. Delete those contributions first.');
  }
  const deleted = await db.delete(contributors).where(eq(contributors.id, id)).returning({ id: contributors.id });
  if (!deleted.length) throw notFound('Contributor');
  scheduleAutoSync();
  res.json({ ok: true });
}
