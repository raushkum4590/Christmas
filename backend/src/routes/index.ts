import express, { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';
import * as auth from '../controllers/auth.controller.js';
import * as contributions from '../controllers/contributions.controller.js';
import * as contributors from '../controllers/contributors.controller.js';
import * as expenses from '../controllers/expenses.controller.js';
import * as misc from '../controllers/misc.controller.js';
import * as requirements from '../controllers/requirements.controller.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { receiptUpload } from '../middleware/upload.js';

export const api = Router();

// ---- Public ----
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many sign-in attempts. Please wait a few minutes and try again.' },
});
api.get('/health', (_req, res) => {
  res.json({ ok: true });
});
api.get('/auth/setup-status', auth.setupStatus);
api.post('/auth/login', loginLimiter, auth.login);
api.post('/auth/logout', auth.logout);

// ---- Signed-in users (viewers can only see the dashboard) ----
api.use(requireAuth);

api.get('/auth/me', auth.me);
api.post('/auth/change-password', auth.changePassword);

api.get('/dashboard/summary', misc.dashboardSummary);
api.get('/settings', misc.readSettings); // church name + year shown in the header

// ---- Admin-only reads ----
api.get('/reports/financial', requireAdmin, misc.financialReport);
api.get('/sheets/status', requireAdmin, misc.sheetsStatus);

api.get('/requirements', requireAdmin, requirements.list);
api.get('/requirements/:id', requireAdmin, requirements.getOne);
api.get('/contributions', requireAdmin, contributions.list);
api.get('/contributors', requireAdmin, contributors.list);
api.get('/contributors/:id', requireAdmin, contributors.getOne);
api.get('/expenses', requireAdmin, expenses.list);

// Receipts are only served to admins.
api.use('/uploads', requireAdmin, express.static(env.uploadDir, { fallthrough: false, maxAge: '1d' }));

// ---- Administrative operations ----
api.post('/requirements', requireAdmin, requirements.create);
api.put('/requirements/:id', requireAdmin, requirements.update);
api.delete('/requirements/:id', requireAdmin, requirements.remove);

api.post('/contributions', requireAdmin, contributions.create);
api.put('/contributions/:id', requireAdmin, contributions.update);
api.delete('/contributions/:id', requireAdmin, contributions.remove);

api.post('/contributors', requireAdmin, contributors.create);
api.put('/contributors/:id', requireAdmin, contributors.update);
api.delete('/contributors/:id', requireAdmin, contributors.remove);

api.post('/expenses', requireAdmin, receiptUpload, expenses.create);
api.put('/expenses/:id', requireAdmin, receiptUpload, expenses.update);
api.delete('/expenses/:id', requireAdmin, expenses.remove);

api.post('/sheets/sync', requireAdmin, misc.sheetsSync);
api.put('/settings', requireAdmin, misc.writeSettings);

api.get('/users', requireAdmin, auth.listUsers);
api.post('/users', requireAdmin, auth.createUser);
api.put('/users/:id', requireAdmin, auth.updateUser);
api.delete('/users/:id', requireAdmin, auth.deleteUser);
