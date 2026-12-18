import { existsSync } from 'node:fs';
import { defineConfig } from 'drizzle-kit';

// Load env from backend/.env first, then the repo-root .env (existing values win).
for (const file of ['.env', '../.env']) {
  if (existsSync(file)) process.loadEnvFile(file);
}

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is not set. Copy .env.example to .env and fill in your Neon connection string.');
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  // Migrations use Neon's direct (unpooled) connection when available; the app itself uses the pooled DATABASE_URL.
  dbCredentials: { url: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL },
  strict: true,
  verbose: true,
});
