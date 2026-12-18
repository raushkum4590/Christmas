import { Injectable, signal } from '@angular/core';

export interface Toast {
  id: number;
  kind: 'success' | 'error' | 'info';
  message: string;
}

export interface ConfirmRequest {
  title: string;
  message: string;
  confirmText?: string;
  danger?: boolean;
}

/** Toasts + confirmation dialog, rendered once by the app shell. */
@Injectable({ providedIn: 'root' })
export class UiService {
  readonly toasts = signal<Toast[]>([]);
  readonly confirmState = signal<(ConfirmRequest & { resolve: (ok: boolean) => void }) | null>(null);
  /** Bumped after any write so pages showing totals (e.g. the shell sync badge) can refresh. */
  readonly dataVersion = signal(0);

  private nextId = 1;

  toast(message: string, kind: Toast['kind'] = 'success', ms = 3500) {
    const id = this.nextId++;
    this.toasts.update((t) => [...t, { id, kind, message }]);
    setTimeout(() => this.dismiss(id), ms);
  }
  success = (m: string) => this.toast(m, 'success');
  error = (m: string) => this.toast(m, 'error', 6000);

  dismiss(id: number) {
    this.toasts.update((t) => t.filter((x) => x.id !== id));
  }

  confirm(req: ConfirmRequest): Promise<boolean> {
    this.confirmState()?.resolve(false);
    return new Promise((resolve) => this.confirmState.set({ ...req, resolve }));
  }

  resolveConfirm(ok: boolean) {
    const state = this.confirmState();
    this.confirmState.set(null);
    state?.resolve(ok);
  }

  dataChanged() {
    this.dataVersion.update((v) => v + 1);
  }
}
