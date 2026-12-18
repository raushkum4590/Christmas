import { Component, HostListener, inject } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { UiService } from '../services/ui.service';

@Component({
  selector: 'app-toasts',
  imports: [LucideDynamicIcon],
  template: `
    <div
      class="pointer-events-none fixed inset-x-0 bottom-24 z-[70] flex flex-col items-center gap-2 px-4 lg:bottom-6 lg:items-end lg:pr-6"
      aria-live="polite"
    >
      @for (t of ui.toasts(); track t.id) {
        <div
          class="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border bg-white px-4 py-3 text-sm shadow-lift"
          [class.border-pine-200]="t.kind === 'success'"
          [class.border-berry-200]="t.kind === 'error'"
          [class.border-slate-200]="t.kind === 'info'"
          role="status"
        >
          <svg
            [lucideIcon]="t.kind === 'success' ? 'circle-check' : t.kind === 'error' ? 'circle-exclamation-point' : 'info'"
            class="mt-0.5 size-5"
            [class.text-pine-600]="t.kind === 'success'"
            [class.text-berry-600]="t.kind === 'error'"
            [class.text-slate-500]="t.kind === 'info'"
          ></svg>
          <p class="flex-1 text-slate-700">{{ t.message }}</p>
          <button type="button" class="-mr-1 text-slate-400 hover:text-slate-700" (click)="ui.dismiss(t.id)" aria-label="Dismiss">
            <svg lucideIcon="x" class="size-4"></svg>
          </button>
        </div>
      }
    </div>
  `,
})
export class ToastsComponent {
  protected ui = inject(UiService);
}

@Component({
  selector: 'app-confirm-dialog',
  imports: [LucideDynamicIcon],
  template: `
    @if (ui.confirmState(); as c) {
      <div class="fixed inset-0 z-[80] flex items-end justify-center bg-slate-900/40 p-4 backdrop-blur-[2px] sm:items-center" (click)="ui.resolveConfirm(false)">
        <div
          class="w-full max-w-md rounded-2xl bg-white p-5 shadow-lift sm:p-6"
          role="alertdialog"
          aria-modal="true"
          [attr.aria-label]="c.title"
          (click)="$event.stopPropagation()"
        >
          <div class="flex gap-4">
            <div
              class="flex size-11 shrink-0 items-center justify-center rounded-full"
              [class]="c.danger ? 'bg-berry-50 text-berry-600' : 'bg-pine-50 text-pine-700'"
            >
              <svg [lucideIcon]="c.danger ? 'triangle-exclamation-point' : 'info'" class="size-5"></svg>
            </div>
            <div class="min-w-0">
              <h2 class="text-lg font-semibold">{{ c.title }}</h2>
              <p class="mt-1 text-sm text-slate-600">{{ c.message }}</p>
            </div>
          </div>
          <div class="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" class="btn-secondary" (click)="ui.resolveConfirm(false)">Cancel</button>
            <button type="button" [class]="c.danger ? 'btn-danger' : 'btn-primary'" (click)="ui.resolveConfirm(true)" autofocus>
              {{ c.confirmText ?? 'Confirm' }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ConfirmDialogComponent {
  protected ui = inject(UiService);

  @HostListener('document:keydown.escape')
  onEscape() {
    if (this.ui.confirmState()) this.ui.resolveConfirm(false);
  }
}
