import type { Request, Response } from 'express';
import { z } from 'zod';
import { buildFinancialSnapshot } from '../services/data.service.js';
import { getSettings, updateSettings } from '../services/settings.service.js';
import { getSyncStatus, scheduleAutoSync, syncToSheets } from '../services/sheets.service.js';
import { parse } from '../utils/validate.js';

/** GET /api/dashboard/summary - every figure is computed from the database on request. */
export async function dashboardSummary(_req: Request, res: Response) {
  const snap = await buildFinancialSnapshot();
  res.json({
    summary: snap.summary,
    requirements: snap.requirements.map(({ contributions: _c, ...r }) => r),
    recentContributions: snap.contributions.slice(0, 8),
    recentExpenses: snap.expenses.slice(0, 6),
    expensesByCategory: snap.expensesByCategory,
    monthly: snap.monthly,
    contributionsByMethod: snap.contributionsByMethod,
  });
}

/** GET /api/reports/financial - full report data for the Financial Reports page. */
export async function financialReport(_req: Request, res: Response) {
  const snap = await buildFinancialSnapshot();
  res.json({
    generatedAt: new Date().toISOString(),
    summary: snap.summary,
    requirements: snap.requirements,
    expensesByCategory: snap.expensesByCategory,
    monthly: snap.monthly,
    contributionsByMethod: snap.contributionsByMethod,
    topContributors: snap.topContributors,
  });
}

export async function sheetsSync(_req: Request, res: Response) {
  const log = await syncToSheets('manual');
  res.status(log?.status === 'failed' ? 502 : 200).json({ log, status: await getSyncStatus() });
}

export async function sheetsStatus(_req: Request, res: Response) {
  res.json(await getSyncStatus());
}

export async function readSettings(_req: Request, res: Response) {
  res.json(await getSettings());
}

export async function writeSettings(req: Request, res: Response) {
  const body = parse(
    z.object({
      churchName: z.string().trim().min(1, 'Church name is required').max(120).optional(),
      eventYear: z.string().trim().regex(/^\d{4}$/, 'Enter a 4-digit year').optional(),
      autoSync: z.boolean().optional(),
    }),
    req.body,
  );
  const settings = await updateSettings(body);
  scheduleAutoSync();
  res.json(settings);
}
