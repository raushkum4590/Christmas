import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// src/config (dev via tsx) and dist/config (prod build) are both two levels below backend/.
const here = dirname(fileURLToPath(import.meta.url));
export const backendRoot = resolve(here, '../..');

// backend/.env takes precedence over the repo-root .env; real environment variables win over both.
for (const file of [resolve(backendRoot, '.env'), resolve(backendRoot, '../.env')]) {
  if (existsSync(file)) process.loadEnvFile(file);
}

const nodeEnv = process.env.NODE_ENV ?? 'development';
const isProd = nodeEnv === 'production';

/**
 * Missing required settings. Locally the server refuses to start (see index.ts). On Vercel a crash at import
 * time only shows a generic "server error", so the app stays up and answers every request with these instead.
 */
export const configErrors: string[] = [];

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    configErrors.push(name);
    console.error(`[env] Missing required environment variable ${name}. See .env.example.`);
  }
  return value ?? '';
}

let jwtSecret = process.env.JWT_SECRET ?? '';
if (!jwtSecret) {
  if (isProd) {
    configErrors.push('JWT_SECRET');
    console.error('[env] JWT_SECRET must be set in production.');
  } else {
    jwtSecret = 'dev-only-insecure-secret-change-me';
    console.warn('[env] JWT_SECRET not set - using an insecure development secret.');
  }
}

/** Reads Google service-account credentials from either a key file or inline env vars. */
function loadGoogleCredentials(): { clientEmail: string; privateKey: string } | null {
  const keyFile = process.env.GOOGLE_SERVICE_ACCOUNT_KEY_FILE;
  if (keyFile) {
    const path = resolve(backendRoot, keyFile);
    if (existsSync(path)) {
      const json = JSON.parse(readFileSync(path, 'utf8')) as { client_email?: string; private_key?: string };
      if (json.client_email && json.private_key) return { clientEmail: json.client_email, privateKey: json.private_key };
    } else {
      // e.g. on Vercel the gitignored key file is not deployed: fall back to the inline variables below.
      console.warn(`[env] GOOGLE_SERVICE_ACCOUNT_KEY_FILE not found at ${path}, trying inline credentials`);
    }
  }
  const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const rawKey = process.env.GOOGLE_PRIVATE_KEY ?? process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY;
  if (!clientEmail || !rawKey) return null;
  // Keys pasted into .env usually carry literal "\n" sequences and sometimes surrounding quotes.
  const privateKey = rawKey.replace(/^"|"$/g, '').replace(/\\n/g, '\n');
  return { clientEmail, privateKey };
}

export const env = {
  nodeEnv,
  isProd,
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: required('DATABASE_URL'),
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  cookieName: 'cc_session',
  // Vercel functions can only write to /tmp, and files there do not survive between invocations.
  uploadDir: resolve(backendRoot, process.env.UPLOAD_DIR ?? (process.env.VERCEL ? '/tmp/uploads' : 'uploads')),
  frontendDist: resolve(backendRoot, '../frontend/dist/frontend/browser'),
  google: {
    credentials: loadGoogleCredentials(),
    sheetId: process.env.GOOGLE_SHEET_ID ?? '',
  },
};
