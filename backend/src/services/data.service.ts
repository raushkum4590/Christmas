/**
 * Read models shared by the API, dashboard, reports and Google Sheets sync.
 * All money totals are derived from the database on every call - nothing is cached or hard-coded.
 */
import { and, asc, count, desc, eq, gte, ilike, lte, or, sql, type SQL } from 'drizzle-orm';
import { db } from '../db/index.js';
import { contributionRequirements, contributions, contributors, expenses } from '../db/schema.js';
import { financialSummary, requirementProgress, round2, type RequirementProgress } from './calculations.js';

export interface ContributionView {
  id: number;
  requirementId: number;
  requirementTitle: string;
  contributorId: number;
  contributorName: string;
  contributorPhone: string | null;
  amount: number;
  paymentMethod: string;
  contributionDate: string;
  notes: string | null;
  createdAt: Date;
}

export interface RequirementView extends RequirementProgress {
  id: number;
  title: string;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
  contributorCount: number;
  contributions: ContributionView[];
}

export interface ContributionFilters {
  requirementId?: number;
  contributorId?: number;
  from?: string;
  to?: string;
  search?: string;
}

const contributionSelect = {
  id: contributions.id,
  requirementId: contributions.requirementId,
  requirementTitle: contributionRequirements.title,
  contributorId: contributions.contributorId,
  contributorName: contributors.name,
  contributorPhone: contributors.phone,
  amount: contributions.amount,
  paymentMethod: contributions.paymentMethod,
  contributionDate: contributions.contributionDate,
  notes: contributions.notes,
  createdAt: contributions.createdAt,
};

export async function listContributions(filters: ContributionFilters = {}): Promise<ContributionView[]> {
  const where: SQL[] = [];
  if (filters.requirementId) where.push(eq(contributions.requirementId, filters.requirementId));
  if (filters.contributorId) where.push(eq(contributions.contributorId, filters.contributorId));
  if (filters.from) where.push(gte(contributions.contributionDate, filters.from));
  if (filters.to) where.push(lte(contributions.contributionDate, filters.to));
  if (filters.search) {
    const term = `%${filters.search}%`;
    where.push(
      or(ilike(contributors.name, term), ilike(contributionRequirements.title, term), ilike(contributions.notes, term))!,
    );
  }

  return db
    .select(contributionSelect)
    .from(contributions)
    .innerJoin(contributors, eq(contributors.id, contributions.contributorId))
    .innerJoin(contributionRequirements, eq(contributionRequirements.id, contributions.requirementId))
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(contributions.contributionDate), desc(contributions.id));
}

export async function getContribution(id: number): Promise<ContributionView | undefined> {
  const [row] = await db
    .select(contributionSelect)
    .from(contributions)
    .innerJoin(contributors, eq(contributors.id, contributions.contributorId))
    .innerJoin(contributionRequirements, eq(contributionRequirements.id, contributions.requirementId))
    .where(eq(contributions.id, id));
  return row;
}

export async function listRequirements(onlyId?: number): Promise<RequirementView[]> {
  const reqs = await db
    .select()
    .from(contributionRequirements)
    .where(onlyId ? eq(contributionRequirements.id, onlyId) : undefined)
    .orderBy(asc(contributionRequirements.createdAt), asc(contributionRequirements.id));

  const allContribs = await listContributions(onlyId ? { requirementId: onlyId } : {});
  const byReq = new Map<number, ContributionView[]>();
  for (const c of allContribs) {
    const list = byReq.get(c.requirementId) ?? [];
    list.push(c);
    byReq.set(c.requirementId, list);
  }

  return reqs.map((r) => {
    const items = (byReq.get(r.id) ?? []).sort(
      (a, b) => a.contributionDate.localeCompare(b.contributionDate) || a.id - b.id,
    );
    return {
      id: r.id,
      title: r.title,
      description: r.description,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      ...requirementProgress(r.targetAmount, items.map((c) => c.amount)),
      contributorCount: new Set(items.map((c) => c.contributorId)).size,
      contributions: items,
    };
  });
}

export interface ContributorView {
  id: number;
  name: string;
  phone: string | null;
  createdAt: Date;
  totalContributed: number;
  contributionCount: number;
  lastContributionDate: string | null;
}

export async function listContributors(search?: string): Promise<ContributorView[]> {
  const term = search ? `%${search}%` : undefined;
  const rows = await db
    .select({
      id: contributors.id,
      name: contributors.name,
      phone: contributors.phone,
      createdAt: contributors.createdAt,
      totalContributed: sql<number>`coalesce(sum(${contributions.amount}), 0)`.mapWith(Number),
      contributionCount: count(contributions.id),
      lastContributionDate: sql<string | null>`max(${contributions.contributionDate})::text`,
    })
    .from(contributors)
    .leftJoin(contributions, eq(contributions.contributorId, contributors.id))
    .where(term ? or(ilike(contributors.name, term), ilike(contributors.phone, term)) : undefined)
    .groupBy(contributors.id)
    .orderBy(asc(contributors.name));
  return rows.map((r) => ({ ...r, totalContributed: round2(r.totalContributed) }));
}

export interface ExpenseFilters {
  category?: string;
  from?: string;
  to?: string;
  search?: string;
  paymentMethod?: string;
}

export async function listExpenses(filters: ExpenseFilters = {}) {
  const where: SQL[] = [];
  if (filters.category) where.push(eq(expenses.category, filters.category));
  if (filters.from) where.push(gte(expenses.expenseDate, filters.from));
  if (filters.to) where.push(lte(expenses.expenseDate, filters.to));
  if (filters.paymentMethod) where.push(sql`${expenses.paymentMethod} = ${filters.paymentMethod}`);
  if (filters.search) {
    const term = `%${filters.search}%`;
    where.push(or(ilike(expenses.title, term), ilike(expenses.paidTo, term), ilike(expenses.description, term))!);
  }
  return db
    .select()
    .from(expenses)
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(expenses.expenseDate), desc(expenses.id));
}

/** Everything the dashboard, reports page and Google Sheets need, computed from live data. */
export async function buildFinancialSnapshot() {
  const [requirements, expenseRows, contributorList] = await Promise.all([
    listRequirements(),
    listExpenses(),
    listContributors(),
  ]);

  const totalExpenses = round2(expenseRows.reduce((acc, e) => acc + e.amount, 0));
  const summary = financialSummary(requirements, totalExpenses);
  const allContributions = requirements.flatMap((r) => r.contributions);
  const activeContributors = contributorList.filter((c) => c.contributionCount > 0);

  const byCategory = new Map<string, { total: number; count: number }>();
  for (const e of expenseRows) {
    const cur = byCategory.get(e.category) ?? { total: 0, count: 0 };
    byCategory.set(e.category, { total: round2(cur.total + e.amount), count: cur.count + 1 });
  }

  const monthly = new Map<string, { contributions: number; expenses: number }>();
  const bump = (month: string, key: 'contributions' | 'expenses', amount: number) => {
    const cur = monthly.get(month) ?? { contributions: 0, expenses: 0 };
    cur[key] = round2(cur[key] + amount);
    monthly.set(month, cur);
  };
  for (const c of allContributions) bump(c.contributionDate.slice(0, 7), 'contributions', c.amount);
  for (const e of expenseRows) bump(e.expenseDate.slice(0, 7), 'expenses', e.amount);

  const byMethod = new Map<string, number>();
  for (const c of allContributions) byMethod.set(c.paymentMethod, round2((byMethod.get(c.paymentMethod) ?? 0) + c.amount));

  return {
    summary: {
      ...summary,
      totalContributors: activeContributors.length,
      registeredContributors: contributorList.length,
      totalContributionEntries: allContributions.length,
      totalExpenseTransactions: expenseRows.length,
    },
    requirements,
    expenses: expenseRows,
    contributors: contributorList,
    contributions: [...allContributions].sort(
      (a, b) => b.contributionDate.localeCompare(a.contributionDate) || b.id - a.id,
    ),
    expensesByCategory: [...byCategory.entries()]
      .map(([category, v]) => ({ category, ...v }))
      .sort((a, b) => b.total - a.total),
    monthly: [...monthly.entries()].map(([month, v]) => ({ month, ...v })).sort((a, b) => a.month.localeCompare(b.month)),
    contributionsByMethod: [...byMethod.entries()].map(([method, total]) => ({ method, total })),
    topContributors: [...activeContributors].sort((a, b) => b.totalContributed - a.totalContributed).slice(0, 10),
  };
}

export type FinancialSnapshot = Awaited<ReturnType<typeof buildFinancialSnapshot>>;
