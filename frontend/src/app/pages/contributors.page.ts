import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ContributionFormComponent } from '../components/contribution-form.component';
import { ModalComponent } from '../components/modal.component';
import { EmptyStateComponent, ErrorBannerComponent, LoadingComponent } from '../components/widgets.components';
import type { Contribution, Contributor, ContributorDetail, Requirement } from '../models/models';
import { ApiService, errorMessage } from '../services/api.service';
import { AuthService } from '../services/auth.service';
import { UiService } from '../services/ui.service';
import { DayPipe, InrPipe, MethodPipe, formatInr } from '../shared/pipes';

type SortKey = 'name' | 'total' | 'recent';

@Component({
  selector: 'app-contributors-page',
  imports: [
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    LucideDynamicIcon,
    ModalComponent,
    ContributionFormComponent,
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
        <h1 class="page-title">Contributors</h1>
        <p class="mt-1 text-sm text-slate-500">Everyone who has contributed, with their individual contribution history.</p>
      </div>
      @if (auth.isAdmin()) {
        <button type="button" class="btn-primary" (click)="openPersonForm(null)">
          <svg lucideIcon="user-plus" class="size-4"></svg> New contributor
        </button>
      }
    </div>

    <div class="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
      <div class="relative flex-1 sm:max-w-sm">
        <svg lucideIcon="search" class="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400"></svg>
        <input class="input py-2 pl-10" placeholder="Search by name or phone" [ngModel]="search()" (ngModelChange)="search.set($event)" />
      </div>
      <div class="flex items-center gap-2 sm:ml-auto">
        <label for="sort" class="text-sm text-slate-500">Sort</label>
        <select id="sort" class="input w-auto py-2" [ngModel]="sort()" (ngModelChange)="sort.set($event)">
          <option value="name">Name</option>
          <option value="total">Highest total</option>
          <option value="recent">Most recent</option>
        </select>
      </div>
    </div>

    @if (error()) {
      <div class="mt-5"><app-error-banner [message]="error()!"><button class="btn-secondary" (click)="load()">Retry</button></app-error-banner></div>
    }

    @if (loading() && !people().length) {
      <app-loading label="Loading contributors…" />
    } @else if (!visible().length && !error()) {
      <div class="card mt-5">
        <app-empty-state icon="users" [title]="people().length ? 'No contributors match' : 'No contributors yet'" message="Contributors are created automatically when you add a contribution.">
          @if (auth.isAdmin() && !people().length) {
            <a routerLink="/add-contribution" class="btn-primary">Add contribution</a>
          }
        </app-empty-state>
      </div>
    } @else {
      <!-- Desktop table -->
      <div class="card mt-5 hidden overflow-hidden md:block">
        <table class="w-full text-left text-sm">
          <thead class="border-b border-slate-100 bg-slate-50/60 text-xs tracking-wide text-slate-500 uppercase">
            <tr>
              <th class="px-5 py-3 font-semibold">Contributor</th>
              <th class="px-5 py-3 font-semibold">Phone</th>
              <th class="px-5 py-3 text-right font-semibold">Entries</th>
              <th class="px-5 py-3 text-right font-semibold">Total given</th>
              <th class="px-5 py-3 font-semibold">Last contribution</th>
              <th class="px-5 py-3"></th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            @for (p of visible(); track p.id) {
              <tr class="cursor-pointer hover:bg-pine-50/40" (click)="openHistory(p)">
                <td class="px-5 py-3">
                  <div class="flex items-center gap-3">
                    <div class="flex size-8 items-center justify-center rounded-full bg-pine-50 text-xs font-bold text-pine-700">{{ p.name.charAt(0).toUpperCase() }}</div>
                    <span class="font-medium">{{ p.name }}</span>
                  </div>
                </td>
                <td class="px-5 py-3 text-slate-500">{{ p.phone || '—' }}</td>
                <td class="tabular px-5 py-3 text-right">{{ p.contributionCount }}</td>
                <td class="tabular px-5 py-3 text-right font-semibold text-pine-700">{{ p.totalContributed | inr }}</td>
                <td class="px-5 py-3 text-slate-500">{{ p.lastContributionDate | day }}</td>
                <td class="px-3 py-2 text-right whitespace-nowrap" (click)="$event.stopPropagation()">
                  <button type="button" class="icon-btn" (click)="openHistory(p)" aria-label="View history"><svg lucideIcon="eye" class="size-4"></svg></button>
                  @if (auth.isAdmin()) {
                    <button type="button" class="icon-btn" (click)="openPersonForm(p)" aria-label="Edit contributor"><svg lucideIcon="pencil" class="size-4"></svg></button>
                    <button type="button" class="icon-btn hover:bg-berry-50 hover:text-berry-600" (click)="deletePerson(p)" aria-label="Delete contributor"><svg lucideIcon="trash" class="size-4"></svg></button>
                  }
                </td>
              </tr>
            }
          </tbody>
          <tfoot class="border-t border-slate-200 bg-slate-50/60">
            <tr>
              <td class="px-5 py-3 font-semibold" colspan="2">{{ visible().length }} contributors</td>
              <td class="tabular px-5 py-3 text-right font-semibold">{{ visibleTotals().entries }}</td>
              <td class="tabular px-5 py-3 text-right font-bold text-pine-800">{{ visibleTotals().total | inr }}</td>
              <td colspan="2"></td>
            </tr>
          </tfoot>
        </table>
      </div>

      <!-- Mobile cards -->
      <div class="mt-5 space-y-2.5 md:hidden">
        @for (p of visible(); track p.id) {
          <button type="button" class="card flex w-full items-center gap-3 p-3.5 text-left" (click)="openHistory(p)">
            <div class="flex size-10 shrink-0 items-center justify-center rounded-full bg-pine-50 font-bold text-pine-700">{{ p.name.charAt(0).toUpperCase() }}</div>
            <div class="min-w-0 flex-1">
              <p class="truncate font-semibold">{{ p.name }}</p>
              <p class="truncate text-xs text-slate-500">{{ p.contributionCount }} {{ p.contributionCount === 1 ? 'entry' : 'entries' }} · last {{ p.lastContributionDate | day }}</p>
            </div>
            <span class="tabular font-bold text-pine-700">{{ p.totalContributed | inr }}</span>
            <svg lucideIcon="chevron-right" class="size-4 text-slate-400"></svg>
          </button>
        }
        <p class="tabular px-1 pt-1 text-sm text-slate-500">{{ visible().length }} contributors · {{ visibleTotals().total | inr }} total</p>
      </div>
    }

    <!-- History modal -->
    <app-modal [open]="detail() !== null || detailLoading()" [title]="detail()?.name ?? 'Contributor'" [subtitle]="detail()?.phone ?? null" size="lg" (closed)="closeHistory()">
      @if (detail(); as d) {
        <div class="grid grid-cols-2 gap-3">
          <div class="rounded-xl bg-pine-50 p-3">
            <p class="text-xs text-pine-700">Total contributed</p>
            <p class="tabular text-xl font-bold text-pine-800">{{ d.totalContributed | inr }}</p>
          </div>
          <div class="rounded-xl bg-slate-50 p-3">
            <p class="text-xs text-slate-500">Contributions</p>
            <p class="tabular text-xl font-bold">{{ d.contributionCount }}</p>
          </div>
        </div>
        <h3 class="mt-5 text-sm font-semibold">Contribution history</h3>
        @if (d.history.length) {
          <ul class="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-100">
            @for (c of d.history; track c.id) {
              <li class="flex items-center gap-2 py-2.5 pr-1 pl-3">
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-medium">{{ c.requirementTitle }}</p>
                  <p class="truncate text-xs text-slate-500">{{ c.contributionDate | day }} · {{ c.paymentMethod | method }}@if (c.notes) { · {{ c.notes }}}</p>
                </div>
                <span class="tabular text-sm font-semibold">{{ c.amount | inr }}</span>
                @if (auth.isAdmin()) {
                  <button type="button" class="icon-btn size-8" (click)="editContribution(c)" aria-label="Edit contribution"><svg lucideIcon="pencil" class="size-4"></svg></button>
                  <button type="button" class="icon-btn size-8 hover:bg-berry-50 hover:text-berry-600" (click)="deleteContribution(c)" aria-label="Delete contribution"><svg lucideIcon="trash" class="size-4"></svg></button>
                }
              </li>
            }
          </ul>
        } @else {
          <p class="mt-2 rounded-xl border border-dashed border-slate-200 p-4 text-center text-sm text-slate-500">No contributions recorded.</p>
        }
        @if (auth.isAdmin()) {
          <a routerLink="/add-contribution" class="btn-secondary mt-4 w-full">
            <svg lucideIcon="plus" class="size-4"></svg> Add a contribution
          </a>
        }
      } @else {
        <app-loading />
      }
    </app-modal>

    <!-- Edit contribution (from history) -->
    <app-modal [open]="editingContribution() !== null" title="Edit contribution" (closed)="editingContribution.set(null)">
      @if (editingContribution(); as c) {
        <app-contribution-form [requirements]="requirements()" [contributors]="people()" [editing]="c" (saved)="onContributionSaved()" (cancelled)="editingContribution.set(null)" />
      }
    </app-modal>

    <!-- Create / edit contributor -->
    <app-modal [open]="personModal() !== null" [title]="personModal()?.editing ? 'Edit contributor' : 'New contributor'" (closed)="personModal.set(null)">
      <form [formGroup]="personForm" (ngSubmit)="savePerson()" class="space-y-4" novalidate>
        <div>
          <label class="label" for="pf-name">Name</label>
          <input id="pf-name" class="input" formControlName="name" />
          @if (personForm.controls.name.invalid && personForm.controls.name.touched) {
            <p class="field-error">Enter a name.</p>
          }
        </div>
        <div>
          <label class="label" for="pf-phone">Phone <span class="font-normal text-slate-400">(optional)</span></label>
          <input id="pf-phone" class="input" formControlName="phone" inputmode="tel" />
        </div>
        <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" class="btn-secondary" (click)="personModal.set(null)">Cancel</button>
          <button type="submit" class="btn-primary" [disabled]="savingPerson()"><svg lucideIcon="save" class="size-4"></svg> Save</button>
        </div>
      </form>
    </app-modal>
  `,
})
export class ContributorsPage implements OnInit {
  private api = inject(ApiService);
  private ui = inject(UiService);
  protected auth = inject(AuthService);
  private fb = inject(NonNullableFormBuilder);

  protected people = signal<Contributor[]>([]);
  protected requirements = signal<Requirement[]>([]);
  protected loading = signal(true);
  protected error = signal<string | null>(null);
  protected search = signal('');
  protected sort = signal<SortKey>('name');
  protected detail = signal<ContributorDetail | null>(null);
  protected detailLoading = signal(false);
  protected editingContribution = signal<Contribution | null>(null);
  protected personModal = signal<{ editing: Contributor | null } | null>(null);
  protected savingPerson = signal(false);
  protected personForm = this.fb.group({ name: ['', [Validators.required, Validators.maxLength(150)]], phone: ['', Validators.maxLength(30)] });

  protected visible = computed(() => {
    const term = this.search().trim().toLowerCase();
    const list = this.people().filter((p) => !term || p.name.toLowerCase().includes(term) || (p.phone ?? '').includes(term));
    const sorted = [...list];
    if (this.sort() === 'total') sorted.sort((a, b) => b.totalContributed - a.totalContributed);
    else if (this.sort() === 'recent') sorted.sort((a, b) => (b.lastContributionDate ?? '').localeCompare(a.lastContributionDate ?? ''));
    return sorted;
  });

  protected visibleTotals = computed(() => ({
    total: Math.round(this.visible().reduce((a, p) => a + p.totalContributed, 0) * 100) / 100,
    entries: this.visible().reduce((a, p) => a + p.contributionCount, 0),
  }));

  ngOnInit() {
    void this.load();
  }

  protected async load() {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [people, reqs] = await Promise.all([this.api.contributors(), this.api.requirements()]);
      this.people.set(people);
      this.requirements.set(reqs);
    } catch (err) {
      this.error.set(errorMessage(err, 'Could not load contributors.'));
    } finally {
      this.loading.set(false);
    }
  }

  protected async openHistory(p: Contributor) {
    this.detailLoading.set(true);
    this.detail.set(null);
    try {
      this.detail.set(await this.api.contributor(p.id));
    } catch (err) {
      this.ui.error(errorMessage(err));
    } finally {
      this.detailLoading.set(false);
    }
  }

  protected closeHistory() {
    this.detail.set(null);
    this.detailLoading.set(false);
  }

  protected editContribution(c: Contribution) {
    this.editingContribution.set(c);
  }

  protected async onContributionSaved() {
    this.editingContribution.set(null);
    await this.refreshAfterChange();
  }

  private async refreshAfterChange() {
    const open = this.detail();
    await this.load();
    if (open) {
      try {
        this.detail.set(await this.api.contributor(open.id));
      } catch {
        this.detail.set(null);
      }
    }
  }

  protected async deleteContribution(c: Contribution) {
    const ok = await this.ui.confirm({
      title: 'Delete contribution?',
      message: `${formatInr(c.amount)} towards “${c.requirementTitle}” on ${c.contributionDate} will be removed.`,
      confirmText: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await this.api.deleteContribution(c.id);
      this.ui.success('Contribution deleted.');
      this.ui.dataChanged();
      await this.refreshAfterChange();
    } catch (err) {
      this.ui.error(errorMessage(err));
    }
  }

  protected openPersonForm(p: Contributor | null) {
    this.personForm.reset({ name: p?.name ?? '', phone: p?.phone ?? '' });
    this.personModal.set({ editing: p });
  }

  protected async savePerson() {
    this.personForm.markAllAsTouched();
    if (this.personForm.invalid) return;
    const v = this.personForm.getRawValue();
    const body = { name: v.name.trim(), phone: v.phone.trim() || null };
    this.savingPerson.set(true);
    try {
      const editing = this.personModal()?.editing;
      if (editing) await this.api.updateContributor(editing.id, body);
      else await this.api.createContributor(body);
      this.ui.success(editing ? 'Contributor updated.' : 'Contributor added.');
      this.ui.dataChanged();
      this.personModal.set(null);
      await this.load();
    } catch (err) {
      this.ui.error(errorMessage(err));
    } finally {
      this.savingPerson.set(false);
    }
  }

  protected async deletePerson(p: Contributor) {
    if (p.contributionCount > 0) {
      this.ui.error(`${p.name} has ${p.contributionCount} contribution(s). Delete those first.`);
      return;
    }
    const ok = await this.ui.confirm({ title: `Delete ${p.name}?`, message: 'This contributor has no contributions and will be removed.', confirmText: 'Delete', danger: true });
    if (!ok) return;
    try {
      await this.api.deleteContributor(p.id);
      this.ui.success('Contributor deleted.');
      this.ui.dataChanged();
      await this.load();
    } catch (err) {
      this.ui.error(errorMessage(err));
    }
  }
}
