import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type {
  AppSettings,
  Contribution,
  Contributor,
  ContributorDetail,
  DashboardData,
  Expense,
  FinancialReport,
  Requirement,
  SyncLog,
  SyncStatus,
  User,
} from '../models/models';

type Query = Record<string, string | number | null | undefined>;

export interface ContributionInput {
  requirementId: number;
  contributorId?: number | null;
  contributorName?: string | null;
  contributorPhone?: string | null;
  amount: number;
  paymentMethod: string;
  contributionDate: string;
  notes?: string | null;
}

export interface RequirementInput {
  title: string;
  description?: string | null;
  targetAmount: number;
}

/** Thin promise-based wrapper around the REST API. Components keep results in signals. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);

  private params(q?: Query): HttpParams {
    let p = new HttpParams();
    for (const [k, v] of Object.entries(q ?? {})) if (v !== null && v !== undefined && v !== '') p = p.set(k, String(v));
    return p;
  }
  private get<T>(url: string, q?: Query) {
    return firstValueFrom(this.http.get<T>(`/api${url}`, { params: this.params(q) }));
  }
  private post<T>(url: string, body: unknown) {
    return firstValueFrom(this.http.post<T>(`/api${url}`, body));
  }
  private put<T>(url: string, body: unknown) {
    return firstValueFrom(this.http.put<T>(`/api${url}`, body));
  }
  private del<T>(url: string, q?: Query) {
    return firstValueFrom(this.http.delete<T>(`/api${url}`, { params: this.params(q) }));
  }

  // Auth
  login = (email: string, password: string) => this.post<{ user: User }>('/auth/login', { email, password });
  logout = () => this.post<{ ok: true }>('/auth/logout', {});
  me = () => this.get<{ user: User }>('/auth/me');
  setupStatus = () => this.get<{ hasUsers: boolean }>('/auth/setup-status');
  changePassword = (currentPassword: string, newPassword: string) =>
    this.post<{ ok: true }>('/auth/change-password', { currentPassword, newPassword });

  // Dashboard & reports
  dashboard = () => this.get<DashboardData>('/dashboard/summary');
  financialReport = () => this.get<FinancialReport>('/reports/financial');

  // Requirements
  requirements = () => this.get<Requirement[]>('/requirements');
  createRequirement = (body: RequirementInput) => this.post<Requirement>('/requirements', body);
  updateRequirement = (id: number, body: RequirementInput) => this.put<Requirement>(`/requirements/${id}`, body);
  deleteRequirement = (id: number, force = false) => this.del<{ ok: true }>(`/requirements/${id}`, { force: force ? 'true' : null });

  // Contributions
  contributions = (q?: Query) => this.get<Contribution[]>('/contributions', q);
  createContribution = (body: ContributionInput) => this.post<Contribution>('/contributions', body);
  updateContribution = (id: number, body: ContributionInput) => this.put<Contribution>(`/contributions/${id}`, body);
  deleteContribution = (id: number) => this.del<{ ok: true }>(`/contributions/${id}`);

  // Contributors
  contributors = (search?: string) => this.get<Contributor[]>('/contributors', { search });
  contributor = (id: number) => this.get<ContributorDetail>(`/contributors/${id}`);
  createContributor = (body: { name: string; phone?: string | null }) => this.post<Contributor>('/contributors', body);
  updateContributor = (id: number, body: { name: string; phone?: string | null }) => this.put<Contributor>(`/contributors/${id}`, body);
  deleteContributor = (id: number) => this.del<{ ok: true }>(`/contributors/${id}`);

  // Expenses (multipart: optional receipt file)
  expenses = (q?: Query) => this.get<Expense[]>('/expenses', q);
  createExpense = (form: FormData) => this.post<Expense>('/expenses', form);
  updateExpense = (id: number, form: FormData) => this.put<Expense>(`/expenses/${id}`, form);
  deleteExpense = (id: number) => this.del<{ ok: true }>(`/expenses/${id}`);

  // Google Sheets
  sheetsStatus = () => this.get<SyncStatus>('/sheets/status');
  syncSheets = () => this.post<{ log: SyncLog; status: SyncStatus }>('/sheets/sync', {});

  // Settings & users
  settings = () => this.get<AppSettings>('/settings');
  saveSettings = (body: Partial<AppSettings>) => this.put<AppSettings>('/settings', body);
  users = () => this.get<User[]>('/users');
  createUser = (body: { name: string; email: string; password: string; role: string }) => this.post<User>('/users', body);
  updateUser = (id: number, body: { name?: string; role?: string; password?: string }) => this.put<User>(`/users/${id}`, body);
  deleteUser = (id: number) => this.del<{ ok: true }>(`/users/${id}`);
}

/** Extracts the server's user-facing message from an HTTP error. */
export function errorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return 'Cannot reach the server. Check that the API is running.';
    const body = err.error as { error?: unknown } | null;
    if (body && typeof body === 'object') {
      // Our API sends { error: "message" }.
      if (typeof body.error === 'string' && body.error) return body.error;
      // The hosting platform (e.g. Vercel when the function crashes) sends { error: { code, message } }.
      const platform = body.error as { code?: unknown; message?: unknown } | undefined;
      if (platform && typeof platform === 'object') {
        const msg = typeof platform.message === 'string' ? platform.message.split('\n')[0] : '';
        const code = platform.code != null ? ` (${String(platform.code)})` : '';
        return `${msg || 'The server failed to respond.'}${code} Please try again shortly.`;
      }
    }
    if (err.status >= 500) return `The server failed to respond (HTTP ${err.status}). Please try again shortly.`;
  }
  return fallback;
}

export function errorStatus(err: unknown): number | null {
  return err instanceof HttpErrorResponse ? err.status : null;
}
