import { Component, OnInit, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ContributionFormComponent } from '../components/contribution-form.component';
import { ModalComponent } from '../components/modal.component';
import { EmptyStateComponent, ErrorBannerComponent, LoadingComponent } from '../components/widgets.components';
import type { Contribution, Contributor, Requirement } from '../models/models';
import { ApiService, errorMessage } from '../services/api.service';
import { AuthService } from '../services/auth.service';
import { UiService } from '../services/ui.service';
import { DayPipe, InrPipe, MethodPipe, formatInr } from '../shared/pipes';

@Component({
  selector: 'app-add-contribution-page',
  imports: [
    FormsModule,
    RouterLink,
    LucideDynamicIcon,
    ContributionFormComponent,
    ModalComponent,
    EmptyStateComponent,
    LoadingComponent,
    ErrorBannerComponent,
    InrPipe,
    DayPipe,
    MethodPipe,
  ],
  template: `
    <div>
      <h1 class="page-title">Add Contribution</h1>
      <p class="mt-1 text-sm text-slate-500">Record money received from a contributor against a Christmas requirement.</p>
    </div>

    @if (error()) {
      <div class="mt-5"><app-error-banner [message]="error()!"><button class="btn-secondary" (click)="load()">Retry</button></app-error-banner></div>
    }

    @if (!auth.isAdmin()) {
      <div class="card mt-5"><app-empty-state icon="lock" title="Administrators only" message="Ask an administrator to record contributions." /></div>
    } @else if (loading() && !requirements().length) {
      <app-loading />
    } @else if (!requirements().length) {
      <div class="card mt-5">
        <app-empty-state icon="gift" title="Create a requirement first" message="Contributions are recorded against a contribution requirement (e.g. Christmas Decoration).">
          <a routerLink="/requirements" class="btn-primary">Go to requirements</a>
        </app-empty-state>
      </div>
    } @else {
      <div class="mt-5 grid items-start gap-5 lg:grid-cols-5">
        <section class="card min-w-0 p-5 sm:p-6 lg:col-span-3">
          <app-contribution-form
            [requirements]="requirements()"
            [contributors]="contributors()"
            [presetRequirementId]="requirementId() ? +requirementId()! : null"
            [showCancel]="false"
            (saved)="load()"
          />
        </section>

        <section class="card min-w-0 p-5 lg:col-span-2">
          <div class="flex items-center justify-between gap-3">
            <h2 class="section-title">Recent contributions</h2>
            <div class="relative w-40">
              <svg lucideIcon="search" class="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-slate-400"></svg>
              <input class="input py-1.5 pl-8 text-sm" placeholder="Search" [ngModel]="search()" (ngModelChange)="onSearch($event)" />
            </div>
          </div>
          @if (recent().length) {
            <ul class="mt-3 divide-y divide-slate-100">
              @for (c of recent(); track c.id) {
                <li class="flex items-center gap-2 py-2.5">
                  <div class="min-w-0 flex-1">
                    <p class="truncate text-sm font-medium">{{ c.contributorName }}</p>
                    <p class="truncate text-xs text-slate-500">{{ c.requirementTitle }} · {{ c.paymentMethod | method }} · {{ c.contributionDate | day }}</p>
                  </div>
                  <span class="tabular text-sm font-semibold text-pine-700">{{ c.amount | inr }}</span>
                  <button type="button" class="icon-btn size-8" (click)="editing.set(c)" aria-label="Edit contribution"><svg lucideIcon="pencil" class="size-4"></svg></button>
                  <button type="button" class="icon-btn size-8 hover:bg-berry-50 hover:text-berry-600" (click)="remove(c)" aria-label="Delete contribution"><svg lucideIcon="trash" class="size-4"></svg></button>
                </li>
              }
            </ul>
          } @else {
            <p class="mt-4 text-center text-sm text-slate-500">No contributions found.</p>
          }
        </section>
      </div>
    }

    <app-modal [open]="editing() !== null" title="Edit contribution" (closed)="editing.set(null)">
      @if (editing(); as c) {
        <app-contribution-form [requirements]="requirements()" [contributors]="contributors()" [editing]="c" (saved)="editing.set(null); load()" (cancelled)="editing.set(null)" />
      }
    </app-modal>
  `,
})
export class AddContributionPage implements OnInit {
  /** Optional ?requirementId= query param (bound via withComponentInputBinding). */
  readonly requirementId = input<string | undefined>();

  private api = inject(ApiService);
  private ui = inject(UiService);
  protected auth = inject(AuthService);

  protected requirements = signal<Requirement[]>([]);
  protected contributors = signal<Contributor[]>([]);
  protected recent = signal<Contribution[]>([]);
  protected loading = signal(true);
  protected error = signal<string | null>(null);
  protected search = signal('');
  protected editing = signal<Contribution | null>(null);
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  ngOnInit() {
    void this.load();
  }

  protected async load() {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [reqs, people, recent] = await Promise.all([
        this.api.requirements(),
        this.api.contributors(),
        this.api.contributions({ search: this.search() }),
      ]);
      this.requirements.set(reqs);
      this.contributors.set(people);
      this.recent.set(recent.slice(0, 15));
    } catch (err) {
      this.error.set(errorMessage(err, 'Could not load data.'));
    } finally {
      this.loading.set(false);
    }
  }

  protected onSearch(v: string) {
    this.search.set(v);
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(async () => {
      try {
        this.recent.set((await this.api.contributions({ search: v })).slice(0, 15));
      } catch (err) {
        this.ui.error(errorMessage(err));
      }
    }, 300);
  }

  protected async remove(c: Contribution) {
    const ok = await this.ui.confirm({
      title: 'Delete contribution?',
      message: `${c.contributorName}'s ${formatInr(c.amount)} towards “${c.requirementTitle}” will be removed.`,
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
}
