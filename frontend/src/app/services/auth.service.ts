import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { User } from '../models/models';
import { ApiService } from './api.service';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private api = inject(ApiService);
  private router = inject(Router);

  readonly user = signal<User | null>(null);
  readonly isLoggedIn = computed(() => this.user() !== null);
  readonly isAdmin = computed(() => this.user()?.role === 'admin');

  private loaded: Promise<void> | null = null;

  /** Restores the session from the httpOnly cookie (once per app load). */
  ensureLoaded(): Promise<void> {
    this.loaded ??= this.api
      .me()
      .then((r) => this.user.set(r.user))
      .catch(() => this.user.set(null));
    return this.loaded;
  }

  async login(email: string, password: string) {
    const { user } = await this.api.login(email, password);
    this.user.set(user);
    this.loaded = Promise.resolve();
  }

  async logout() {
    await this.api.logout().catch(() => undefined);
    this.clear();
  }

  /** Called when the API reports the session is gone. */
  clear() {
    this.user.set(null);
    this.loaded = Promise.resolve();
    void this.router.navigate(['/login']);
  }
}
