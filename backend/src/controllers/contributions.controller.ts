import type { Request, Response } from 'express';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, type Tx } from '../db/index.js';
import { contributionRequirements, contributions, contributors } from '../db/schema.js';
import { getContribution, listContributions } from '../services/data.service.js';
import { scheduleAutoSync } from '../services/sheets.service.js';
import { badRequest, notFound } from '../utils/http-error.js';
import {
  idParam,
  isoDate,
  optionalIsoDate,
  optionalQueryId,
  optionalQueryString,
  optionalText,
  parse,
  paymentMethod,
  positiveMoney,
} from '../utils/validate.js';

/**
 * A contribution references an existing contributor by id, or names a new one.
 * When only a name is given, an existing contributor with the same name and phone is reused
 * so "one person contributing multiple times" stays linked to a single history.
 */
const contributionBody = z
  .object({
    requirementId: z.coerce.number({ error: 'Choose a contribution requirement' }).int().positive('Choose a contribution requirement'),
    contributorId: z.preprocess((v) => (v === '' || v === null ? undefined : v), z.coerce.number().int().positive().optional()),
    contributorName: optionalText(150),
    contributorPhone: optionalText(30),
    amount: positiveMoney,
    paymentMethod,
    contributionDate: isoDate,
    notes: optionalText(1000),
  })
  .refine((b) => b.contributorId || b.contributorName, {
    message: 'Contributor name is required',
    path: ['contributorName'],
  });

type ContributionBody = z.infer<typeof contributionBody>;

async function resolveContributor(tx: Tx, body: ContributionBody): Promise<number> {
  if (body.contributorId) {
    const [c] = await tx.select({ id: contributors.id }).from(contributors).where(eq(contributors.id, body.contributorId));
    if (!c) throw badRequest('Selected contributor no longer exists.', { contributorId: 'Contributor not found' });
    return c.id;
  }
  const name = body.contributorName!.trim();
  const phone = body.contributorPhone?.trim() || null;
  const [existing] = await tx
    .select({ id: contributors.id })
    .from(contributors)
    .where(and(sql`lower(${contributors.name}) = lower(${name})`, phone ? eq(contributors.phone, phone) : isNull(contributors.phone)))
    .limit(1);
  if (existing) return existing.id;
  const [created] = await tx.insert(contributors).values({ name, phone }).returning({ id: contributors.id });
  return created!.id;
}

async function assertRequirement(tx: Tx, requirementId: number) {
  const [r] = await tx.select({ id: contributionRequirements.id }).from(contributionRequirements).where(eq(contributionRequirements.id, requirementId));
  if (!r) throw badRequest('Selected requirement no longer exists.', { requirementId: 'Requirement not found' });
}

export async function list(req: Request, res: Response) {
  const q = parse(
    z.object({
      requirementId: optionalQueryId,
      contributorId: optionalQueryId,
      from: optionalIsoDate,
      to: optionalIsoDate,
      search: optionalQueryString,
    }),
    req.query,
  );
  res.json(await listContributions(q));
}

export async function create(req: Request, res: Response) {
  const body = parse(contributionBody, req.body);
  const id = await db.transaction(async (tx) => {
    await assertRequirement(tx, body.requirementId);
    const contributorId = await resolveContributor(tx, body);
    const [row] = await tx
      .insert(contributions)
      .values({
        requirementId: body.requirementId,
        contributorId,
        amount: body.amount,
        paymentMethod: body.paymentMethod,
        contributionDate: body.contributionDate,
        notes: body.notes ?? null,
      })
      .returning({ id: contributions.id });
    return row!.id;
  });
  scheduleAutoSync();
  res.status(201).json(await getContribution(id));
}

export async function update(req: Request, res: Response) {
  const { id } = parse(idParam, req.params);
  const body = parse(contributionBody, req.body);
  await db.transaction(async (tx) => {
    const [existing] = await tx.select({ id: contributions.id }).from(contributions).where(eq(contributions.id, id));
    if (!existing) throw notFound('Contribution');
    await assertRequirement(tx, body.requirementId);
    const contributorId = await resolveContributor(tx, body);
    await tx
      .update(contributions)
      .set({
        requirementId: body.requirementId,
        contributorId,
        amount: body.amount,
        paymentMethod: body.paymentMethod,
        contributionDate: body.contributionDate,
        notes: body.notes ?? null,
      })
      .where(eq(contributions.id, id));
  });
  scheduleAutoSync();
  res.json(await getContribution(id));
}

export async function remove(req: Request, res: Response) {
  const { id } = parse(idParam, req.params);
  const deleted = await db.delete(contributions).where(eq(contributions.id, id)).returning({ id: contributions.id });
  if (!deleted.length) throw notFound('Contribution');
  scheduleAutoSync();
  res.json({ ok: true });
}
