import { Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { filter } from 'rxjs';
import type { SyncStatus } from '../models/models';
import { ApiService } from '../services/api.service';
import { AuthService } from '../services/auth.service';
import { SettingsStore } from '../services/settings.store';
import { UiService } from '../services/ui.service';
import { DayPipe } from '../shared/pipes';

interface NavItem {
  path: string;
  label: string;
  icon: string;
  adminOnly?: boolean;
}

const NAV: NavItem[] = [
  { path: '/dashboard', label: 'Dashboard', icon: 'layout-dashboard' },
  { path: '/requirements', label: 'Contribution Requirements', icon: 'gift', adminOnly: true },
  { path: '/contributors', label: 'Contributors', icon: 'users', adminOnly: true },
  { path: '/add-contribution', label: 'Add Contribution', icon: 'hand-coins', adminOnly: true },
  { path: '/expenses', label: 'Expense Management', icon: 'receipt-text', adminOnly: true },
  { path: '/reports', label: 'Financial Reports', icon: 'chart-pie', adminOnly: true },
  { path: '/google-sheets', label: 'Google Sheets', icon: 'sheet', adminOnly: true },
  { path: '/settings', label: 'Settings', icon: 'settings', adminOnly: true },
];

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, LucideDynamicIcon],
  template: `
    <div class="min-h-dvh lg:pl-72">
      <!-- Desktop sidebar -->
      <aside class="no-print fixed inset-y-0 left-0 z-30 hidden w-72 flex-col bg-pine-900 text-pine-50 lg:flex">
        <div class="flex items-center gap-3 px-6 pt-6 pb-8">
          <div class="flex size-11 items-center justify-center rounded-2xl bg-pine-700 ring-1 ring-pine-500/40">
            <svg lucideIcon="tree-pine" class="size-6 text-pine-200"></svg>
          </div>
          <div class="min-w-0">
            <p class="truncate font-display text-lg leading-tight font-bold text-white">Christmas Fund</p>
            <p class="truncate text-xs text-pine-300">{{ settings().churchName }} · {{ settings().eventYear }}</p>
          </div>
        </div>
        <nav class="flex-1 space-y-1 overflow-y-auto px-3" aria-label="Main">
          @for (item of nav(); track item.path) {
            <a
              [routerLink]="item.path"
              routerLinkActive="!bg-white/10 !text-white"
              class="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[14px] font-medium text-pine-200 transition hover:bg-white/5 hover:text-white"
            >
              <svg [lucideIcon]="item.icon" class="size-[18px]"></svg>
              {{ item.label }}
            </a>
          }
        </nav>
        <div class="m-3 rounded-2xl bg-white/5 p-3">
          <div class="flex items-center gap-3">
            <div class="flex size-9 items-center justify-center rounded-full bg-berry-500 text-sm font-bold text-white">{{ initials() }}</div>
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-semibold text-white">{{ auth.user()?.name }}</p>
              <p class="truncate text-xs text-pine-300 capitalize">{{ auth.user()?.role }}</p>
            </div>
            <button type="button" class="icon-btn text-pine-200 hover:bg-white/10 hover:text-white" (click)="logout()" aria-label="Sign out" title="Sign out">
              <svg lucideIcon="log-out" class="size-[18px]"></svg>
            </button>
          </div>
        </div>
      </aside>

      <!-- Top bar -->
      <header class="no-print sticky top-0 z-20 border-b border-slate-200/70 bg-white/85 backdrop-blur">
        <div class="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6 lg:px-8">
          <div class="flex min-w-0 items-center gap-2.5 lg:hidden">
            <div class="flex size-9 items-center justify-center rounded-xl bg-pine-800">
              <svg lucideIcon="tree-pine" class="size-5 text-pine-200"></svg>
            </div>
            <div class="min-w-0">
              <p class="truncate font-display text-base leading-tight font-bold">Christmas Fund</p>
              <p class="truncate text-[11px] text-slate-500">{{ settings().churchName }}</p>
            </div>
          </div>
          <p class="hidden truncate text-sm text-slate-500 lg:block">
            <span class="font-semibold text-slate-800">{{ pageTitle() }}</span>
          </p>
          <div class="ml-auto flex items-center gap-2">
            @if (auth.isAdmin()) {
              <a
                routerLink="/google-sheets"
                class="flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-medium transition hover:bg-slate-50"
                [class]="syncPill().classes"
                [title]="syncPill().title"
              >
                <svg [lucideIcon]="syncPill().icon" class="size-3.5" [class.animate-spin]="sync()?.syncing"></svg>
                <span class="hidden sm:inline">{{ syncPill().label }}</span>
              </a>
              <a routerLink="/add-contribution" class="btn-primary hidden py-2 sm:inline-flex">
                <svg lucideIcon="plus" class="size-4"></svg> Add Contribution
              </a>
            }
            <button type="button" class="icon-btn lg:hidden" (click)="logout()" aria-label="Sign out">
              <svg lucideIcon="log-out" class="size-5"></svg>
            </button>
          </div>
        </div>
      </header>

      <main class="mx-auto max-w-7xl px-4 pt-5 pb-28 sm:px-6 lg:px-8 lg:pt-8 lg:pb-12">
        <router-outlet />
      </main>

      <!-- Mobile bottom navigation (viewers only have the dashboard, so they get none) -->
      @if (auth.isAdmin()) {
      <nav
        class="no-print fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
        aria-label="Main"
      >
        <div class="mx-auto grid h-16 max-w-lg grid-cols-5">
          <a routerLink="/dashboard" routerLinkActive="!text-pine-700" class="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-slate-500">
            <svg lucideIcon="layout-dashboard" class="size-5"></svg> Home
          </a>
          <a routerLink="/requirements" routerLinkActive="!text-pine-700" class="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-slate-500">
            <svg lucideIcon="gift" class="size-5"></svg> Needs
          </a>
          <div class="flex items-center justify-center">
            @if (auth.isAdmin()) {
              <a routerLink="/add-contribution" class="-mt-6 flex size-14 items-center justify-center rounded-full bg-berry-600 text-white shadow-lift ring-4 ring-white" aria-label="Add contribution">
                <svg lucideIcon="plus" class="size-7"></svg>
              </a>
            } @else {
              <a routerLink="/contributors" routerLinkActive="!text-pine-700" class="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-slate-500">
                <svg lucideIcon="users" class="size-5"></svg> People
              </a>
            }
          </div>
          <a routerLink="/expenses" routerLinkActive="!text-pine-700" class="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-slate-500">
            <svg lucideIcon="receipt-text" class="size-5"></svg> Expenses
          </a>
          <button type="button" (click)="moreOpen.set(true)" class="flex flex-col items-center justify-center gap-1 text-[11px] font-medium" [class]="moreOpen() ? 'text-pine-700' : 'text-slate-500'">
            <svg lucideIcon="menu" class="size-5"></svg> More
          </button>
        </div>
      </nav>
      }

      <!-- Mobile "More" sheet -->
      @if (moreOpen()) {
        <div class="fixed inset-0 z-50 flex items-end bg-slate-900/40 lg:hidden" (click)="moreOpen.set(false)">
          <div class="w-full rounded-t-3xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-lift" (click)="$event.stopPropagation()">
            <div class="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-200"></div>
            <div class="mb-3 flex items-center gap-3 rounded-2xl bg-pine-50 p-3">
              <div class="flex size-10 items-center justify-center rounded-full bg-berry-500 font-bold text-white">{{ initials() }}</div>
              <div class="min-w-0">
                <p class="truncate font-semibold">{{ auth.user()?.name }}</p>
                <p class="truncate text-xs text-slate-500">{{ auth.user()?.email }} · <span class="capitalize">{{ auth.user()?.role }}</span></p>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-2">
              @for (item of nav(); track item.path) {
                <a
                  [routerLink]="item.path"
                  routerLinkActive="!border-pine-300 !bg-pine-50 !text-pine-800"
                  (click)="moreOpen.set(false)"
                  class="flex items-center gap-2.5 rounded-xl border border-slate-200 px-3 py-3 text-sm font-medium text-slate-700"
                >
                  <svg [lucideIcon]="item.icon" class="size-[18px] shrink-0"></svg>
                  <span class="truncate">{{ item.label }}</span>
                </a>
              }
            </div>
            <button type="button" class="btn-secondary mt-3 w-full" (click)="logout()">
              <svg lucideIcon="log-out" class="size-4"></svg> Sign out
            </button>
          </div>
        </div>
      }
    </div>
  `,
})
export class ShellComponent implements OnInit {
  protected auth = inject(AuthService);
  private api = inject(ApiService);
  private ui = inject(UiService);
  private router = inject(Router);
  private store = inject(SettingsStore);
  private day = new DayPipe();

  protected settings = this.store.settings;
  protected moreOpen = signal(false);
  protected sync = signal<SyncStatus | null>(null);
  protected pageTitle = signal('');
  protected nav = computed(() => NAV.filter((n) => !n.adminOnly || this.auth.isAdmin()));
  protected initials = computed(() =>
    (this.auth.user()?.name ?? '?')
      .split(/\s+/)
      .map((p) => p[0])
      .slice(0, 2)
      .join('')
      .toUpperCase(),
  );

  protected syncPill = computed(() => {
    const s = this.sync();
    if (!s) return { label: 'Sheets', icon: 'sheet', classes: 'border-slate-200 text-slate-500', title: 'Google Sheets' };
    if (!s.configured) return { label: 'Sheets off', icon: 'cloud-off', classes: 'border-slate-200 text-slate-500', title: 'Google Sheets is not configured' };
    if (s.syncing || s.pendingAutoSync) return { label: 'Syncing…', icon: 'refresh-cw', classes: 'border-gold-400/50 bg-gold-100 text-gold-600', title: 'Syncing to Google Sheets' };
    if (s.lastSync?.status === 'failed') return { label: 'Sync failed', icon: 'circle-exclamation-point', classes: 'border-berry-200 bg-berry-50 text-berry-700', title: s.lastSync.message ?? 'Last sync failed' };
    if (s.lastSuccess) return { label: 'Synced', icon: 'cloud', classes: 'border-pine-200 bg-pine-50 text-pine-700', title: `Last synced ${this.day.transform(s.lastSuccess.syncedAt, true)}` };
    return { label: 'Not synced', icon: 'cloud', classes: 'border-slate-200 text-slate-500', title: 'No sync yet' };
  });

  private pollTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    // After any change the server auto-syncs (debounced ~3s): refresh the badge shortly after.
    effect(() => {
      if (this.ui.dataVersion() > 0 && this.auth.isAdmin()) this.refreshSyncSoon(4500);
    });
    const sub = this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => {
      this.moreOpen.set(false);
      this.updateTitle();
    });
    inject(DestroyRef).onDestroy(() => {
      sub.unsubscribe();
      if (this.pollTimer) clearTimeout(this.pollTimer);
    });
  }

  ngOnInit() {
    void this.store.load();
    if (this.auth.isAdmin()) void this.loadSync();
    this.updateTitle();
  }

  private updateTitle() {
    const path = this.router.url.split('?')[0];
    this.pageTitle.set(NAV.find((n) => path?.startsWith(n.path))?.label ?? '');
  }

  private async loadSync() {
    try {
      const s = await this.api.sheetsStatus();
      this.sync.set(s);
      if (s.syncing || s.pendingAutoSync) this.refreshSyncSoon(2500);
    } catch {
      /* badge is informational only */
    }
  }

  private refreshSyncSoon(ms: number) {
    if (this.pollTimer) clearTimeout(this.pollTimer);
    this.pollTimer = setTimeout(() => void this.loadSync(), ms);
  }

  protected async logout() {
    this.moreOpen.set(false);
    await this.auth.logout();
  }
}
