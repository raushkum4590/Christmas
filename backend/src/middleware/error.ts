import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { HttpError } from '../utils/http-error.js';

interface PgError {
  code?: string;
  detail?: string;
  constraint?: string;
}

/** Drizzle wraps driver errors; the Postgres error is on `cause`. */
function pgErrorOf(err: unknown): PgError | null {
  const candidate = (err as { cause?: unknown })?.cause ?? err;
  const code = (candidate as PgError)?.code;
  return typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code) ? (candidate as PgError) : null;
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({ error: `Route ${req.method} ${req.originalUrl} not found.` });
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message, details: err.details });
    return;
  }

  if (err instanceof multer.MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'Receipt file must be 5 MB or smaller.' : err.message;
    res.status(400).json({ error: message });
    return;
  }

  if ((err as { type?: string })?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Malformed JSON body.' });
    return;
  }

  const pg = pgErrorOf(err);
  if (pg?.code === '23505') {
    res.status(409).json({ error: 'A record with these details already exists.' });
    return;
  }
  if (pg?.code === '23503') {
    res.status(409).json({ error: 'This record is linked to other records and cannot be changed or removed.' });
    return;
  }
  if (pg?.code === '23514') {
    res.status(400).json({ error: 'One of the values is out of the allowed range.' });
    return;
  }

  console.error('[error]', err);
  res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
}
