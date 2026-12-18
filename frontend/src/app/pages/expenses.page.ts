import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';
import { BarChartComponent, CHART_COLORS, type BarSeries } from '../components/chart.component';
import { ExpenseFormComponent } from '../components/expense-form.component';
import { ModalComponent } from '../components/modal.component';
import { EmptyStateComponent, ErrorBannerComponent, LoadingComponent } from '../components/widgets.components';
import { EXPENSE_CATEGORIES, PAYMENT_METHODS, type Expense } from '../models/models';
import { ApiService, errorMessage } from '../services/api.service';
import { AuthService } from '../services/auth.service';
import { UiService } from '../services/ui.service';
import { DayPipe, InrPipe, MethodPipe, formatInr, monthLabel } from '../shared/pipes';

@Component({
  selector: 'app-expenses-page',
  imports: [
    FormsModule,
    LucideDynamicIcon,
    BarChartComponent,
    ExpenseFormComponent,
    ModalComponent,
    EmptyStateComponent,
    LoadingComponent,
    ErrorBannerComponent,
    InrPipe,
    DayPipe,
    MethodPipe,
  ],
  template: `
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="page-title">Expense Management</h1>
        <p class="mt-1 text-sm text-slate-500">Every rupee spent on Christmas, with receipts.</p>
      </div>
      @if (auth.isAdmin()) {
        <button type="button" class="btn-accent" (click)="openForm(null)">
          <svg lucideIcon="plus" class="size-4"></svg> Add expense
        </button>
      }
    </div>

    <!-- Totals -->
    <div class="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
      <div class="card p-4">
        <p class="text-xs text-slate-500 sm:text-sm">{{ hasFilters() ? 'Filtered total' : 'Total expenses' }}</p>
        <p class="tabular truncate text-lg font-bold text-berry-600 sm:text-2xl">{{ total() | inr }}</p>
      </div>
      <div class="card p-4">
        <p class="text-xs text-slate-500 sm:text-sm">Transactions</p>
        <p class="tabular text-lg font-bold sm:text-2xl">{{ items().length }}</p>
      </div>
      <div class="card p-4">
        <p class="text-xs text-slate-500 sm:text-sm">Largest category</p>
        <p class="truncate text-base font-bold sm:text-lg">{{ byCategory()[0]?.category ?? '—' }}</p>
      </div>
      <div class="card p-4">
        <p class="text-xs text-slate-500 sm:text-sm">Average expense</p>
        <p class="tabular truncate text-lg font-bold sm:text-2xl">{{ (items().length ? total() / items().length : 0) | inr }}</p>
      </div>
    </div>

    <!-- Filters -->
    <div class="card mt-4 p-3 sm:p-4">
      <div class="flex items-center justify-between lg:hidden">
        <button type="button" class="flex items-center gap-2 text-sm font-semibold text-slate-700" (click)="filtersOpen.set(!filtersOpen())">
          <svg lucideIcon="funnel" class="size-4"></svg> Filters
          @if (hasFilters()) {
            <span class="chip bg-pine-100 text-pine-800">On</span>
          }
          <svg [lucideIcon]="filtersOpen() ? 'chevron-up' : 'chevron-down'" class="size-4 text-slate-400"></svg>
        </button>
        @if (hasFilters()) {
          <button type="button" class="text-xs font-semibold text-berry-600" (click)="clearFilters()">Clear</button>
        }
      </div>
      <div class="mt-3 gap-3 sm:grid-cols-2 lg:mt-0 lg:grid lg:grid-cols-6" [class]="filtersOpen() ? 'grid' : 'hidden'">
        <div class="relative lg:col-span-2">
          <svg lucideIcon="search" class="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400"></svg>
          <input class="input py-2 pl-10" placeholder="Search title, vendor…" [ngModel]="search()" (ngModelChange)="search.set($event); reloadSoon()" aria-label="Search expenses" />
        </div>
        <select class="input py-2" [ngModel]="category()" (ngModelChange)="category.set($event); load()" aria-label="Category">
          <option value="">All categories</option>
          @for (c of categories; track c) {
            <option [value]="c">{{ c }}</option>
          }
        </select>
        <select class="input py-2" [ngModel]="method()" (ngModelChange)="method.set($event); load()" aria-label="Payment method">
          <option value="">All payment modes</option>
          @for (m of methods; track m.value) {
            <option [value]="m.value">{{ m.label }}</option>
          }
        </select>
        <input class="input py-2" type="date" [ngModel]="from()" (ngModelChange)="from.set($event); load()" aria-label="From date" title="From date" />
        <input class="input py-2" type="date" [ngModel]="to()" (ngModelChange)="to.set($event); load()" aria-label="To date" title="To date" />
      </div>
      @if (hasFilters()) {
        <button type="button" class="mt-3 hidden text-xs font-semibold text-berry-600 hover:underline lg:inline-block" (click)="clearFilters()">Clear filters</button>
      }
    </div>

    @if (error()) {
      <div class="mt-4"><app-error-banner [message]="error()!"><button class="btn-secondary" (click)="load()">Retry</button></app-error-banner></div>
    }

    <!-- Charts (follow the active filters) -->
    @if (items().length) {
      <div class="mt-4 grid gap-4 lg:grid-cols-2">
        <div class="card p-5">
          <h2 class="section-title">Monthly expenses</h2>
          <p class="text-sm text-slate-500">Total spent per month</p>
          <div class="mt-4"><app-bar-chart [labels]="monthly().labels" [series]="monthly().series" [height]="230" ariaLabel="Monthly expenses" /></div>
        </div>
        <div class="card p-5">
          <h2 class="section-title">Category-wise expenses</h2>
          <p class="text-sm text-slate-500">Total spent per category</p>
          <div class="mt-4">
            <app-bar-chart [labels]="categoryChart().labels" [series]="categoryChart().series" [horizontal]="true" [height]="Math.max(180, byCategory().length * 36)" ariaLabel="Expenses by category" />
          </div>
        </div>
      </div>
    }

    <!-- History -->
    @if (loading() && !items().length) {
      <app-loading label="Loading expenses…" />
    } @else if (!items().length && !error()) {
      <div class="card mt-4">
        <app-empty-state icon="receipt-text" [title]="hasFilters() ? 'No expenses match these filters' : 'No expenses yet'" [message]="hasFilters() ? null : 'Record decoration, gifts, food and other Christmas spending here.'">
          @if (auth.isAdmin() && !hasFilters()) {
            <button class="btn-accent" (click)="openForm(null)"><svg lucideIcon="plus" class="size-4"></svg> Add expense</button>
          }
        </app-empty-state>
      </div>
    } @else {
      <div class="card mt-4 hidden overflow-hidden md:block">
        <table class="w-full text-left text-sm">
          <thead class="border-b border-slate-100 bg-slate-50/60 text-xs tracking-wide text-slate-500 uppercase">
            <tr>
              <th class="px-5 py-3 font-semibold">Date</th>
              <th class="px-5 py-3 font-semibold">Expense</th>
              <th class="px-5 py-3 font-semibold">Category</th>
              <th class="px-5 py-3 font-semibold">Paid to</th>
              <th class="px-5 py-3 font-semibold">Mode</th>
              <th class="px-5 py-3 text-right font-semibold">Amount</th>
              <th class="px-3 py-3"></th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            @for (e of items(); track e.id) {
              <tr class="hover:bg-slate-50/60">
                <td class="px-5 py-3 whitespace-nowrap text-slate-500">{{ e.expenseDate | day }}</td>
                <td class="max-w-64 px-5 py-3">
                  <p class="truncate font-medium">{{ e.title }}</p>
                  @if (e.description) {
                    <p class="truncate text-xs text-slate-500">{{ e.description }}</p>
                  }
                </td>
                <td class="px-5 py-3"><span class="chip bg-slate-100 text-slate-700">{{ e.category }}</span></td>
                <td class="max-w-40 truncate px-5 py-3 text-slate-600">{{ e.paidTo || '—' }}</td>
                <td class="px-5 py-3 text-slate-600">{{ e.paymentMethod | method }}</td>
                <td class="tabular px-5 py-3 text-right font-semibold text-berry-600">{{ e.amount | inr }}</td>
                <td class="px-3 py-2 text-right whitespace-nowrap">
                  @if (e.receiptUrl) {
                    <a class="icon-btn" [href]="e.receiptUrl" target="_blank" rel="noopener" aria-label="View receipt" title="View receipt"><svg lucideIcon="paperclip" class="size-4"></svg></a>
                  }
                  @if (auth.isAdmin()) {
                    <button type="button" class="icon-btn" (click)="openForm(e)" aria-label="Edit expense"><svg lucideIcon="pencil" class="size-4"></svg></button>
                    <button type="button" class="icon-btn hover:bg-berry-50 hover:text-berry-600" (click)="remove(e)" aria-label="Delete expense"><svg lucideIcon="trash" class="size-4"></svg></button>
                  }
                </td>
              </tr>
            }
          </tbody>
          <tfoot class="border-t border-slate-200 bg-slate-50/60">
            <tr>
              <td class="px-5 py-3 font-semibold" colspan="5">{{ items().length }} transactions</td>
              <td class="tabular px-5 py-3 text-right font-bold text-berry-700">{{ total() | inr }}</td>
              <td></td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div class="mt-4 space-y-2.5 md:hidden">
        @for (e of items(); track e.id) {
          <article class="card p-3.5">
            <div class="flex items-start gap-3">
              <div class="min-w-0 flex-1">
                <p class="font-semibold break-words">{{ e.title }}</p>
                <p class="mt-0.5 text-xs text-slate-500">{{ e.expenseDate | day }} · {{ e.paymentMethod | method }}@if (e.paidTo) { · {{ e.paidTo }}}</p>
              </div>
              <span class="tabular font-bold text-berry-600">{{ e.amount | inr }}</span>
            </div>
            <div class="mt-2.5 flex items-center gap-1">
              <span class="chip bg-slate-100 text-slate-700">{{ e.category }}</span>
              <span class="flex-1"></span>
              @if (e.receiptUrl) {
                <a class="icon-btn" [href]="e.receiptUrl" target="_blank" rel="noopener" aria-label="View receipt"><svg lucideIcon="paperclip" class="size-4"></svg></a>
              }
              @if (auth.isAdmin()) {
                <button type="button" class="icon-btn" (click)="openForm(e)" aria-label="Edit expense"><svg lucideIcon="pencil" class="size-4"></svg></button>
                <button type="button" class="icon-btn hover:bg-berry-50 hover:text-berry-600" (click)="remove(e)" aria-label="Delete expense"><svg lucideIcon="trash" class="size-4"></svg></button>
              }
            </div>
          </article>
        }
        <p class="tabular px-1 text-sm text-slate-500">{{ items().length }} transactions · {{ total() | inr }}</p>
      </div>
    }

    <app-modal [open]="modal() !== null" [title]="modal()?.editing ? 'Edit expense' : 'Add expense'" (closed)="modal.set(null)">
      @if (modal(); as m) {
        <app-expense-form [editing]="m.editing" (saved)="onSaved()" (cancelled)="modal.set(null)" />
      }
    </app-modal>
  `,
})
export class ExpensesPage implements OnInit {
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected auth = inject(AuthService);
  protected readonly Math = Math;
  protected readonly categories = EXPENSE_CATEGORIES;
  protected readonly methods = PAYMENT_METHODS;

  protected items = signal<Expense[]>([]);
  protected loading = signal(true);
  protected error = signal<string | null>(null);
  protected modal = signal<{ editing: Expense | null } | null>(null);
  protected filtersOpen = signal(false);

  protected search = signal('');
  protected category = signal('');
  protected method = signal('');
  protected from = signal('');
  protected to = signal('');
  protected hasFilters = computed(() => !!(this.search() || this.category() || this.method() || this.from() || this.to()));

  protected total = computed(() => Math.round(this.items().reduce((a, e) => a + e.amount, 0) * 100) / 100);

  protected byCategory = computed(() => {
    const map = new Map<string, number>();
    for (const e of this.items()) map.set(e.category, (map.get(e.category) ?? 0) + e.amount);
    return [...map.entries()].map(([category, total]) => ({ category, total: Math.round(total * 100) / 100 })).sort((a, b) => b.total - a.total);
  });

  protected categoryChart = computed(() => ({
    labels: this.byCategory().map((c) => c.category),
    series: [{ label: 'Spent', data: this.byCategory().map((c) => c.total), color: CHART_COLORS.received }] as BarSeries[],
  }));

  protected monthly = computed(() => {
    const map = new Map<string, number>();
    for (const e of this.items()) {
      const m = e.expenseDate.slice(0, 7);
      map.set(m, (map.get(m) ?? 0) + e.amount);
    }
    const months = [...map.keys()].sort();
    return {
      labels: months.map(monthLabel),
      series: [{ label: 'Expenses', data: months.map((m) => Math.round(map.get(m)! * 100) / 100), color: CHART_COLORS.expenses }] as BarSeries[],
    };
  });

  private timer: ReturnType<typeof setTimeout> | null = null;

  ngOnInit() {
    void this.load();
  }

  protected async load() {
    if (this.from() && this.to() && this.from() > this.to()) {
      this.error.set('The “from” date is after the “to” date.');
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    try {
      this.items.set(
        await this.api.expenses({ search: this.search(), category: this.category(), paymentMethod: this.method(), from: this.from(), to: this.to() }),
      );
    } catch (err) {
      this.error.set(errorMessage(err, 'Could not load expenses.'));
    } finally {
      this.loading.set(false);
    }
  }

  protected reloadSoon() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.load(), 300);
  }

  protected clearFilters() {
    this.search.set('');
    this.category.set('');
    this.method.set('');
    this.from.set('');
    this.to.set('');
    void this.load();
  }

  protected openForm(e: Expense | null) {
    this.modal.set({ editing: e });
  }

  protected async onSaved() {
    this.modal.set(null);
    await this.load();
  }

  protected async remove(e: Expense) {
    const ok = await this.ui.confirm({
      title: 'Delete expense?',
      message: `“${e.title}” (${formatInr(e.amount)}) will be permanently deleted${e.receiptUrl ? ' along with its receipt' : ''}.`,
      confirmText: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await this.api.deleteExpense(e.id);
      this.ui.success('Expense deleted.');
      this.ui.dataChanged();
      await this.load();
    } catch (err) {
      this.ui.error(errorMessage(err));
    }
  }
}
