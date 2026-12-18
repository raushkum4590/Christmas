import { z } from 'zod';
import { badRequest } from './http-error.js';

/** Parses input with a zod schema and converts failures into a 400 with per-field messages. */
export function parse<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const details: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join('.') || '_';
    details[key] ??= issue.message;
  }
  const first = Object.entries(details)[0];
  throw badRequest(first ? `${first[0] === '_' ? '' : `${first[0]}: `}${first[1]}` : 'Invalid input.', details);
}

export const idParam = z.object({ id: z.coerce.number().int().positive('Invalid id') });

const emptyToUndefined = (v: unknown) => (v === '' || v === null ? undefined : v);
const emptyToNull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v);

/** YYYY-MM-DD calendar date. */
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a valid date (YYYY-MM-DD)');
export const optionalIsoDate = z.preprocess(emptyToUndefined, isoDate.optional());

/** Money: positive, at most 2 decimals, below NUMERIC(12,2) limit. Accepts numeric strings (multipart forms). */
export const positiveMoney = z.coerce
  .number({ error: 'Enter a valid amount' })
  .positive('Amount must be greater than zero')
  .max(9_999_999_999.99, 'Amount is too large')
  .refine((v) => Math.round(v * 100) === Number((v * 100).toFixed(6)), 'Use at most 2 decimal places');

export const nonNegativeMoney = z.coerce
  .number({ error: 'Enter a valid amount' })
  .min(0, 'Amount cannot be negative')
  .max(9_999_999_999.99, 'Amount is too large');

export const optionalText = (max: number) =>
  z.preprocess(emptyToNull, z.string().trim().max(max, `Must be at most ${max} characters`).nullable().optional());

export const requiredText = (max: number, label: string) =>
  z.string({ error: `${label} is required` }).trim().min(1, `${label} is required`).max(max, `${label} is too long`);

export const paymentMethods = ['cash', 'upi', 'bank_transfer', 'cheque'] as const;
export const paymentMethod = z.enum(paymentMethods, { error: 'Choose a valid payment method' });

export const expenseCategories = [
  'Decoration',
  'Christmas Gifts',
  'Food and Refreshments',
  'Church Programme',
  'Sound System',
  'Lighting',
  'Transportation',
  'Printing',
  'Other Expenses',
] as const;
export const expenseCategory = z.enum(expenseCategories, { error: 'Choose a valid category' });

export const optionalQueryString = z.preprocess(emptyToUndefined, z.string().trim().optional());
export const optionalQueryId = z.preprocess(emptyToUndefined, z.coerce.number().int().positive().optional());
