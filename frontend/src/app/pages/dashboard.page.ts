import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { BarChartComponent, CHART_COLORS, type BarSeries } from '../components/chart.component';
import {
  EmptyStateComponent,
  ErrorBannerComponent,
  LoadingComponent,
  ProgressComponent,
  StatCardComponent,
} from '../components/widgets.components';
import type { DashboardData } from '../models/models';
import { ApiService, errorMessage } from '../services/api.service';
import { AuthService } from '../services/auth.service';
import { SettingsStore } from '../services/settings.store';
import { DayPipe, InrPipe, MethodPipe, formatInr, monthLabel } from '../shared/pipes';

@Component({
  selector: 'app-dashboard-page',
  imports: [
    RouterLink,
    LucideDynamicIcon,
    StatCardComponent,
    ProgressComponent,
    BarChartComponent,
    LoadingComponent,
    ErrorBannerComponent,
    EmptyStateComponent,
    InrPipe,
    DayPipe,
    MethodPipe,
  ],
  template: `
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p class="text-sm font-medium text-berry-600">Christmas {{ settings().eventYear }}</p>
        <h1 class="page-title">Dashboard</h1>
      </div>
      <button type="button" class="btn-ghost" (click)="load()" [disabled]="loading()">
        <svg lucideIcon="refresh-cw" class="size-4" [class.animate-spin]="loading()"></svg> Refresh
      </button>
    </div>

    @if (error()) {
      <div class="mt-6"><app-error-banner [message]="error()!"><button class="btn-secondary" (click)="load()">Retry</button></app-error-banner></div>
    }

    @if (data(); as d) {
      <!-- Hero: balance + completion -->
      <section class="mt-6">
        <div class="relative min-w-0 overflow-hidden rounded-2xl bg-pine-800 p-5 text-white shadow-lift sm:p-6">
          <div class="pointer-events-none absolute -top-10 -right-10 size-48 rounded-full bg-pine-700/60"></div>
          <div class="pointer-events-none absolute -right-4 -bottom-16 size-40 rounded-full bg-berry-500/20"></div>
          <div class="relative">
            <p class="flex items-center gap-2 text-sm text-pine-200"><svg lucideIcon="piggy-bank" class="size-4"></svg> Remaining balance</p>
            <p class="tabular mt-1 text-4xl font-bold tracking-tight sm:text-5xl" [class.text-berry-200]="d.summary.remainingBalance < 0">
              {{ d.summary.remainingBalance | inr }}
            </p>
            <p class="mt-2 text-sm text-pine-200">
              <span class="tabular font-semibold text-white">{{ d.summary.totalReceived | inr }}</span> received −
              <span class="tabular font-semibold text-white">{{ d.summary.totalExpenses | inr }}</span> spent
            </p>
            <div class="mt-6">
              <div class="mb-2 flex items-center justify-between text-sm">
                <span class="text-pine-200">Target progress</span>
                <span class="tabular font-semibold">{{ d.summary.completionPercent }}% of {{ d.summary.totalTarget | inr }}</span>
              </div>
              <div class="h-3 overflow-hidden rounded-full bg-white/15">
                <div class="h-full rounded-full bg-gold-400 transition-[width] duration-700" [style.width.%]="d.summary.completionPercent"></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- KPI cards -->
      <section class="mt-4 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <app-stat-card label="Contribution target" [value]="fmt(d.summary.totalTarget)" icon="target" tone="slate" />
        <app-stat-card label="Amount received" [value]="fmt(d.summary.totalReceived)" icon="hand-coins" tone="pine" [hint]="d.summary.totalContributionEntries + ' contributions'" />
        <app-stat-card label="Pending amount" [value]="fmt(d.summary.totalPending)" icon="clock" tone="gold" hint="Not yet received" />
        <app-stat-card label="Christmas expenses" [value]="fmt(d.summary.totalExpenses)" icon="receipt-text" tone="berry" [hint]="d.summary.totalExpenseTransactions + ' transactions'" />
        <app-stat-card label="Remaining balance" [value]="fmt(d.summary.remainingBalance)" icon="wallet" tone="pine" hint="Received − expenses" />
        <app-stat-card label="Total contributors" [value]="'' + d.summary.totalContributors" icon="users" tone="sky" hint="People who have given" />
        <app-stat-card label="Expense transactions" [value]="'' + d.summary.totalExpenseTransactions" icon="file-text" tone="slate" />
        <app-stat-card label="Completion" [value]="d.summary.completionPercent + '%'" icon="trending-up" tone="gold" hint="Of overall target" />
      </section>

      <!-- Charts -->
      <section class="mt-4 grid gap-4 lg:grid-cols-5">
        <div class="card min-w-0 p-5 lg:col-span-3">
          <h2 class="section-title">Received vs spent by month</h2>
          <p class="text-sm text-slate-500">Contributions received and expenses paid, per month</p>
          @if (d.monthly.length) {
            <div class="mt-4"><app-bar-chart [labels]="monthLabels()" [series]="monthlySeries()" [height]="260" ariaLabel="Monthly contributions and expenses" /></div>
          } @else {
            <app-empty-state icon="chart-pie" title="No transactions yet" />
          }
        </div>
        <div class="card min-w-0 p-5 lg:col-span-2">
          <h2 class="section-title">Expenses by category</h2>
          <p class="text-sm text-slate-500">Total spent per category</p>
          @if (d.expensesByCategory.length) {
            <div class="mt-4">
              <app-bar-chart
                [labels]="categoryLabels()"
                [series]="categorySeries()"
                [horizontal]="true"
                [height]="Math.max(180, d.expensesByCategory.length * 38)"
                ariaLabel="Expenses by category"
              />
            </div>
          } @else {
            <app-empty-state icon="receipt-text" title="No expenses recorded" />
          }
        </div>
      </section>

      <!-- Requirement progress + recent activity -->
      <section class="mt-4 grid gap-4 lg:grid-cols-5">
        <div class="card min-w-0 p-5 lg:col-span-3">
          <div class="flex items-center justify-between">
            <h2 class="section-title">Requirement progress</h2>
            @if (auth.isAdmin()) {
              <a routerLink="/requirements" class="text-sm font-semibold text-pine-700 hover:underline">Manage</a>
            }
          </div>
          @if (d.requirements.length) {
            <ul class="mt-4 space-y-4">
              @for (r of d.requirements; track r.id) {
                <li>
                  <div class="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <span class="min-w-0 truncate text-sm font-medium text-slate-800">{{ r.title }}</span>
                    <span class="tabular text-xs text-slate-500">{{ r.receivedAmount | inr }} / {{ r.targetAmount | inr }}</span>
                  </div>
                  <app-progress [value]="r.percent" />
                </li>
              }
            </ul>
          } @else {
            <app-empty-state icon="gift" title="No requirements yet">
              @if (auth.isAdmin()) {
                <a routerLink="/requirements" class="btn-primary">Create requirement</a>
              }
            </app-empty-state>
          }
        </div>

        <div class="card min-w-0 p-5 lg:col-span-2">
          <div class="flex items-center justify-between">
            <h2 class="section-title">Recent contributions</h2>
            @if (auth.isAdmin()) {
              <a routerLink="/contributors" class="text-sm font-semibold text-pine-700 hover:underline">All</a>
            }
          </div>
          @if (d.recentContributions.length) {
            <ul class="mt-3 divide-y divide-slate-100">
              @for (c of d.recentContributions; track c.id) {
                <li class="flex items-center gap-3 py-2.5">
                  <div class="flex size-9 shrink-0 items-center justify-center rounded-full bg-pine-50 text-xs font-bold text-pine-700">
                    {{ c.contributorName.charAt(0).toUpperCase() }}
                  </div>
                  <div class="min-w-0 flex-1">
                    <p class="truncate text-sm font-medium">{{ c.contributorName }}</p>
                    <p class="truncate text-xs text-slate-500">{{ c.requirementTitle }} · {{ c.paymentMethod | method }} · {{ c.contributionDate | day }}</p>
                  </div>
                  <span class="tabular text-sm font-semibold text-pine-700">+{{ c.amount | inr }}</span>
                </li>
              }
            </ul>
          } @else {
            <app-empty-state icon="hand-coins" title="No contributions yet">
              @if (auth.isAdmin()) {
                <a routerLink="/add-contribution" class="btn-primary">Add contribution</a>
              }
            </app-empty-state>
          }
        </div>
      </section>
    } @else if (loading()) {
      <app-loading label="Loading dashboard…" />
    }
  `,
})
export class DashboardPage implements OnInit {
  private api = inject(ApiService);
  protected auth = inject(AuthService);
  protected settings = inject(SettingsStore).settings;
  protected readonly Math = Math;

  protected data = signal<DashboardData | null>(null);
  protected loading = signal(true);
  protected error = signal<string | null>(null);

  protected fmt = formatInr;

  protected monthLabels = computed(() => (this.data()?.monthly ?? []).map((m) => monthLabel(m.month)));
  protected monthlySeries = computed<BarSeries[]>(() => {
    const m = this.data()?.monthly ?? [];
    return [
      { label: 'Received', data: m.map((x) => x.contributions), color: CHART_COLORS.received },
      { label: 'Expenses', data: m.map((x) => x.expenses), color: CHART_COLORS.expenses },
    ];
  });
  protected categoryLabels = computed(() => (this.data()?.expensesByCategory ?? []).map((c) => c.category));
  protected categorySeries = computed<BarSeries[]>(() => [
    { label: 'Spent', data: (this.data()?.expensesByCategory ?? []).map((c) => c.total), color: CHART_COLORS.received },
  ]);

  ngOnInit() {
    void this.load();
  }

  protected async load() {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.data.set(await this.api.dashboard());
    } catch (err) {
      this.error.set(errorMessage(err, 'Could not load the dashboard.'));
    } finally {
      this.loading.set(false);
    }
  }
}
