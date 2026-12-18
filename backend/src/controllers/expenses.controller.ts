import type { Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.js';
import { expenses } from '../db/schema.js';
import { deleteReceipt, receiptUrlFor } from '../middleware/upload.js';
import { listExpenses } from '../services/data.service.js';
import { scheduleAutoSync } from '../services/sheets.service.js';
import { notFound } from '../utils/http-error.js';
import {
  expenseCategories,
  expenseCategory,
  idParam,
  isoDate,
  optionalIsoDate,
  optionalQueryString,
  optionalText,
  parse,
  paymentMethod,
  paymentMethods,
  positiveMoney,
  requiredText,
} from '../utils/validate.js';

// Sent as multipart/form-data (optional receipt file), so every field arrives as a string.
const expenseBody = z.object({
  title: requiredText(200, 'Title'),
  category: expenseCategory,
  amount: positiveMoney,
  paidTo: optionalText(200),
  paymentMethod,
  expenseDate: isoDate,
  description: optionalText(2000),
  removeReceipt: z.preprocess((v) => v === 'true' || v === true, z.boolean()).optional(),
});

export async function list(req: Request, res: Response) {
  const q = parse(
    z.object({
      category: z.preprocess((v) => (v === '' ? undefined : v), z.enum(expenseCategories).optional()),
      paymentMethod: z.preprocess((v) => (v === '' ? undefined : v), z.enum(paymentMethods).optional()),
      from: optionalIsoDate,
      to: optionalIsoDate,
      search: optionalQueryString,
    }),
    req.query,
  );
  res.json(await listExpenses(q));
}

export async function create(req: Request, res: Response) {
  let body: z.infer<typeof expenseBody>;
  try {
    body = parse(expenseBody, req.body);
  } catch (err) {
    if (req.file) await deleteReceipt(receiptUrlFor(req.file.filename));
    throw err;
  }
  const [row] = await db
    .insert(expenses)
    .values({
      title: body.title,
      category: body.category,
      amount: body.amount,
      paidTo: body.paidTo ?? null,
      paymentMethod: body.paymentMethod,
      expenseDate: body.expenseDate,
      description: body.description ?? null,
      receiptUrl: req.file ? receiptUrlFor(req.file.filename) : null,
    })
    .returning();
  scheduleAutoSync();
  res.status(201).json(row);
}

export async function update(req: Request, res: Response) {
  const newReceipt = req.file ? receiptUrlFor(req.file.filename) : null;
  try {
    const { id } = parse(idParam, req.params);
    const body = parse(expenseBody, req.body);
    const [existing] = await db.select().from(expenses).where(eq(expenses.id, id));
    if (!existing) throw notFound('Expense');

    const receiptUrl = newReceipt ?? (body.removeReceipt ? null : existing.receiptUrl);
    const [row] = await db
      .update(expenses)
      .set({
        title: body.title,
        category: body.category,
        amount: body.amount,
        paidTo: body.paidTo ?? null,
        paymentMethod: body.paymentMethod,
        expenseDate: body.expenseDate,
        description: body.description ?? null,
        receiptUrl,
      })
      .where(eq(expenses.id, id))
      .returning();
    if (existing.receiptUrl && existing.receiptUrl !== receiptUrl) await deleteReceipt(existing.receiptUrl);
    scheduleAutoSync();
    res.json(row);
  } catch (err) {
    if (newReceipt) await deleteReceipt(newReceipt);
    throw err;
  }
}

export async function remove(req: Request, res: Response) {
  const { id } = parse(idParam, req.params);
  const [row] = await db.delete(expenses).where(eq(expenses.id, id)).returning();
  if (!row) throw notFound('Expense');
  await deleteReceipt(row.receiptUrl);
  scheduleAutoSync();
  res.json({ ok: true });
}
