import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { BarChartComponent, CHART_COLORS, type BarSeries } from '../components/chart.component';
import { ErrorBannerComponent, LoadingComponent, ProgressComponent, StatusBadgeComponent } from '../components/widgets.components';
import { STATUS_META, methodLabel, type FinancialReport } from '../models/models';
import { ApiService, errorMessage } from '../services/api.service';
import { SettingsStore } from '../services/settings.store';
import { DayPipe, InrPipe, MethodPipe, monthLabel } from '../shared/pipes';

function toCsv(rows: (string | number)[][]): string {
  return rows.map((r) => r.map((v) => (typeof v === 'number' ? String(v) : `"${String(v ?? '').replace(/"/g, '""')}"`)).join(',')).join('\r\n');
}

@Component({
  selector: 'app-reports-page',
  imports: [LucideDynamicIcon, BarChartComponent, ProgressComponent, StatusBadgeComponent, LoadingComponent, ErrorBannerComponent, InrPipe, DayPipe, MethodPipe],
  template: `
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p class="text-sm font-medium text-berry-600">{{ settings().churchName }} · Christmas {{ settings().eventYear }}</p>
        <h1 class="page-title">Financial Reports</h1>
        @if (report(); as r) {
          <p class="mt-1 text-xs text-slate-500">Generated {{ r.generatedAt | day: true }} from live data</p>
        }
      </div>
      <div class="no-print flex flex-wrap gap-2">
        <button type="button" class="btn-secondary" (click)="exportRequirements()" [disabled]="!report()"><svg lucideIcon="download" class="size-4"></svg> Requirements CSV</button>
        <button type="button" class="btn-secondary" (click)="exportContributions()" [disabled]="!report()"><svg lucideIcon="download" class="size-4"></svg> Contributions CSV</button>
        <button type="button" class="btn-secondary" (click)="print()" [disabled]="!report()"><svg lucideIcon="printer" class="size-4"></svg> Print</button>
      </div>
    </div>

    @if (error()) {
      <div class="mt-5"><app-error-banner [message]="error()!"><button class="btn-secondary" (click)="load()">Retry</button></app-error-banner></div>
    }

    @if (report(); as r) {
      <!-- The equation -->
      <section class="card mt-5 p-5 sm:p-6">
        <h2 class="section-title">Available balance</h2>
        <p class="text-sm text-slate-500">Only money actually received is counted. Pending amounts are excluded.</p>
        <div class="mt-5 grid items-center gap-3 sm:grid-cols-[1fr_auto_1fr_auto_1fr]">
          <div class="rounded-2xl bg-pine-50 p-4">
            <p class="text-xs font-medium text-pine-700">Total contributions received</p>
            <p class="tabular mt-1 text-2xl font-bold text-pine-800">{{ r.summary.totalReceived | inr }}</p>
          </div>
          <span class="text-center text-2xl font-light text-slate-400">−</span>
          <div class="rounded-2xl bg-berry-50 p-4">
            <p class="text-xs font-medium text-berry-700">Total expenses</p>
            <p class="tabular mt-1 text-2xl font-bold text-berry-700">{{ r.summary.totalExpenses | inr }}</p>
          </div>
          <span class="text-center text-2xl font-light text-slate-400">=</span>
          <div class="rounded-2xl bg-pine-800 p-4 text-white">
            <p class="text-xs font-medium text-pine-200">Available balance</p>
            <p class="tabular mt-1 text-2xl font-bold">{{ r.summary.remainingBalance | inr }}</p>
          </div>
        </div>
        <div class="mt-6 grid gap-4 sm:grid-cols-3">
          <div>
            <p class="text-sm text-slate-500">Total target</p>
            <p class="tabular text-lg font-semibold">{{ r.summary.totalTarget | inr }}</p>
          </div>
          <div>
            <p class="text-sm text-slate-500">Still pending (not received)</p>
            <p class="tabular text-lg font-semibold text-berry-600">{{ r.summary.totalPending | inr }}</p>
          </div>
          <div>
            <p class="text-sm text-slate-500">Contribution completion</p>
            <p class="tabular text-lg font-semibold">{{ r.summary.completionPercent }}%</p>
            <div class="mt-1.5"><app-progress [value]="r.summary.completionPercent" /></div>
          </div>
        </div>
      </section>

      <!-- Requirement breakdown -->
      <section class="card mt-4 overflow-hidden">
        <div class="p-5 pb-3">
          <h2 class="section-title">Requirement breakdown</h2>
          <p class="text-sm text-slate-500">
            {{ r.summary.completedCount }} completed · {{ r.summary.partialCount }} partially paid · {{ r.summary.pendingCount }} pending
          </p>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full min-w-[640px] text-left text-sm">
            <thead class="border-y border-slate-100 bg-slate-50/60 text-xs tracking-wide text-slate-500 uppercase">
              <tr>
                <th class="px-5 py-3 font-semibold">Requirement</th>
                <th class="px-5 py-3 text-right font-semibold">Target</th>
                <th class="px-5 py-3 text-right font-semibold">Received</th>
                <th class="px-5 py-3 text-right font-semibold">Pending</th>
                <th class="px-5 py-3 text-right font-semibold">People</th>
                <th class="px-5 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              @for (q of r.requirements; track q.id) {
                <tr>
                  <td class="px-5 py-3 font-medium">{{ q.title }}</td>
                  <td class="tabular px-5 py-3 text-right">{{ q.targetAmount | inr }}</td>
                  <td class="tabular px-5 py-3 text-right text-pine-700">{{ q.receivedAmount | inr }}</td>
                  <td class="tabular px-5 py-3 text-right text-berry-600">{{ q.pendingAmount | inr }}</td>
                  <td class="tabular px-5 py-3 text-right">{{ q.contributorCount }}</td>
                  <td class="px-5 py-3"><app-status-badge [status]="q.status" /></td>
                </tr>
              }
            </tbody>
            <tfoot class="border-t border-slate-200 bg-slate-50/60 font-semibold">
              <tr>
                <td class="px-5 py-3">Total</td>
                <td class="tabular px-5 py-3 text-right">{{ r.summary.totalTarget | inr }}</td>
                <td class="tabular px-5 py-3 text-right text-pine-700">{{ r.summary.totalReceived | inr }}</td>
                <td class="tabular px-5 py-3 text-right text-berry-600">{{ r.summary.totalPending | inr }}</td>
                <td class="tabular px-5 py-3 text-right">{{ r.summary.totalContributors }}</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <section class="mt-4 grid gap-4 lg:grid-cols-2">
        <div class="card p-5">
          <h2 class="section-title">Received vs spent by month</h2>
          @if (r.monthly.length) {
            <div class="mt-4"><app-bar-chart [labels]="monthLabels()" [series]="monthlySeries()" [height]="240" ariaLabel="Monthly contributions and expenses" /></div>
            <table class="mt-4 w-full text-sm">
              <thead class="text-xs text-slate-500"><tr><th class="py-1.5 text-left font-medium">Month</th><th class="py-1.5 text-right font-medium">Received</th><th class="py-1.5 text-right font-medium">Expenses</th></tr></thead>
              <tbody class="divide-y divide-slate-100">
                @for (m of r.monthly; track m.month) {
                  <tr><td class="py-1.5">{{ label(m.month) }}</td><td class="tabular py-1.5 text-right">{{ m.contributions | inr }}</td><td class="tabular py-1.5 text-right">{{ m.expenses | inr }}</td></tr>
                }
              </tbody>
            </table>
          } @else {
            <p class="mt-4 text-sm text-slate-500">No transactions yet.</p>
          }
        </div>

        <div class="card p-5">
          <h2 class="section-title">Expenses by category</h2>
          @if (r.expensesByCategory.length) {
            <ul class="mt-4 space-y-3">
              @for (c of r.expensesByCategory; track c.category) {
                <li>
                  <div class="mb-1 flex justify-between gap-3 text-sm">
                    <span class="truncate">{{ c.category }} <span class="text-xs text-slate-400">· {{ c.count }}</span></span>
                    <span class="tabular font-semibold">{{ c.total | inr }}</span>
                  </div>
                  <div class="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div class="h-full rounded-full bg-berry-500" [style.width.%]="r.summary.totalExpenses ? (c.total / r.summary.totalExpenses) * 100 : 0"></div>
                  </div>
                </li>
              }
            </ul>
          } @else {
            <p class="mt-4 text-sm text-slate-500">No expenses recorded.</p>
          }

          <h2 class="section-title mt-7">Contributions by payment mode</h2>
          <ul class="mt-3 divide-y divide-slate-100 text-sm">
            @for (m of r.contributionsByMethod; track m.method) {
              <li class="flex justify-between py-2"><span>{{ m.method | method }}</span><span class="tabular font-semibold">{{ m.total | inr }}</span></li>
            } @empty {
              <li class="py-2 text-slate-500">No contributions yet.</li>
            }
          </ul>
        </div>
      </section>

      <section class="card mt-4 p-5">
        <h2 class="section-title">Top contributors</h2>
        <ol class="mt-3 grid gap-x-8 sm:grid-cols-2">
          @for (c of r.topContributors; track c.id; let i = $index) {
            <li class="flex items-center gap-3 border-b border-slate-100 py-2.5">
              <span class="tabular w-5 text-sm font-semibold text-slate-400">{{ i + 1 }}</span>
              <span class="min-w-0 flex-1 truncate text-sm font-medium">{{ c.name }}</span>
              <span class="text-xs text-slate-500">{{ c.contributionCount }}×</span>
              <span class="tabular text-sm font-semibold text-pine-700">{{ c.totalContributed | inr }}</span>
            </li>
          } @empty {
            <li class="py-2 text-sm text-slate-500">No contributions yet.</li>
          }
        </ol>
      </section>
    } @else if (loading()) {
      <app-loading label="Preparing report…" />
    }
  `,
})
export class ReportsPage implements OnInit {
  private api = inject(ApiService);
  protected settings = inject(SettingsStore).settings;

  protected report = signal<FinancialReport | null>(null);
  protected loading = signal(true);
  protected error = signal<string | null>(null);
  protected label = monthLabel;

  protected monthLabels = computed(() => (this.report()?.monthly ?? []).map((m) => monthLabel(m.month)));
  protected monthlySeries = computed<BarSeries[]>(() => {
    const m = this.report()?.monthly ?? [];
    return [
      { label: 'Received', data: m.map((x) => x.contributions), color: CHART_COLORS.received },
      { label: 'Expenses', data: m.map((x) => x.expenses), color: CHART_COLORS.expenses },
    ];
  });

  ngOnInit() {
    void this.load();
  }

  protected async load() {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.report.set(await this.api.financialReport());
    } catch (err) {
      this.error.set(errorMessage(err, 'Could not load the report.'));
    } finally {
      this.loading.set(false);
    }
  }

  protected print() {
    window.print();
  }

  private download(name: string, rows: (string | number)[][]) {
    const blob = new Blob(['﻿' + toCsv(rows)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }

  protected exportRequirements() {
    const r = this.report();
    if (!r) return;
    this.download(`christmas-requirements-${this.settings().eventYear}.csv`, [
      ['Requirement', 'Target', 'Received', 'Pending', 'Excess', 'Progress %', 'Status', 'Contributors'],
      ...r.requirements.map((q) => [q.title, q.targetAmount, q.receivedAmount, q.pendingAmount, q.excessAmount, q.percent, STATUS_META[q.status].label, q.contributorCount]),
      [],
      ['Total', r.summary.totalTarget, r.summary.totalReceived, r.summary.totalPending],
      ['Total expenses', r.summary.totalExpenses],
      ['Available balance', r.summary.remainingBalance],
    ]);
  }

  protected exportContributions() {
    const r = this.report();
    if (!r) return;
    const rows = r.requirements.flatMap((q) =>
      q.contributions.map((c) => [c.contributionDate, c.contributorName, c.contributorPhone ?? '', q.title, c.amount, methodLabel(c.paymentMethod), c.notes ?? '']),
    );
    this.download(`christmas-contributions-${this.settings().eventYear}.csv`, [
      ['Date', 'Contributor', 'Phone', 'Requirement', 'Amount', 'Payment mode', 'Notes'],
      ...rows.sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
    ]);
  }
}
