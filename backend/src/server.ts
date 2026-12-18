/**
 * Vercel entrypoint. Loads the real app inside a try/catch so that, if it fails to start
 * (missing module, bad config, ...), every request gets the actual error message instead of
 * Vercel's generic "FUNCTION_INVOCATION_FAILED". Locally, `npm run dev` still uses index.ts.
 *
 * Imports nothing from npm at the top level on purpose: even a missing dependency is reported.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';

type Handler = (req: IncomingMessage, res: ServerResponse) => void;

let app: Handler | null = null;
let startupError: unknown = null;

try {
  const { createApp } = await import('./app.js');
  app = createApp() as unknown as Handler;
} catch (err) {
  startupError = err;
  console.error('[startup] the API failed to start:', err);
}

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  if (app) return app(req, res);
  const message = startupError instanceof Error ? startupError.message : String(startupError);
  res.statusCode = 500;
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify({ error: `The API failed to start: ${message}` }));
}
