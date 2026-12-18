import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';
import type { Requirement } from '../models/models';
import { ApiService, errorMessage } from '../services/api.service';
import { UiService } from '../services/ui.service';

@Component({
  selector: 'app-requirement-form',
  imports: [ReactiveFormsModule, LucideDynamicIcon],
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate class="space-y-4">
      <div>
        <label class="label" for="rf-title">Title</label>
        <input id="rf-title" class="input" formControlName="title" placeholder="e.g. Christmas Decoration" />
        @if (invalid('title')) {
          <p class="field-error">Enter a title.</p>
        }
      </div>
      <div>
        <label class="label" for="rf-target">Target amount (₹) <span class="font-normal text-slate-400">(optional)</span></label>
        <input id="rf-target" class="input tabular" type="number" inputmode="decimal" min="0" step="0.01" formControlName="targetAmount" placeholder="No target" />
        @if (invalid('targetAmount')) {
          <p class="field-error">The target can't be negative.</p>
        }
      </div>
      <div>
        <label class="label" for="rf-desc">Description <span class="font-normal text-slate-400">(optional)</span></label>
        <textarea id="rf-desc" class="input min-h-24" formControlName="description" placeholder="What is this money for?"></textarea>
      </div>
      @if (serverError()) {
        <p class="rounded-xl bg-berry-50 px-3.5 py-2.5 text-sm text-berry-700">{{ serverError() }}</p>
      }
      <div class="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
        <button type="button" class="btn-secondary" (click)="cancelled.emit()">Cancel</button>
        <button type="submit" class="btn-primary" [disabled]="saving()">
          <svg [lucideIcon]="saving() ? 'loader-circle' : 'save'" class="size-4" [class.animate-spin]="saving()"></svg>
          {{ editing() ? 'Save changes' : 'Create requirement' }}
        </button>
      </div>
    </form>
  `,
})
export class RequirementFormComponent {
  readonly editing = input<Requirement | null>(null);
  readonly saved = output<Requirement>();
  readonly cancelled = output<void>();

  private api = inject(ApiService);
  private ui = inject(UiService);
  private fb = inject(NonNullableFormBuilder);

  protected form = this.fb.group({
    title: ['', [Validators.required, Validators.maxLength(200)]],
    targetAmount: [null as number | null, [Validators.min(0)]],
    description: ['', Validators.maxLength(2000)],
  });
  protected saving = signal(false);
  protected serverError = signal<string | null>(null);
  private submitted = signal(false);

  constructor() {
    effect(() => {
      const r = this.editing();
      untracked(() => {
        this.submitted.set(false);
        this.serverError.set(null);
        this.form.reset({ title: r?.title ?? '', targetAmount: r?.targetAmount ?? null, description: r?.description ?? '' });
      });
    });
  }

  protected invalid(name: 'title' | 'targetAmount') {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || this.submitted());
  }

  protected async submit() {
    this.submitted.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const body = { title: v.title.trim(), targetAmount: v.targetAmount == null || String(v.targetAmount) === '' ? 0 : Number(v.targetAmount), description: v.description.trim() || null };
    this.saving.set(true);
    try {
      const r = this.editing();
      const result = r ? await this.api.updateRequirement(r.id, body) : await this.api.createRequirement(body);
      this.ui.success(r ? 'Requirement updated.' : 'Requirement created.');
      this.ui.dataChanged();
      this.saved.emit(result);
    } catch (err) {
      this.serverError.set(errorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }
}
