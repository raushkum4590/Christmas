import { Component, DestroyRef, effect, inject, input, output } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { LucideDynamicIcon } from '@lucide/angular';

/**
 * Responsive modal: a bottom sheet on phones, a centred dialog from `sm` up.
 * Content scrolls inside; the page behind is scroll-locked while open.
 */
@Component({
  selector: 'app-modal',
  imports: [LucideDynamicIcon],
  host: { '(document:keydown.escape)': 'open() && closed.emit()' },
  template: `
    @if (open()) {
      <div class="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/40 backdrop-blur-[2px] sm:items-center sm:p-4" (click)="closed.emit()">
        <div
          class="flex max-h-[92dvh] w-full flex-col rounded-t-3xl bg-white shadow-lift sm:rounded-2xl"
          [class]="size() === 'lg' ? 'sm:max-w-2xl' : 'sm:max-w-lg'"
          role="dialog"
          aria-modal="true"
          [attr.aria-label]="title()"
          (click)="$event.stopPropagation()"
        >
          <div class="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-slate-200 sm:hidden"></div>
          <header class="flex items-start justify-between gap-4 border-b border-slate-100 px-5 pt-4 pb-3 sm:px-6 sm:pt-5">
            <div class="min-w-0">
              <h2 class="text-lg font-semibold text-slate-900">{{ title() }}</h2>
              @if (subtitle()) {
                <p class="mt-0.5 truncate text-sm text-slate-500">{{ subtitle() }}</p>
              }
            </div>
            <button type="button" class="icon-btn -mr-2" (click)="closed.emit()" aria-label="Close">
              <svg lucideIcon="x" class="size-5"></svg>
            </button>
          </header>
          <div class="overflow-y-auto px-5 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6">
            <ng-content />
          </div>
        </div>
      </div>
    }
  `,
})
export class ModalComponent {
  readonly open = input(false);
  readonly title = input('');
  readonly subtitle = input<string | null>(null);
  readonly size = input<'md' | 'lg'>('md');
  readonly closed = output<void>();

  private doc = inject(DOCUMENT);

  constructor() {
    effect(() => {
      this.doc.body.style.overflow = this.open() ? 'hidden' : '';
    });
    inject(DestroyRef).onDestroy(() => (this.doc.body.style.overflow = ''));
  }
}
