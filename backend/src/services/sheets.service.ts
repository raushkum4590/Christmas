/**
 * Google Sheets reporting/backup sync.
 *
 * Neon PostgreSQL is the source of truth. Each sync rebuilds every tab from the database
 * (clear + write in one batch), so repeated syncs never create duplicate rows.
 */
import { auth, sheets, type sheets_v4 } from '@googleapis/sheets';
import { desc } from 'drizzle-orm';
import { env } from '../config/env.js';
import { db } from '../db/index.js';
import { syncLogs } from '../db/schema.js';
import { buildFinancialSnapshot, type FinancialSnapshot } from './data.service.js';
import { getSettings } from './settings.service.js';

export const SHEET_TABS = [
  'Dashboard Summary',
  'Contribution Requirements',
  'Contributors',
  'Expenses',
  'Financial Summary',
] as const;
type TabName = (typeof SHEET_TABS)[number];
type Row = (string | number)[];

const STATUS_LABEL: Record<string, string> = { completed: 'Completed', partial: 'Partially Paid', pending: 'Pending' };
const METHOD_LABEL: Record<string, string> = { cash: 'Cash', upi: 'UPI', bank_transfer: 'Bank Transfer', cheque: 'Cheque' };

export function isSheetsConfigured(): boolean {
  return Boolean(env.google.credentials && env.google.sheetId);
}

function client(): sheets_v4.Sheets {
  const creds = env.google.credentials!;
  const googleAuth = new auth.JWT({
    email: creds.clientEmail,
    key: creds.privateKey,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  return sheets({ version: 'v4', auth: googleAuth });
}

async function buildTabs(snapshot: FinancialSnapshot): Promise<Record<TabName, Row[]>> {
  const settings = await getSettings();
  const s = snapshot.summary;
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';

  const dashboard: Row[] = [
    ['Description', 'Value'],
    ['Church', settings.churchName],
    ['Christmas Year', settings.eventYear],
    ['Contribution Target', s.totalTarget],
    ['Amount Received', s.totalReceived],
    ['Pending Amount', s.totalPending],
    ['Total Expenses', s.totalExpenses],
    ['Remaining Balance', s.remainingBalance],
    ['Completion %', s.completionPercent],
    ['Total Contributors', s.totalContributors],
    ['Contribution Entries', s.totalContributionEntries],
    ['Expense Transactions', s.totalExpenseTransactions],
    ['Requirements Completed', s.completedCount],
    ['Requirements Partially Paid', s.partialCount],
    ['Requirements Pending', s.pendingCount],
    ['Last Synced', now],
  ];

  const requirements: Row[] = [
    ['ID', 'Title', 'Description', 'Target', 'Received', 'Pending', 'Excess', 'Progress %', 'Status', 'Contributors', 'Contributor Breakdown', 'Created'],
    ...snapshot.requirements.map((r) => [
      r.id,
      r.title,
      r.description ?? '',
      r.targetAmount,
      r.receivedAmount,
      r.pendingAmount,
      r.excessAmount,
      r.percent,
      STATUS_LABEL[r.status],
      r.contributorCount,
      r.contributions.map((c) => `${c.contributorName}: ${c.amount}`).join('; '),
      r.createdAt.toISOString().slice(0, 10),
    ]),
  ];

  const contributorsTab: Row[] = [
    ['Contribution ID', 'Date', 'Contributor', 'Phone', 'Requirement', 'Amount', 'Payment Mode', 'Notes'],
    ...snapshot.contributions.map((c) => [
      c.id,
      c.contributionDate,
      c.contributorName,
      c.contributorPhone ?? '',
      c.requirementTitle,
      c.amount,
      METHOD_LABEL[c.paymentMethod] ?? c.paymentMethod,
      c.notes ?? '',
    ]),
    [],
    ['Contributor Totals'],
    ['Contributor ID', 'Name', 'Phone', 'Total Contributed', 'Entries', 'Last Contribution'],
    ...snapshot.contributors.map((c) => [
      c.id,
      c.name,
      c.phone ?? '',
      c.totalContributed,
      c.contributionCount,
      c.lastContributionDate ?? '',
    ]),
  ];

  const expensesTab: Row[] = [
    ['Expense ID', 'Date', 'Title', 'Category', 'Amount', 'Paid To', 'Payment Mode', 'Description', 'Receipt'],
    ...snapshot.expenses.map((e) => [
      e.id,
      e.expenseDate,
      e.title,
      e.category,
      e.amount,
      e.paidTo ?? '',
      METHOD_LABEL[e.paymentMethod] ?? e.paymentMethod,
      e.description ?? '',
      e.receiptUrl ? 'Yes' : 'No',
    ]),
  ];

  const financial: Row[] = [
    ['Financial Summary', ''],
    ['Total Target', s.totalTarget],
    ['Total Collected (received only)', s.totalReceived],
    ['Pending (not yet received)', s.totalPending],
    ['Total Expenses', s.totalExpenses],
    ['Available Balance (Collected - Expenses)', s.remainingBalance],
    ['Contribution Completion %', s.completionPercent],
    [],
    ['Expenses by Category', 'Amount', 'Transactions'],
    ...snapshot.expensesByCategory.map((c) => [c.category, c.total, c.count]),
    [],
    ['Month', 'Contributions Received', 'Expenses'],
    ...snapshot.monthly.map((m) => [m.month, m.contributions, m.expenses]),
    [],
    ['Contributions by Payment Mode', 'Amount'],
    ...snapshot.contributionsByMethod.map((m) => [METHOD_LABEL[m.method] ?? m.method, m.total]),
  ];

  return {
    'Dashboard Summary': dashboard,
    'Contribution Requirements': requirements,
    Contributors: contributorsTab,
    Expenses: expensesTab,
    'Financial Summary': financial,
  };
}

async function ensureTabs(api: sheets_v4.Sheets, spreadsheetId: string): Promise<void> {
  const meta = await api.spreadsheets.get({ spreadsheetId, fields: 'sheets.properties.title' });
  const existing = new Set((meta.data.sheets ?? []).map((s) => s.properties?.title));
  const missing = SHEET_TABS.filter((t) => !existing.has(t));
  if (!missing.length) return;
  await api.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: missing.map((title) => ({
        addSheet: { properties: { title, gridProperties: { frozenRowCount: 1 } } },
      })),
    },
  });
}

async function runSync(): Promise<string> {
  const spreadsheetId = env.google.sheetId;
  const api = client();
  await ensureTabs(api, spreadsheetId);

  const snapshot = await buildFinancialSnapshot();
  const tabs = await buildTabs(snapshot);

  await api.spreadsheets.values.batchClear({
    spreadsheetId,
    requestBody: { ranges: SHEET_TABS.map((t) => `'${t}'`) },
  });
  await api.spreadsheets.values.batchUpdate({
    spreadsheetId,
    requestBody: {
      valueInputOption: 'RAW',
      data: SHEET_TABS.map((t) => ({ range: `'${t}'!A1`, values: tabs[t] })),
    },
  });

  return `Synced ${snapshot.requirements.length} requirements, ${snapshot.contributions.length} contributions and ${snapshot.expenses.length} expenses.`;
}

async function log(syncType: 'manual' | 'auto', status: 'success' | 'failed' | 'skipped', message: string) {
  const [row] = await db.insert(syncLogs).values({ syncType, status, message }).returning();
  return row;
}

function describeError(err: unknown): string {
  const e = err as { message?: string; response?: { data?: { error?: { message?: string } } } };
  const msg = e.response?.data?.error?.message ?? e.message ?? String(err);
  if (/permission|403/i.test(msg)) {
    return `${msg} - share the Google Sheet with ${env.google.credentials?.clientEmail ?? 'the service account'} as an Editor.`;
  }
  return msg;
}

let running: Promise<unknown> | null = null;

/** Runs a full sync and records the outcome in sync_logs. Concurrent calls wait for the in-flight sync. */
export async function syncToSheets(syncType: 'manual' | 'auto') {
  if (!isSheetsConfigured()) {
    return log(syncType, 'skipped', 'Google Sheets is not configured (set GOOGLE_SHEET_ID and service-account credentials).');
  }
  while (running) await running.catch(() => undefined);

  const job = (async () => {
    try {
      return await log(syncType, 'success', await runSync());
    } catch (err) {
      console.error('[sheets] sync failed', err);
      return log(syncType, 'failed', describeError(err));
    }
  })();
  running = job;
  try {
    return await job;
  } finally {
    if (running === job) running = null;
  }
}

let timer: NodeJS.Timeout | null = null;

/**
 * Called after every successful write. Debounced so a burst of edits produces a single sync,
 * and never blocks or fails the API response.
 */
export function scheduleAutoSync(): void {
  if (!isSheetsConfigured()) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(async () => {
    timer = null;
    try {
      const { autoSync } = await getSettings();
      if (autoSync) await syncToSheets('auto');
    } catch (err) {
      console.error('[sheets] auto-sync error', err);
    }
  }, 3000);
}

export async function getSyncStatus() {
  const logs = await db.select().from(syncLogs).orderBy(desc(syncLogs.syncedAt)).limit(20);
  const { autoSync } = await getSettings();
  return {
    configured: isSheetsConfigured(),
    sheetUrl: env.google.sheetId ? `https://docs.google.com/spreadsheets/d/${env.google.sheetId}/edit` : null,
    tabs: SHEET_TABS,
    autoSync,
    syncing: Boolean(running),
    pendingAutoSync: Boolean(timer),
    lastSync: logs[0] ?? null,
    lastSuccess: logs.find((l) => l.status === 'success') ?? null,
    logs,
  };
}
