/**
 * Pure financial calculations shared by the API, dashboard and Google Sheets sync.
 * Kept free of I/O so they can be unit-tested (see calculations.test.ts).
 */

export type RequirementStatus = 'completed' | 'partial' | 'pending';

export const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

export const sum = (values: number[]): number => round2(values.reduce((acc, v) => acc + v, 0));

export interface RequirementProgress {
  targetAmount: number;
  receivedAmount: number;
  /** Still to be collected (never negative). */
  pendingAmount: number;
  /** Collected beyond the target (never negative). */
  excessAmount: number;
  /** 0-100, capped at 100. */
  percent: number;
  status: RequirementStatus;
}

export function requirementProgress(targetAmount: number, contributionAmounts: number[]): RequirementProgress {
  const receivedAmount = sum(contributionAmounts);
  const pendingAmount = round2(Math.max(targetAmount - receivedAmount, 0));
  const excessAmount = round2(Math.max(receivedAmount - targetAmount, 0));

  let status: RequirementStatus;
  if (receivedAmount <= 0) status = 'pending';
  else if (receivedAmount >= targetAmount) status = 'completed';
  else status = 'partial';

  const percent =
    targetAmount > 0 ? round2(Math.min((receivedAmount / targetAmount) * 100, 100)) : receivedAmount > 0 ? 100 : 0;

  return { targetAmount: round2(targetAmount), receivedAmount, pendingAmount, excessAmount, percent, status };
}

export interface FinancialSummary {
  totalTarget: number;
  /** Money actually received. Pending pledges are never counted here. */
  totalReceived: number;
  totalPending: number;
  totalExpenses: number;
  /** totalReceived - totalExpenses */
  remainingBalance: number;
  /** Share of the overall target that has been covered (excess on one item does not cover another). */
  completionPercent: number;
  requirementCount: number;
  completedCount: number;
  partialCount: number;
  pendingCount: number;
}

export function financialSummary(
  requirements: Array<Pick<RequirementProgress, 'targetAmount' | 'receivedAmount' | 'pendingAmount' | 'status'>>,
  totalExpenses: number,
): FinancialSummary {
  const totalTarget = sum(requirements.map((r) => r.targetAmount));
  const totalReceived = sum(requirements.map((r) => r.receivedAmount));
  const totalPending = sum(requirements.map((r) => r.pendingAmount));
  const covered = sum(requirements.map((r) => Math.min(r.receivedAmount, r.targetAmount)));
  const expensesTotal = round2(totalExpenses);

  return {
    totalTarget,
    totalReceived,
    totalPending,
    totalExpenses: expensesTotal,
    remainingBalance: round2(totalReceived - expensesTotal),
    completionPercent: totalTarget > 0 ? round2((covered / totalTarget) * 100) : 0,
    requirementCount: requirements.length,
    completedCount: requirements.filter((r) => r.status === 'completed').length,
    partialCount: requirements.filter((r) => r.status === 'partial').length,
    pendingCount: requirements.filter((r) => r.status === 'pending').length,
  };
}
