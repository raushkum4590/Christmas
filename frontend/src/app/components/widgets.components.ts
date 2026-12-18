import { Component, computed, input } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { STATUS_META, type RequirementStatus } from '../models/models';

@Component({
  selector: 'app-stat-card',
  imports: [LucideDynamicIcon],
  template: `
    <div class="card flex h-full items-start gap-3 p-4 sm:p-5">
      <div class="flex size-10 shrink-0 items-center justify-center rounded-xl sm:size-11" [class]="toneClasses()">
        <svg [lucideIcon]="icon()" class="size-5"></svg>
      </div>
      <div class="min-w-0 flex-1">
        <p class="text-[13px] font-medium text-slate-500">{{ label() }}</p>
        <p class="tabular mt-0.5 truncate text-xl font-bold text-slate-900 sm:text-2xl" [title]="value()">{{ value() }}</p>
        @if (hint()) {
          <p class="mt-0.5 truncate text-xs text-slate-500">{{ hint() }}</p>
        }
      </div>
    </div>
  `,
})
export class StatCardComponent {
  readonly label = input.required<string>();
  readonly value = input.required<string>();
  readonly icon = input('wallet');
  readonly hint = input<string | null>(null);
  readonly tone = input<'pine' | 'berry' | 'gold' | 'slate' | 'sky'>('pine');

  protected toneClasses = computed(
    () =>
      ({
        pine: 'bg-pine-50 text-pine-700',
        berry: 'bg-berry-50 text-berry-600',
        gold: 'bg-gold-100 text-gold-600',
        slate: 'bg-slate-100 text-slate-600',
        sky: 'bg-sky-50 text-sky-700',
      })[this.tone()],
  );
}

@Component({
  selector: 'app-progress',
  template: `
    <div
      class="w-full overflow-hidden rounded-full bg-slate-100"
      [class]="thick() ? 'h-3' : 'h-2'"
      role="progressbar"
      [attr.aria-valuenow]="clamped()"
      aria-valuemin="0"
      aria-valuemax="100"
    >
      <div class="h-full rounded-full transition-[width] duration-500" [class]="barClass()" [style.width.%]="clamped()"></div>
    </div>
  `,
})
export class ProgressComponent {
  readonly value = input(0);
  readonly thick = input(false);
  protected clamped = computed(() => Math.max(0, Math.min(100, this.value())));
  protected barClass = computed(() => (this.clamped() >= 100 ? 'bg-pine-600' : this.clamped() > 0 ? 'bg-gold-500' : 'bg-slate-300'));
}

@Component({
  selector: 'app-status-badge',
  imports: [LucideDynamicIcon],
  template: `
    <span class="chip" [class]="meta().classes">
      <svg [lucideIcon]="meta().icon" class="size-3.5"></svg>
      {{ meta().label }}
    </span>
  `,
})
export class StatusBadgeComponent {
  readonly status = input.required<RequirementStatus>();
  protected meta = computed(() => STATUS_META[this.status()]);
}

@Component({
  selector: 'app-empty-state',
  imports: [LucideDynamicIcon],
  template: `
    <div class="flex flex-col items-center px-6 py-12 text-center">
      <div class="flex size-14 items-center justify-center rounded-2xl bg-pine-50 text-pine-600">
        <svg [lucideIcon]="icon()" class="size-7"></svg>
      </div>
      <h3 class="mt-4 font-semibold">{{ title() }}</h3>
      @if (message()) {
        <p class="mt-1 max-w-sm text-sm text-slate-500">{{ message() }}</p>
      }
      <div class="mt-5"><ng-content /></div>
    </div>
  `,
})
export class EmptyStateComponent {
  readonly icon = input('sparkles');
  readonly title = input.required<string>();
  readonly message = input<string | null>(null);
}

@Component({
  selector: 'app-loading',
  imports: [LucideDynamicIcon],
  template: `
    <div class="flex items-center justify-center gap-3 py-16 text-slate-500">
      <svg lucideIcon="loader-circle" class="size-5 animate-spin text-pine-600"></svg>
      <span class="text-sm">{{ label() }}</span>
    </div>
  `,
})
export class LoadingComponent {
  readonly label = input('Loading…');
}

@Component({
  selector: 'app-error-banner',
  imports: [LucideDynamicIcon],
  template: `
    <div class="flex flex-col gap-3 rounded-2xl border border-berry-200 bg-berry-50 p-4 text-sm text-berry-700 sm:flex-row sm:items-center">
      <svg lucideIcon="circle-exclamation-point" class="size-5 shrink-0"></svg>
      <p class="flex-1">{{ message() }}</p>
      <ng-content />
    </div>
  `,
})
export class ErrorBannerComponent {
  readonly message = input.required<string>();
}
