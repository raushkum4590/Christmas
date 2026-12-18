import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { ErrorBannerComponent, LoadingComponent } from '../components/widgets.components';
import type { SyncStatus } from '../models/models';
import { ApiService, errorMessage } from '../services/api.service';
import { AuthService } from '../services/auth.service';
import { SettingsStore } from '../services/settings.store';
import { UiService } from '../services/ui.service';
import { DayPipe } from '../shared/pipes';

@Component({
  selector: 'app-sheets-page',
  imports: [LucideDynamicIcon, LoadingComponent, ErrorBannerComponent, DayPipe],
  template: `
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="page-title">Google Sheets Integration</h1>
        <p class="mt-1 text-sm text-slate-500">A read-only reporting and backup copy. The database remains the source of truth.</p>
      </div>
      @if (auth.isAdmin() && status()?.configured) {
        <button type="button" class="btn-primary" (click)="syncNow()" [disabled]="syncing()">
          <svg lucideIcon="refresh-cw" class="size-4" [class.animate-spin]="syncing()"></svg>
          {{ syncing() ? 'Syncing…' : 'Sync to Google Sheets' }}
        </button>
      }
    </div>

    @if (error()) {
      <div class="mt-5"><app-error-banner [message]="error()!"><button class="btn-secondary" (click)="load()">Retry</button></app-error-banner></div>
    }

    @if (status(); as s) {
      <div class="mt-5 grid gap-4 lg:grid-cols-3">
        <!-- Status -->
        <section class="card p-5 lg:col-span-2">
          <div class="flex items-start gap-4">
            <div class="flex size-12 shrink-0 items-center justify-center rounded-2xl" [class]="statusTone(s).box">
              <svg [lucideIcon]="statusTone(s).icon" class="size-6"></svg>
            </div>
            <div class="min-w-0 flex-1">
              <p class="text-lg font-semibold">{{ statusTone(s).title }}</p>
              <p class="mt-0.5 text-sm break-words text-slate-500">{{ statusTone(s).text }}</p>
            </div>
          </div>
          <dl class="mt-5 grid gap-4 border-t border-slate-100 pt-5 text-sm sm:grid-cols-2">
            <div>
              <dt class="text-slate-500">Last synchronisation</dt>
              <dd class="mt-0.5 font-medium">{{ s.lastSync ? (s.lastSync.syncedAt | day: true) : 'Never' }}</dd>
            </div>
            <div>
              <dt class="text-slate-500">Last successful sync</dt>
              <dd class="mt-0.5 font-medium">{{ s.lastSuccess ? (s.lastSuccess.syncedAt | day: true) : '—' }}</dd>
            </div>
          </dl>
          @if (s.sheetUrl) {
            <a [href]="s.sheetUrl" target="_blank" rel="noopener" class="btn-secondary mt-5">
              <svg lucideIcon="external-link" class="size-4"></svg> Open Google Sheet
            </a>
          }
        </section>

        <!-- Auto sync -->
        <section class="card p-5">
          <h2 class="section-title">Automatic sync</h2>
          <p class="mt-1 text-sm text-slate-500">After every successful change to contributions, requirements or expenses, the sheet is refreshed a few seconds later.</p>
          <label class="mt-4 flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3" [class.opacity-60]="!auth.isAdmin()">
            <span class="text-sm font-medium">Auto-sync after changes</span>
            <input
              type="checkbox"
              class="peer sr-only"
              [checked]="s.autoSync"
              [disabled]="!auth.isAdmin() || savingToggle()"
              (change)="toggleAuto($any($event.target).checked)"
            />
            <span class="relative h-6 w-11 rounded-full bg-slate-300 transition peer-checked:bg-pine-600 peer-focus-visible:ring-4 peer-focus-visible:ring-pine-100 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5"></span>
          </label>
          <h3 class="mt-5 text-sm font-semibold">Sheet tabs</h3>
          <ul class="mt-2 space-y-1.5 text-sm text-slate-600">
            @for (t of s.tabs; track t; let i = $index) {
              <li class="flex items-center gap-2"><span class="tabular flex size-5 items-center justify-center rounded bg-pine-50 text-[11px] font-bold text-pine-700">{{ i + 1 }}</span>{{ t }}</li>
            }
          </ul>
        </section>
      </div>

      @if (!s.configured) {
        <section class="card mt-4 p-5 sm:p-6">
          <h2 class="section-title">Set up Google Sheets</h2>
          <ol class="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-600">
            <li>In Google Cloud Console, create a project and enable the <b>Google Sheets API</b>.</li>
            <li>Create a <b>service account</b> and download its JSON key.</li>
            <li>Create a Google Sheet and <b>share it with the service account email as Editor</b>.</li>
            <li>
              Set <code class="rounded bg-slate-100 px-1 text-xs">GOOGLE_SHEET_ID</code> and either
              <code class="rounded bg-slate-100 px-1 text-xs">GOOGLE_SERVICE_ACCOUNT_KEY_FILE</code> or
              <code class="rounded bg-slate-100 px-1 text-xs">GOOGLE_SERVICE_ACCOUNT_EMAIL</code> +
              <code class="rounded bg-slate-100 px-1 text-xs">GOOGLE_PRIVATE_KEY</code> in the server's <code class="rounded bg-slate-100 px-1 text-xs">.env</code>, then restart the API.
            </li>
          </ol>
          <p class="mt-3 flex items-center gap-2 text-xs text-slate-500"><svg lucideIcon="shield-check" class="size-4 text-pine-600"></svg> Credentials stay on the server and are never sent to the browser.</p>
        </section>
      }

      <!-- History -->
      <section class="card mt-4 overflow-hidden">
        <div class="p-5 pb-3"><h2 class="section-title">Sync history</h2></div>
        @if (s.logs.length) {
          <ul class="divide-y divide-slate-100 border-t border-slate-100">
            @for (l of s.logs; track l.id) {
              <li class="flex items-start gap-3 px-5 py-3">
                <svg
                  [lucideIcon]="l.status === 'success' ? 'circle-check' : l.status === 'failed' ? 'circle-x' : 'circle-dashed'"
                  class="mt-0.5 size-4"
                  [class]="l.status === 'success' ? 'text-pine-600' : l.status === 'failed' ? 'text-berry-600' : 'text-slate-400'"
                ></svg>
                <div class="min-w-0 flex-1">
                  <p class="text-sm break-words">{{ l.message }}</p>
                  <p class="mt-0.5 text-xs text-slate-500">{{ l.syncedAt | day: true }} · <span class="capitalize">{{ l.syncType }}</span> · <span class="capitalize">{{ l.status }}</span></p>
                </div>
              </li>
            }
          </ul>
        } @else {
          <p class="border-t border-slate-100 px-5 py-6 text-center text-sm text-slate-500">No sync attempts yet.</p>
        }
      </section>
    } @else if (loading()) {
      <app-loading />
    }
  `,
})
export class SheetsPage implements OnInit {
  private api = inject(ApiService);
  private ui = inject(UiService);
  private store = inject(SettingsStore);
  protected auth = inject(AuthService);

  protected status = signal<SyncStatus | null>(null);
  protected loading = signal(true);
  protected syncing = signal(false);
  protected savingToggle = signal(false);
  protected error = signal<string | null>(null);
  private poll: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.poll && clearTimeout(this.poll));
  }

  ngOnInit() {
    void this.load();
  }

  protected async load() {
    this.loading.set(true);
    this.error.set(null);
    try {
      const s = await this.api.sheetsStatus();
      this.status.set(s);
      // An automatic sync is queued or running: check back shortly.
      if (s.syncing || s.pendingAutoSync) this.poll = setTimeout(() => void this.load(), 2500);
    } catch (err) {
      this.error.set(errorMessage(err, 'Could not load sync status.'));
    } finally {
      this.loading.set(false);
    }
  }

  protected statusTone(s: SyncStatus) {
    if (!s.configured) return { icon: 'cloud-off', box: 'bg-slate-100 text-slate-500', title: 'Not configured', text: 'Add Google service-account credentials on the server to enable syncing.' };
    if (s.syncing || s.pendingAutoSync) return { icon: 'refresh-cw', box: 'bg-gold-100 text-gold-600', title: 'Sync in progress', text: 'Changes are being written to the sheet.' };
    if (s.lastSync?.status === 'failed') return { icon: 'circle-exclamation-point', box: 'bg-berry-50 text-berry-600', title: 'Last sync failed', text: s.lastSync.message ?? '' };
    if (s.lastSuccess) return { icon: 'circle-check', box: 'bg-pine-50 text-pine-700', title: 'Up to date', text: s.lastSuccess.message ?? '' };
    return { icon: 'cloud', box: 'bg-pine-50 text-pine-700', title: 'Ready to sync', text: 'Run the first sync to populate all five tabs.' };
  }

  protected async syncNow() {
    this.syncing.set(true);
    try {
      const { log, status } = await this.api.syncSheets();
      this.status.set(status);
      if (log.status === 'success') this.ui.success('Google Sheet updated.');
      else this.ui.error(log.message ?? 'Sync did not complete.');
    } catch (err) {
      this.ui.error(errorMessage(err, 'Sync failed.'));
      await this.load();
    } finally {
      this.syncing.set(false);
    }
  }

  protected async toggleAuto(autoSync: boolean) {
    this.savingToggle.set(true);
    try {
      this.store.set(await this.api.saveSettings({ autoSync }));
      this.status.update((s) => (s ? { ...s, autoSync } : s));
      this.ui.success(autoSync ? 'Automatic sync turned on.' : 'Automatic sync turned off.');
    } catch (err) {
      this.ui.error(errorMessage(err));
      await this.load();
    } finally {
      this.savingToggle.set(false);
    }
  }
}
