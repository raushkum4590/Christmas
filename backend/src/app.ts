import { existsSync } from 'node:fs';
import { join } from 'node:path';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import { configErrors, env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { api } from './routes/index.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          'img-src': ["'self'", 'data:', 'blob:'],
          'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          'font-src': ["'self'", 'https://fonts.gstatic.com', 'data:'],
        },
      },
    }),
  );
  // Tell the caller exactly which setting is missing instead of failing with a generic 500.
  if (configErrors.length) {
    app.use('/api', (_req, res) => {
      res.status(503).json({
        error: `Server is not configured: missing ${configErrors.join(', ')}. Add it in Vercel → Settings → Environment Variables, then redeploy.`,
      });
    });
  }

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false }));
  app.use(cookieParser());

  app.use('/api', api);
  app.use('/api', notFoundHandler);

  // In production the Express server also serves the built Angular app (single deployable).
  if (env.isProd && existsSync(env.frontendDist)) {
    app.use(express.static(env.frontendDist, { index: false, maxAge: '1h' }));
    app.use((req, res, next) => {
      if (req.method !== 'GET') return next();
      res.sendFile(join(env.frontendDist, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
