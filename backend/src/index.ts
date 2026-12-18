import { configErrors, env } from './config/env.js';
import { createApp } from './app.js';

// Locally, fail fast like before. On Vercel the app keeps running and reports the problem on every request.
if (configErrors.length && !process.env.VERCEL) {
  throw new Error(`Missing required environment variables: ${configErrors.join(', ')}. See .env.example.`);
}
import { pool } from './db/index.js';
import { isSheetsConfigured } from './services/sheets.service.js';

const app = createApp();

const server = app.listen(env.port, () => {
  console.log(`[api] listening on http://localhost:${env.port} (${env.nodeEnv})`);
  console.log(`[api] Google Sheets sync: ${isSheetsConfigured() ? 'configured' : 'not configured'}`);
});

async function shutdown(signal: string) {
  console.log(`[api] ${signal} received, shutting down`);
  server.close();
  await pool.end().catch(() => undefined);
  process.exit(0);
}
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
