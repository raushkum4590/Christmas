import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';
import { PAYMENT_METHODS, todayIso, type Contribution, type Contributor, type RequirementSummary } from '../models/models';
import { ApiService, errorMessage, type ContributionInput } from '../services/api.service';
import { UiService } from '../services/ui.service';
import { InrPipe } from '../shared/pipes';

/**
 * Add / edit a contribution. Used by the "+ Add Contributor" modal on each requirement
 * card and by the Add Contribution page.
 */
@Component({
  selector: 'app-contribution-form',
  imports: [ReactiveFormsModule, LucideDynamicIcon, InrPipe],
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate class="space-y-4">
      @if (!lockedRequirementId()) {
        <div>
          <label class="label" for="cf-req">Contribution requirement</label>
          <select id="cf-req" class="input" formControlName="requirementId">
            <option [ngValue]="0" disabled>Select a requirement…</option>
            @for (r of requirements(); track r.id) {
              <option [ngValue]="r.id">{{ r.title }}</option>
            }
          </select>
          @if (showError('requirementId')) {
            <p class="field-error">Choose what this contribution is for.</p>
          }
        </div>
      }

      @if (selectedRequirement(); as r) {
        <div class="flex items-center gap-3 rounded-xl bg-pine-50 px-3.5 py-2.5 text-sm">
          <svg lucideIcon="target" class="size-4 shrink-0 text-pine-700"></svg>
          <p class="min-w-0 flex-1 text-pine-900">
            Target <b class="tabular">{{ r.targetAmount | inr }}</b> ·
            @if (r.pendingAmount > 0) {
              <b class="tabular">{{ r.pendingAmount | inr }}</b> still needed
            } @else {
              fully collected
            }
          </p>
          @if (r.pendingAmount > 0 && !editing()) {
            <button type="button" class="shrink-0 text-xs font-semibold text-pine-700 underline underline-offset-2" (click)="fillRemaining()">
              Fill remaining
            </button>
          }
        </div>
      }

      <div class="relative">
        <label class="label" for="cf-name">Contributor name</label>
        <div class="relative">
          <svg lucideIcon="user" class="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400"></svg>
          <input
            id="cf-name"
            class="input pl-10"
            formControlName="contributorName"
            autocomplete="off"
            placeholder="Start typing a name…"
            (focus)="suggestOpen.set(true)"
            (blur)="closeSuggestionsSoon()"
            (input)="onNameInput()"
          />
        </div>
        @if (suggestOpen() && suggestions().length) {
          <ul class="absolute z-10 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lift">
            @for (c of suggestions(); track c.id) {
              <li>
                <button type="button" class="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm hover:bg-pine-50" (mousedown)="pick(c)">
                  <span class="min-w-0">
                    <span class="block truncate font-medium text-slate-800">{{ c.name }}</span>
                    @if (c.phone) {
                      <span class="block text-xs text-slate-500">{{ c.phone }}</span>
                    }
                  </span>
                  <span class="tabular shrink-0 text-xs text-slate-500">{{ c.totalContributed | inr }} given</span>
                </button>
              </li>
            }
          </ul>
        }
        @if (showError('contributorName')) {
          <p class="field-error">Enter the contributor's name.</p>
        } @else if (contributorId()) {
          <p class="mt-1 flex items-center gap-1 text-xs text-pine-700">
            <svg lucideIcon="circle-check" class="size-3.5"></svg> Existing contributor — this will be added to their history.
          </p>
        } @else if (form.controls.contributorName.value.trim()) {
          <p class="mt-1 flex items-center gap-1 text-xs text-slate-500">
            <svg lucideIcon="user-plus" class="size-3.5"></svg> New contributor will be created.
          </p>
        }
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
        <div>
          <label class="label" for="cf-phone">Phone <span class="font-normal text-slate-400">(optional)</span></label>
          <input id="cf-phone" class="input" formControlName="contributorPhone" inputmode="tel" placeholder="Mobile number" />
        </div>
        <div>
          <label class="label" for="cf-amount">Amount (₹)</label>
          <input id="cf-amount" class="input tabular" formControlName="amount" type="number" inputmode="decimal" min="0.01" step="0.01" placeholder="0" />
          @if (showError('amount')) {
            <p class="field-error">Enter an amount greater than zero.</p>
          }
        </div>
      </div>

      <div>
        <span class="label">Payment mode</span>
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
          @for (m of methods; track m.value) {
            <label
              class="flex cursor-pointer items-center justify-center rounded-xl border px-3 py-2.5 text-sm font-medium transition"
              [class]="form.controls.paymentMethod.value === m.value ? 'border-pine-500 bg-pine-50 text-pine-800 ring-2 ring-pine-100' : 'border-slate-200 text-slate-600 hover:bg-slate-50'"
            >
              <input type="radio" class="sr-only" formControlName="paymentMethod" [value]="m.value" />
              {{ m.label }}
            </label>
          }
        </div>
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
        <div>
          <label class="label" for="cf-date">Date</label>
          <input id="cf-date" class="input" formControlName="contributionDate" type="date" [max]="today" />
          @if (showError('contributionDate')) {
            <p class="field-error">Choose the date.</p>
          }
        </div>
        <div>
          <label class="label" for="cf-notes">Notes <span class="font-normal text-slate-400">(optional)</span></label>
          <input id="cf-notes" class="input" formControlName="notes" placeholder="e.g. first instalment" />
        </div>
      </div>

      @if (serverError()) {
        <p class="rounded-xl bg-berry-50 px-3.5 py-2.5 text-sm text-berry-700">{{ serverError() }}</p>
      }

      <div class="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
        @if (showCancel()) {
          <button type="button" class="btn-secondary" (click)="cancelled.emit()">Cancel</button>
        }
        <button type="submit" class="btn-primary py-3 sm:py-2.5" [disabled]="saving()">
          @if (saving()) {
            <svg lucideIcon="loader-circle" class="size-4 animate-spin"></svg> Saving…
          } @else {
            <svg [lucideIcon]="editing() ? 'save' : 'plus'" class="size-4"></svg> {{ editing() ? 'Save changes' : 'Add contribution' }}
          }
        </button>
      </div>
    </form>
  `,
})
export class ContributionFormComponent {
  readonly requirements = input<RequirementSummary[]>([]);
  readonly contributors = input<Contributor[]>([]);
  readonly lockedRequirementId = input<number | null>(null);
  readonly presetRequirementId = input<number | null>(null);
  readonly editing = input<Contribution | null>(null);
  readonly showCancel = input(true);
  readonly saved = output<Contribution>();
  readonly cancelled = output<void>();

  private api = inject(ApiService);
  private ui = inject(UiService);
  private fb = inject(NonNullableFormBuilder);

  protected readonly methods = PAYMENT_METHODS;
  protected readonly today = todayIso();

  protected form = this.fb.group({
    requirementId: [0, [Validators.required, Validators.min(1)]],
    contributorName: ['', [Validators.required, Validators.maxLength(150)]],
    contributorPhone: ['', [Validators.maxLength(30)]],
    amount: [null as number | null, [Validators.required, Validators.min(0.01)]],
    paymentMethod: ['cash', Validators.required],
    contributionDate: [todayIso(), Validators.required],
    notes: ['', Validators.maxLength(1000)],
  });

  protected contributorId = signal<number | null>(null);
  protected suggestOpen = signal(false);
  protected saving = signal(false);
  protected serverError = signal<string | null>(null);
  private submitted = signal(false);
  private nameValue = toSignal(this.form.controls.contributorName.valueChanges, { initialValue: '' });
  private reqValue = toSignal(this.form.controls.requirementId.valueChanges, { initialValue: 0 });

  protected selectedRequirement = computed(() => {
    const id = this.lockedRequirementId() ?? this.reqValue();
    return this.requirements().find((r) => r.id === id) ?? null;
  });

  protected suggestions = computed(() => {
    const term = this.nameValue().trim().toLowerCase();
    const list = this.contributors();
    const matches = term ? list.filter((c) => c.name.toLowerCase().includes(term) || (c.phone ?? '').includes(term)) : list;
    return matches.filter((c) => c.id !== this.contributorId()).slice(0, 6);
  });

  constructor() {
    // Reset / prefill whenever the form is (re)opened for a different item.
    effect(() => {
      const editing = this.editing();
      const locked = this.lockedRequirementId();
      const preset = this.presetRequirementId();
      untracked(() => this.reset(editing, locked ?? preset));
    });
  }

  private reset(editing: Contribution | null, requirementId: number | null) {
    this.submitted.set(false);
    this.serverError.set(null);
    this.contributorId.set(editing?.contributorId ?? null);
    this.form.reset({
      requirementId: editing?.requirementId ?? requirementId ?? 0,
      contributorName: editing?.contributorName ?? '',
      contributorPhone: editing?.contributorPhone ?? '',
      amount: editing?.amount ?? null,
      paymentMethod: editing?.paymentMethod ?? 'cash',
      contributionDate: editing?.contributionDate ?? todayIso(),
      notes: editing?.notes ?? '',
    });
    this.syncPhoneLock();
  }

  protected showError(name: 'requirementId' | 'contributorName' | 'amount' | 'contributionDate') {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || this.submitted());
  }

  protected onNameInput() {
    // Typing a different name detaches the previously picked contributor.
    if (this.contributorId()) {
      this.contributorId.set(null);
      this.form.controls.contributorPhone.setValue('');
      this.syncPhoneLock();
    }
    this.suggestOpen.set(true);
  }

  protected pick(c: Contributor) {
    this.contributorId.set(c.id);
    this.form.patchValue({ contributorName: c.name, contributorPhone: c.phone ?? '' });
    this.syncPhoneLock();
    this.suggestOpen.set(false);
  }

  private syncPhoneLock() {
    const phone = this.form.controls.contributorPhone;
    if (this.contributorId()) phone.disable({ emitEvent: false });
    else phone.enable({ emitEvent: false });
  }

  protected closeSuggestionsSoon() {
    setTimeout(() => this.suggestOpen.set(false), 150);
  }

  protected fillRemaining() {
    const r = this.selectedRequirement();
    if (r) this.form.controls.amount.setValue(r.pendingAmount);
  }

  protected async submit() {
    this.submitted.set(true);
    if (this.lockedRequirementId()) this.form.controls.requirementId.setValue(this.lockedRequirementId()!);
    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    const v = this.form.getRawValue();
    const body: ContributionInput = {
      requirementId: v.requirementId,
      contributorId: this.contributorId(),
      contributorName: this.contributorId() ? null : v.contributorName.trim(),
      contributorPhone: this.contributorId() ? null : v.contributorPhone.trim() || null,
      amount: Number(v.amount),
      paymentMethod: v.paymentMethod,
      contributionDate: v.contributionDate,
      notes: v.notes.trim() || null,
    };

    this.saving.set(true);
    this.serverError.set(null);
    try {
      const editing = this.editing();
      const result = editing ? await this.api.updateContribution(editing.id, body) : await this.api.createContribution(body);
      this.ui.success(editing ? 'Contribution updated.' : `${result.contributorName}'s contribution of ₹${result.amount.toLocaleString('en-IN')} added.`);
      this.ui.dataChanged();
      this.saved.emit(result);
      if (!editing) this.reset(null, this.lockedRequirementId() ?? (this.presetRequirementId() ? v.requirementId : null));
    } catch (err) {
      this.serverError.set(errorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }
}
