import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { unlink } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import multer from 'multer';
import { env } from '../config/env.js';
import { badRequest } from '../utils/http-error.js';

mkdirSync(env.uploadDir, { recursive: true });

const ALLOWED = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['image/heic', '.heic'],
  ['application/pdf', '.pdf'],
]);

export const RECEIPT_URL_PREFIX = '/api/uploads/';

export const receiptUpload = multer({
  storage: multer.diskStorage({
    destination: env.uploadDir,
    filename: (_req, file, cb) => {
      const ext = ALLOWED.get(file.mimetype) ?? (extname(file.originalname).toLowerCase() || '.bin');
      cb(null, `${randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED.has(file.mimetype)) cb(null, true);
    else cb(badRequest('Receipt must be a JPG, PNG, WEBP, HEIC image or a PDF.'));
  },
}).single('receipt');

export const receiptUrlFor = (filename: string) => `${RECEIPT_URL_PREFIX}${filename}`;

/** Deletes a stored receipt file; ignores missing files and anything outside the upload folder. */
export async function deleteReceipt(url: string | null | undefined): Promise<void> {
  if (!url?.startsWith(RECEIPT_URL_PREFIX)) return;
  const file = basename(url.slice(RECEIPT_URL_PREFIX.length));
  await unlink(join(env.uploadDir, file)).catch(() => undefined);
}
