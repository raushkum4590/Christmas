import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';
import { EXPENSE_CATEGORIES, PAYMENT_METHODS, todayIso, type Expense } from '../models/models';
import { ApiService, errorMessage } from '../services/api.service';
import { UiService } from '../services/ui.service';

const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;
const RECEIPT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'];

@Component({
  selector: 'app-expense-form',
  imports: [ReactiveFormsModule, LucideDynamicIcon],
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate class="space-y-4">
      <div>
        <label class="label" for="ef-title">Expense title</label>
        <input id="ef-title" class="input" formControlName="title" placeholder="e.g. LED fairy lights" />
        @if (invalid('title')) {
          <p class="field-error">Enter a title.</p>
        }
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
        <div>
          <label class="label" for="ef-cat">Category</label>
          <select id="ef-cat" class="input" formControlName="category">
            @for (c of categories; track c) {
              <option [value]="c">{{ c }}</option>
            }
          </select>
        </div>
        <div>
          <label class="label" for="ef-amount">Amount (₹)</label>
          <input id="ef-amount" class="input tabular" type="number" inputmode="decimal" min="0.01" step="0.01" formControlName="amount" placeholder="0" />
          @if (invalid('amount')) {
            <p class="field-error">Enter an amount greater than zero.</p>
          }
        </div>
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
        <div>
          <label class="label" for="ef-paid">Paid to / Vendor</label>
          <input id="ef-paid" class="input" formControlName="paidTo" placeholder="Shop or person" />
        </div>
        <div>
          <label class="label" for="ef-date">Expense date</label>
          <input id="ef-date" class="input" type="date" formControlName="expenseDate" [max]="today" />
          @if (invalid('expenseDate')) {
            <p class="field-error">Choose the date.</p>
          }
        </div>
      </div>

      <div>
        <span class="label">Payment method</span>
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

      <div>
        <label class="label" for="ef-desc">Description <span class="font-normal text-slate-400">(optional)</span></label>
        <textarea id="ef-desc" class="input min-h-20" formControlName="description"></textarea>
      </div>

      <div>
        <span class="label">Receipt <span class="font-normal text-slate-400">(optional · JPG, PNG, WEBP, HEIC or PDF, max 5 MB)</span></span>
        @if (existingReceipt() && !removeReceipt() && !file()) {
          <div class="flex items-center gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm">
            <svg lucideIcon="paperclip" class="size-4 text-slate-500"></svg>
            <a [href]="existingReceipt()" target="_blank" rel="noopener" class="flex-1 truncate font-medium text-pine-700 hover:underline">View current receipt</a>
            <button type="button" class="text-xs font-semibold text-berry-600 hover:underline" (click)="removeReceipt.set(true)">Remove</button>
          </div>
        } @else {
          <label
            class="flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed border-slate-200 px-4 py-5 text-center text-sm text-slate-500 transition hover:border-pine-300 hover:bg-pine-50/50"
          >
            <svg lucideIcon="upload" class="size-5 text-slate-400"></svg>
            @if (file(); as f) {
              <span class="max-w-full truncate font-medium text-slate-800">{{ f.name }}</span>
              <span class="text-xs">Tap to choose a different file</span>
            } @else {
              <span><b class="text-pine-700">Choose a file</b> or take a photo</span>
            }
            <input type="file" class="sr-only" accept="image/*,application/pdf" (change)="onFile($event)" />
          </label>
          @if (file() || removeReceipt()) {
            <button type="button" class="mt-1 text-xs font-semibold text-slate-500 hover:underline" (click)="clearFile()">
              {{ removeReceipt() ? 'Keep current receipt' : 'Remove selected file' }}
            </button>
          }
        }
        @if (fileError()) {
          <p class="field-error">{{ fileError() }}</p>
        }
      </div>

      @if (serverError()) {
        <p class="rounded-xl bg-berry-50 px-3.5 py-2.5 text-sm text-berry-700">{{ serverError() }}</p>
      }

      <div class="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
        <button type="button" class="btn-secondary" (click)="cancelled.emit()">Cancel</button>
        <button type="submit" class="btn-primary" [disabled]="saving()">
          <svg [lucideIcon]="saving() ? 'loader-circle' : 'save'" class="size-4" [class.animate-spin]="saving()"></svg>
          {{ editing() ? 'Save changes' : 'Add expense' }}
        </button>
      </div>
    </form>
  `,
})
export class ExpenseFormComponent {
  readonly editing = input<Expense | null>(null);
  readonly saved = output<Expense>();
  readonly cancelled = output<void>();

  private api = inject(ApiService);
  private ui = inject(UiService);
  private fb = inject(NonNullableFormBuilder);

  protected readonly categories = EXPENSE_CATEGORIES;
  protected readonly methods = PAYMENT_METHODS;
  protected readonly today = todayIso();

  protected form = this.fb.group({
    title: ['', [Validators.required, Validators.maxLength(200)]],
    category: ['Decoration', Validators.required],
    amount: [null as number | null, [Validators.required, Validators.min(0.01)]],
    paidTo: ['', Validators.maxLength(200)],
    paymentMethod: ['cash', Validators.required],
    expenseDate: [todayIso(), Validators.required],
    description: ['', Validators.maxLength(2000)],
  });

  protected file = signal<File | null>(null);
  protected fileError = signal<string | null>(null);
  protected existingReceipt = signal<string | null>(null);
  protected removeReceipt = signal(false);
  protected saving = signal(false);
  protected serverError = signal<string | null>(null);
  private submitted = signal(false);

  constructor() {
    effect(() => {
      const e = this.editing();
      untracked(() => {
        this.submitted.set(false);
        this.serverError.set(null);
        this.file.set(null);
        this.fileError.set(null);
        this.removeReceipt.set(false);
        this.existingReceipt.set(e?.receiptUrl ?? null);
        this.form.reset({
          title: e?.title ?? '',
          category: e?.category ?? 'Decoration',
          amount: e?.amount ?? null,
          paidTo: e?.paidTo ?? '',
          paymentMethod: e?.paymentMethod ?? 'cash',
          expenseDate: e?.expenseDate ?? todayIso(),
          description: e?.description ?? '',
        });
      });
    });
  }

  protected invalid(name: 'title' | 'amount' | 'expenseDate') {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || this.submitted());
  }

  protected onFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0] ?? null;
    input.value = '';
    this.fileError.set(null);
    if (!f) return;
    if (!RECEIPT_TYPES.includes(f.type)) return this.fileError.set('Please choose a JPG, PNG, WEBP, HEIC image or a PDF.');
    if (f.size > MAX_RECEIPT_BYTES) return this.fileError.set('The file is larger than 5 MB.');
    this.file.set(f);
  }

  protected clearFile() {
    this.file.set(null);
    this.removeReceipt.set(false);
  }

  protected async submit() {
    this.submitted.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid || this.fileError()) return;

    const v = this.form.getRawValue();
    const fd = new FormData();
    fd.set('title', v.title.trim());
    fd.set('category', v.category);
    fd.set('amount', String(v.amount));
    fd.set('paidTo', v.paidTo.trim());
    fd.set('paymentMethod', v.paymentMethod);
    fd.set('expenseDate', v.expenseDate);
    fd.set('description', v.description.trim());
    if (this.removeReceipt()) fd.set('removeReceipt', 'true');
    const f = this.file();
    if (f) fd.set('receipt', f, f.name);

    this.saving.set(true);
    this.serverError.set(null);
    try {
      const e = this.editing();
      const result = e ? await this.api.updateExpense(e.id, fd) : await this.api.createExpense(fd);
      this.ui.success(e ? 'Expense updated.' : 'Expense added.');
      this.ui.dataChanged();
      this.saved.emit(result);
    } catch (err) {
      this.serverError.set(errorMessage(err));
    } finally {
      this.saving.set(false);
    }
  }
}
