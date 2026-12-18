import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';
import { ContributionFormComponent } from '../components/contribution-form.component';
import { ModalComponent } from '../components/modal.component';
import { RequirementFormComponent } from '../components/requirement-form.component';
import {
  EmptyStateComponent,
  ErrorBannerComponent,
  LoadingComponent,
  ProgressComponent,
  StatusBadgeComponent,
} from '../components/widgets.components';
import type { Contribution, Contributor, Requirement, RequirementStatus } from '../models/models';
import { ApiService, errorMessage } from '../services/api.service';
import { AuthService } from '../services/auth.service';
import { UiService } from '../services/ui.service';
import { DayPipe, InrPipe, MethodPipe, formatInr } from '../shared/pipes';

type Filter = 'all' | RequirementStatus;
const COLLAPSED_COUNT = 4;

@Component({
  selector: 'app-requirements-page',
  imports: [
    FormsModule,
    LucideDynamicIcon,
    ModalComponent,
    ContributionFormComponent,
    RequirementFormComponent,
    ProgressComponent,
    StatusBadgeComponent,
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
        <h1 class="page-title">Contribution Requirements</h1>
        <p class="mt-1 text-sm text-slate-500">Each Christmas need, its target, and everyone who contributed towards it.</p>
      </div>
      @if (auth.isAdmin()) {
        <button type="button" class="btn-primary" (click)="openRequirementForm(null)">
          <svg lucideIcon="plus" class="size-4"></svg> New requirement
        </button>
      }
    </div>

    <!-- Totals strip -->
    <div class="mt-5 grid grid-cols-3 divide-x divide-slate-100 rounded-2xl border border-slate-200/70 bg-white shadow-soft">
      <div class="p-3 sm:p-4">
        <p class="text-xs text-slate-500 sm:text-sm">Target</p>
        <p class="tabular truncate text-base font-bold sm:text-xl">{{ totals().target | inr }}</p>
      </div>
      <div class="p-3 sm:p-4">
        <p class="text-xs text-slate-500 sm:text-sm">Received</p>
        <p class="tabular truncate text-base font-bold text-pine-700 sm:text-xl">{{ totals().received | inr }}</p>
      </div>
      <div class="p-3 sm:p-4">
        <p class="text-xs text-slate-500 sm:text-sm">Pending</p>
        <p class="tabular truncate text-base font-bold text-berry-600 sm:text-xl">{{ totals().pending | inr }}</p>
      </div>
    </div>

    <!-- Filters -->
    <div class="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
      <div class="flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
        @for (f of filters; track f.value) {
          <button
            type="button"
            class="rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition"
            [class]="filter() === f.value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'"
            (click)="filter.set(f.value)"
          >
            {{ f.label }} <span class="tabular text-xs text-slate-400">{{ countFor(f.value) }}</span>
          </button>
        }
      </div>
      <div class="relative sm:ml-auto sm:w-72">
        <svg lucideIcon="search" class="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400"></svg>
        <input class="input py-2 pl-10" placeholder="Search requirements or contributors" [ngModel]="search()" (ngModelChange)="search.set($event)" />
      </div>
    </div>

    @if (error()) {
      <div class="mt-5"><app-error-banner [message]="error()!"><button class="btn-secondary" (click)="load()">Retry</button></app-error-banner></div>
    }

    @if (loading() && !items().length) {
      <app-loading label="Loading requirements…" />
    } @else if (!items().length && !error()) {
      <div class="card mt-5">
        <app-empty-state icon="gift" title="No contribution requirements yet" message="Create a requirement such as “Christmas Decoration — ₹200”, then add contributors to it.">
          @if (auth.isAdmin()) {
            <button class="btn-primary" (click)="openRequirementForm(null)"><svg lucideIcon="plus" class="size-4"></svg> New requirement</button>
          }
        </app-empty-state>
      </div>
    } @else if (!visible().length) {
      <div class="card mt-5"><app-empty-state icon="search" title="Nothing matches" message="Try a different filter or search term." /></div>
    }

    <!-- Requirement cards -->
    <div class="mt-5 grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
      @for (r of visible(); track r.id) {
        <article class="card flex flex-col overflow-hidden">
          <div class="h-1" [class]="r.status === 'completed' ? 'bg-pine-600' : r.status === 'partial' ? 'bg-gold-500' : 'bg-berry-500'"></div>
          <div class="flex flex-1 flex-col p-4 sm:p-5">
            <header class="flex items-start gap-3">
              <div class="min-w-0 flex-1">
                <h2 class="text-lg leading-snug font-semibold break-words">{{ r.title }}</h2>
                <p class="tabular mt-0.5 text-sm text-slate-500">Target <b class="text-slate-800">{{ r.targetAmount | inr }}</b></p>
              </div>
              <app-status-badge [status]="r.status" />
              @if (auth.isAdmin()) {
                <div class="relative -mr-2 -mt-1">
                  <button type="button" class="icon-btn" (click)="toggleMenu(r.id)" aria-label="Requirement actions">
                    <svg lucideIcon="ellipsis" class="size-5"></svg>
                  </button>
                  @if (menuFor() === r.id) {
                    <div class="fixed inset-0 z-10" (click)="menuFor.set(null)"></div>
                    <div class="absolute right-0 z-20 mt-1 w-44 rounded-xl border border-slate-200 bg-white py-1 shadow-lift">
                      <button type="button" class="flex w-full items-center gap-2 px-3.5 py-2 text-sm hover:bg-slate-50" (click)="openRequirementForm(r)">
                        <svg lucideIcon="pencil" class="size-4 text-slate-500"></svg> Edit requirement
                      </button>
                      <button type="button" class="flex w-full items-center gap-2 px-3.5 py-2 text-sm text-berry-600 hover:bg-berry-50" (click)="deleteRequirement(r)">
                        <svg lucideIcon="trash" class="size-4"></svg> Delete
                      </button>
                    </div>
                  }
                </div>
              }
            </header>

            @if (r.description) {
              <p class="mt-2 text-sm text-slate-500">{{ r.description }}</p>
            }

            <div class="mt-4">
              <app-progress [value]="r.percent" [thick]="true" />
              <div class="mt-2.5 grid grid-cols-2 gap-2 text-sm">
                <div class="rounded-xl bg-pine-50 px-3 py-2">
                  <p class="text-xs text-pine-700">Received</p>
                  <p class="tabular font-bold text-pine-800">{{ r.receivedAmount | inr }}</p>
                </div>
                <div class="rounded-xl px-3 py-2" [class]="r.pendingAmount > 0 ? 'bg-berry-50' : 'bg-slate-50'">
                  <p class="text-xs" [class]="r.pendingAmount > 0 ? 'text-berry-700' : 'text-slate-500'">Pending</p>
                  <p class="tabular font-bold" [class]="r.pendingAmount > 0 ? 'text-berry-700' : 'text-slate-700'">{{ r.pendingAmount | inr }}</p>
                </div>
              </div>
              @if (r.excessAmount > 0) {
                <p class="mt-2 flex items-center gap-1.5 text-xs font-medium text-pine-700">
                  <svg lucideIcon="sparkles" class="size-3.5"></svg> {{ r.excessAmount | inr }} collected above target
                </p>
              }
            </div>

            <!-- Contributors for this requirement -->
            <div class="mt-4 flex-1">
              <p class="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                Contributors · {{ r.contributions.length }} {{ r.contributions.length === 1 ? 'entry' : 'entries' }}
              </p>
              @if (r.contributions.length) {
                <ul class="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-100">
                  @for (c of shownContributions(r); track c.id) {
                    <li class="flex items-center gap-2 py-2 pr-1 pl-3">
                      <div class="min-w-0 flex-1">
                        <p class="truncate text-sm font-medium text-slate-800">{{ c.contributorName }}</p>
                        <p class="truncate text-xs text-slate-500">{{ c.contributionDate | day }} · {{ c.paymentMethod | method }}@if (c.notes) { · {{ c.notes }}}</p>
                      </div>
                      <span class="tabular shrink-0 text-sm font-semibold">{{ c.amount | inr }}</span>
                      @if (auth.isAdmin()) {
                        <button type="button" class="icon-btn size-8" (click)="editContribution(r, c)" [attr.aria-label]="'Edit ' + c.contributorName + ' contribution'">
                          <svg lucideIcon="pencil" class="size-4"></svg>
                        </button>
                        <button type="button" class="icon-btn size-8 hover:bg-berry-50 hover:text-berry-600" (click)="deleteContribution(c)" [attr.aria-label]="'Delete ' + c.contributorName + ' contribution'">
                          <svg lucideIcon="trash" class="size-4"></svg>
                        </button>
                      }
                    </li>
                  }
                </ul>
                @if (r.contributions.length > collapsedCount) {
                  <button type="button" class="mt-2 flex items-center gap-1 text-xs font-semibold text-pine-700" (click)="toggleExpanded(r.id)">
                    <svg [lucideIcon]="expanded().has(r.id) ? 'chevron-up' : 'chevron-down'" class="size-4"></svg>
                    {{ expanded().has(r.id) ? 'Show fewer' : 'Show all ' + r.contributions.length }}
                  </button>
                }
              } @else {
                <p class="mt-2 rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center text-sm text-slate-500">No contributions yet.</p>
              }
            </div>

            @if (auth.isAdmin()) {
              <button type="button" class="btn-accent mt-4 w-full py-3 text-[15px]" (click)="addContributor(r)">
                <svg lucideIcon="user-plus" class="size-5"></svg> Add Contributor
              </button>
            }
          </div>
        </article>
      }
    </div>

    <!-- Add / edit contribution -->
    <app-modal
      [open]="contribModal() !== null"
      [title]="contribModal()?.editing ? 'Edit contribution' : 'Add contributor'"
      [subtitle]="contribModal()?.requirement?.title ?? null"
      (closed)="contribModal.set(null)"
    >
      @if (contribModal(); as m) {
        <app-contribution-form
          [requirements]="items()"
          [contributors]="contributors()"
          [lockedRequirementId]="m.editing ? null : m.requirement.id"
          [editing]="m.editing"
          (saved)="onContributionSaved()"
          (cancelled)="contribModal.set(null)"
        />
      }
    </app-modal>

    <!-- Create / edit requirement -->
    <app-modal [open]="reqModal() !== null" [title]="reqModal()?.editing ? 'Edit requirement' : 'New contribution requirement'" (closed)="reqModal.set(null)">
      @if (reqModal(); as m) {
        <app-requirement-form [editing]="m.editing" (saved)="onRequirementSaved()" (cancelled)="reqModal.set(null)" />
      }
    </app-modal>
  `,
})
export class RequirementsPage implements OnInit {
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected auth = inject(AuthService);

  protected readonly collapsedCount = COLLAPSED_COUNT;
  protected readonly filters: { value: Filter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'pending', label: 'Pending' },
    { value: 'partial', label: 'Partially paid' },
    { value: 'completed', label: 'Completed' },
  ];

  protected items = signal<Requirement[]>([]);
  protected contributors = signal<Contributor[]>([]);
  protected loading = signal(true);
  protected error = signal<string | null>(null);
  protected filter = signal<Filter>('all');
  protected search = signal('');
  protected expanded = signal(new Set<number>());
  protected menuFor = signal<number | null>(null);
  protected contribModal = signal<{ requirement: Requirement; editing: Contribution | null } | null>(null);
  protected reqModal = signal<{ editing: Requirement | null } | null>(null);

  protected visible = computed(() => {
    const term = this.search().trim().toLowerCase();
    return this.items().filter(
      (r) =>
        (this.filter() === 'all' || r.status === this.filter()) &&
        (!term ||
          r.title.toLowerCase().includes(term) ||
          (r.description ?? '').toLowerCase().includes(term) ||
          r.contributions.some((c) => c.contributorName.toLowerCase().includes(term))),
    );
  });

  protected totals = computed(() => {
    const list = this.items();
    const s = (f: (r: Requirement) => number) => Math.round(list.reduce((a, r) => a + f(r), 0) * 100) / 100;
    return { target: s((r) => r.targetAmount), received: s((r) => r.receivedAmount), pending: s((r) => r.pendingAmount) };
  });

  ngOnInit() {
    void this.load();
  }

  protected async load() {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [reqs, people] = await Promise.all([this.api.requirements(), this.api.contributors()]);
      this.items.set(reqs);
      this.contributors.set(people);
    } catch (err) {
      this.error.set(errorMessage(err, 'Could not load requirements.'));
    } finally {
      this.loading.set(false);
    }
  }

  protected countFor(f: Filter) {
    return f === 'all' ? this.items().length : this.items().filter((r) => r.status === f).length;
  }

  protected shownContributions(r: Requirement) {
    return this.expanded().has(r.id) ? r.contributions : r.contributions.slice(0, COLLAPSED_COUNT);
  }

  protected toggleExpanded(id: number) {
    this.expanded.update((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  protected toggleMenu(id: number) {
    this.menuFor.update((cur) => (cur === id ? null : id));
  }

  protected addContributor(r: Requirement) {
    this.contribModal.set({ requirement: r, editing: null });
  }

  protected editContribution(r: Requirement, c: Contribution) {
    this.contribModal.set({ requirement: r, editing: c });
  }

  protected openRequirementForm(r: Requirement | null) {
    this.menuFor.set(null);
    this.reqModal.set({ editing: r });
  }

  protected async onContributionSaved() {
    // Keep the modal open after adding so several contributors can be entered in a row; close after editing.
    if (this.contribModal()?.editing) this.contribModal.set(null);
    await this.load();
    const open = this.contribModal();
    if (open) {
      const fresh = this.items().find((x) => x.id === open.requirement.id);
      if (fresh) this.contribModal.set({ requirement: fresh, editing: null });
    }
  }

  protected async onRequirementSaved() {
    this.reqModal.set(null);
    await this.load();
  }

  protected async deleteContribution(c: Contribution) {
    const ok = await this.ui.confirm({
      title: 'Delete contribution?',
      message: `${c.contributorName}'s contribution of ${formatInr(c.amount)} towards “${c.requirementTitle}” will be removed and totals recalculated.`,
      confirmText: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await this.api.deleteContribution(c.id);
      this.ui.success('Contribution deleted.');
      this.ui.dataChanged();
      await this.load();
    } catch (err) {
      this.ui.error(errorMessage(err));
    }
  }

  protected async deleteRequirement(r: Requirement) {
    this.menuFor.set(null);
    const n = r.contributions.length;
    const ok = await this.ui.confirm({
      title: `Delete “${r.title}”?`,
      message: n
        ? `This requirement has ${n} contribution ${n === 1 ? 'entry' : 'entries'} totalling ${formatInr(r.receivedAmount)}. They will be permanently deleted too.`
        : 'This requirement will be permanently deleted.',
      confirmText: n ? 'Delete everything' : 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await this.api.deleteRequirement(r.id, n > 0);
      this.ui.success('Requirement deleted.');
      this.ui.dataChanged();
      await this.load();
    } catch (err) {
      this.ui.error(errorMessage(err));
    }
  }
}
