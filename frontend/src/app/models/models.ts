export type PaymentMethod = 'cash' | 'upi' | 'bank_transfer' | 'cheque';
export type RequirementStatus = 'completed' | 'partial' | 'pending';
export type Role = 'admin' | 'viewer';

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  createdAt?: string;
}

export interface Contribution {
  id: number;
  requirementId: number;
  requirementTitle: string;
  contributorId: number;
  contributorName: string;
  contributorPhone: string | null;
  amount: number;
  paymentMethod: PaymentMethod;
  contributionDate: string;
  notes: string | null;
  createdAt: string;
}

export interface Requirement {
  id: number;
  title: string;
  description: string | null;
  targetAmount: number;
  receivedAmount: number;
  pendingAmount: number;
  excessAmount: number;
  percent: number;
  status: RequirementStatus;
  contributorCount: number;
  createdAt: string;
  updatedAt: string;
  contributions: Contribution[];
}

export type RequirementSummary = Omit<Requirement, 'contributions'>;

export interface Contributor {
  id: number;
  name: string;
  phone: string | null;
  createdAt: string;
  totalContributed: number;
  contributionCount: number;
  lastContributionDate: string | null;
}

export interface ContributorDetail extends Contributor {
  history: Contribution[];
}

export interface Expense {
  id: number;
  title: string;
  category: ExpenseCategory;
  amount: number;
  paidTo: string | null;
  paymentMethod: PaymentMethod;
  expenseDate: string;
  description: string | null;
  receiptUrl: string | null;
  createdAt: string;
}

export interface Summary {
  totalTarget: number;
  totalReceived: number;
  totalPending: number;
  totalExpenses: number;
  remainingBalance: number;
  completionPercent: number;
  requirementCount: number;
  completedCount: number;
  partialCount: number;
  pendingCount: number;
  totalContributors: number;
  registeredContributors: number;
  totalContributionEntries: number;
  totalExpenseTransactions: number;
}

export interface CategoryTotal {
  category: string;
  total: number;
  count: number;
}
export interface MonthlyTotal {
  month: string;
  contributions: number;
  expenses: number;
}
export interface MethodTotal {
  method: PaymentMethod;
  total: number;
}

export interface DashboardData {
  summary: Summary;
  requirements: RequirementSummary[];
  recentContributions: Contribution[];
  recentExpenses: Expense[];
  expensesByCategory: CategoryTotal[];
  monthly: MonthlyTotal[];
  contributionsByMethod: MethodTotal[];
}

export interface FinancialReport {
  generatedAt: string;
  summary: Summary;
  requirements: Requirement[];
  expensesByCategory: CategoryTotal[];
  monthly: MonthlyTotal[];
  contributionsByMethod: MethodTotal[];
  topContributors: Contributor[];
}

export interface SyncLog {
  id: number;
  syncType: 'manual' | 'auto';
  status: 'success' | 'failed' | 'skipped';
  message: string | null;
  syncedAt: string;
}

export interface SyncStatus {
  configured: boolean;
  sheetUrl: string | null;
  tabs: string[];
  autoSync: boolean;
  syncing: boolean;
  pendingAutoSync: boolean;
  lastSync: SyncLog | null;
  lastSuccess: SyncLog | null;
  logs: SyncLog[];
}

export interface AppSettings {
  churchName: string;
  eventYear: string;
  autoSync: boolean;
}

export const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'cheque', label: 'Cheque' },
];

export const EXPENSE_CATEGORIES = [
  'Decoration',
  'Christmas Gifts',
  'Food and Refreshments',
  'Church Programme',
  'Sound System',
  'Lighting',
  'Transportation',
  'Printing',
  'Other Expenses',
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const STATUS_META: Record<RequirementStatus, { label: string; classes: string; icon: string }> = {
  completed: { label: 'Completed', classes: 'bg-pine-100 text-pine-800', icon: 'circle-check' },
  partial: { label: 'Partially Paid', classes: 'bg-gold-100 text-gold-600', icon: 'clock' },
  pending: { label: 'Pending', classes: 'bg-berry-50 text-berry-700', icon: 'circle-dashed' },
};

export function methodLabel(m: string | null | undefined): string {
  return PAYMENT_METHODS.find((p) => p.value === m)?.label ?? (m ?? '');
}

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
