import { Injectable, inject, signal } from '@angular/core';
import type { AppSettings } from '../models/models';
import { ApiService } from './api.service';

@Injectable({ providedIn: 'root' })
export class SettingsStore {
  private api = inject(ApiService);
  readonly settings = signal<AppSettings>({ churchName: 'Our Church', eventYear: String(new Date().getFullYear()), autoSync: true });

  async load() {
    try {
      this.settings.set(await this.api.settings());
    } catch {
      /* keep defaults */
    }
  }

  set(s: AppSettings) {
    this.settings.set(s);
  }
}
