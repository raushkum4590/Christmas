import { Component, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';
import { ModalComponent } from '../components/modal.component';
import type { User } from '../models/models';
import { ApiService, errorMessage } from '../services/api.service';
import { AuthService } from '../services/auth.service';
import { SettingsStore } from '../services/settings.store';
import { UiService } from '../services/ui.service';
import { DayPipe } from '../shared/pipes';

interface ShareDetails {
  name: string;
  email: string;
  role: string;
  password: string;
  link: string;
}

@Component({
  selector: 'app-settings-page',
  imports: [ReactiveFormsModule, LucideDynamicIcon, ModalComponent, DayPipe],
  template: `
    <h1 class="page-title">Settings</h1>
    <p class="mt-1 text-sm text-slate-500">Church details, your password and who can access the app.</p>

    <div class="mt-5 grid items-start gap-4 lg:grid-cols-2">
      <!-- Church details -->
      <section class="card p-5 sm:p-6">
        <div class="flex items-center gap-2"><svg lucideIcon="church" class="size-5 text-pine-700"></svg><h2 class="section-title">Church details</h2></div>
        <form [formGroup]="churchForm" (ngSubmit)="saveChurch()" class="mt-4 space-y-4" novalidate>
          <div>
            <label class="label" for="s-name">Church name</label>
            <input id="s-name" class="input" formControlName="churchName" />
            @if (churchForm.controls.churchName.invalid && churchForm.controls.churchName.touched) {
              <p class="field-error">Enter the church name.</p>
            }
          </div>
          <div>
            <label class="label" for="s-year">Christmas year</label>
            <input id="s-year" class="input" formControlName="eventYear" inputmode="numeric" maxlength="4" />
            @if (churchForm.controls.eventYear.invalid && churchForm.controls.eventYear.touched) {
              <p class="field-error">Enter a 4-digit year.</p>
            }
          </div>
          @if (auth.isAdmin()) {
            <button type="submit" class="btn-primary" [disabled]="savingChurch()"><svg lucideIcon="save" class="size-4"></svg> Save details</button>
          } @else {
            <p class="text-xs text-slate-500">Only administrators can change these details.</p>
          }
        </form>
      </section>

      <!-- Password -->
      <section class="card p-5 sm:p-6">
        <div class="flex items-center gap-2"><svg lucideIcon="key-round" class="size-5 text-pine-700"></svg><h2 class="section-title">Change password</h2></div>
        <p class="mt-1 text-sm text-slate-500">Signed in as {{ auth.user()?.email }}</p>
        <form [formGroup]="pwForm" (ngSubmit)="changePassword()" class="mt-4 space-y-4" novalidate>
          <div>
            <label class="label" for="p-cur">Current password</label>
            <input id="p-cur" class="input" type="password" formControlName="currentPassword" autocomplete="current-password" />
          </div>
          <div>
            <label class="label" for="p-new">New password</label>
            <input id="p-new" class="input" type="password" formControlName="newPassword" autocomplete="new-password" />
            @if (pwForm.controls.newPassword.invalid && pwForm.controls.newPassword.touched) {
              <p class="field-error">At least 8 characters.</p>
            }
          </div>
          <div>
            <label class="label" for="p-conf">Confirm new password</label>
            <input id="p-conf" class="input" type="password" formControlName="confirm" autocomplete="new-password" />
            @if (pwMismatch()) {
              <p class="field-error">Passwords do not match.</p>
            }
          </div>
          <button type="submit" class="btn-primary" [disabled]="savingPw()"><svg lucideIcon="lock" class="size-4"></svg> Update password</button>
        </form>
      </section>
    </div>

    <!-- Users -->
    @if (auth.isAdmin()) {
      <section class="card mt-4 overflow-hidden">
        <div class="flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <div class="flex items-center gap-2"><svg lucideIcon="users" class="size-5 text-pine-700"></svg><h2 class="section-title">Users</h2></div>
            <p class="mt-1 text-sm text-slate-500"><b>Admins</b> can add, edit, delete and sync. <b>Viewers</b> can only see the dashboard.</p>
          </div>
          <button type="button" class="btn-secondary" (click)="openUser(null)"><svg lucideIcon="user-plus" class="size-4"></svg> Add user</button>
        </div>
        <ul class="divide-y divide-slate-100 border-t border-slate-100">
          @for (u of users(); track u.id) {
            <li class="flex flex-wrap items-center gap-3 px-5 py-3">
              <div class="flex size-9 items-center justify-center rounded-full bg-pine-50 text-sm font-bold text-pine-700">{{ u.name.charAt(0).toUpperCase() }}</div>
              <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-medium">{{ u.name }} @if (u.id === auth.user()?.id) {<span class="text-xs text-slate-400">(you)</span>}</p>
                <p class="truncate text-xs text-slate-500">{{ u.email }} · added {{ u.createdAt | day }}</p>
              </div>
              <span class="chip" [class]="u.role === 'admin' ? 'bg-pine-100 text-pine-800' : 'bg-slate-100 text-slate-600'">{{ u.role }}</span>
              @if (u.id !== auth.user()?.id) {
                <button type="button" class="icon-btn" (click)="openShare(u)" aria-label="Share login details" title="Share login details"><svg lucideIcon="share-2" class="size-4"></svg></button>
              }
              <button type="button" class="icon-btn" (click)="openUser(u)" aria-label="Edit user"><svg lucideIcon="pencil" class="size-4"></svg></button>
              @if (u.id !== auth.user()?.id) {
                <button type="button" class="icon-btn hover:bg-berry-50 hover:text-berry-600" (click)="deleteUser(u)" aria-label="Delete user"><svg lucideIcon="trash" class="size-4"></svg></button>
              }
            </li>
          }
        </ul>
      </section>
    }

    <app-modal [open]="userModal() !== null" [title]="userModal()?.editing ? 'Edit user' : 'Add user'" (closed)="userModal.set(null)">
      <form [formGroup]="userForm" (ngSubmit)="saveUser()" class="space-y-4" novalidate>
        <div>
          <label class="label" for="u-name">Name</label>
          <input id="u-name" class="input" formControlName="name" />
        </div>
        <div>
          <label class="label" for="u-email">Email</label>
          <input id="u-email" class="input" type="email" formControlName="email" />
        </div>
        <div>
          <label class="label" for="u-role">Role</label>
          <select id="u-role" class="input" formControlName="role">
            <option value="viewer">Viewer — dashboard only</option>
            <option value="admin">Admin — full access</option>
          </select>
        </div>
        <div>
          <label class="label" for="u-pw">{{ userModal()?.editing ? 'Reset password (leave blank to keep)' : 'Password' }}</label>
          <div class="flex gap-2">
            <input id="u-pw" class="input" [type]="showPw() ? 'text' : 'password'" formControlName="password" autocomplete="new-password" />
            <button type="button" class="btn-secondary shrink-0" (click)="generatePassword()" title="Generate a password"><svg lucideIcon="sparkles" class="size-4"></svg> Generate</button>
          </div>
          <p class="mt-1 text-xs text-slate-500">At least 8 characters. After saving you can share the link, email and password.</p>
        </div>
        @if (userError()) {
          <p class="rounded-xl bg-berry-50 px-3.5 py-2.5 text-sm text-berry-700">{{ userError() }}</p>
        }
        <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" class="btn-secondary" (click)="userModal.set(null)">Cancel</button>
          <button type="submit" class="btn-primary" [disabled]="savingUser()"><svg lucideIcon="save" class="size-4"></svg> Save user</button>
        </div>
      </form>
    </app-modal>

    <!-- Share login: reset the password for an existing user -->
    <app-modal [open]="shareReset() !== null" title="Share login details" (closed)="shareReset.set(null)">
      <form (ngSubmit)="resetAndShare()" class="space-y-4" novalidate>
        <p class="text-sm text-slate-600">
          Passwords are stored encrypted, so the current one can't be shown. Set a new password for
          <b>{{ shareReset()?.name }}</b> ({{ shareReset()?.email }}) to share it.
        </p>
        <div>
          <label class="label" for="sh-pw">New password</label>
          <div class="flex gap-2">
            <input id="sh-pw" class="input font-mono" type="text" name="sharePw" [value]="sharePw()" (input)="sharePw.set($any($event.target).value)" autocomplete="off" />
            <button type="button" class="btn-secondary shrink-0" (click)="sharePw.set(randomPassword())"><svg lucideIcon="sparkles" class="size-4"></svg> Generate</button>
          </div>
          <p class="mt-1 text-xs text-slate-500">At least 8 characters. Their old password will stop working.</p>
        </div>
        @if (userError()) {
          <p class="rounded-xl bg-berry-50 px-3.5 py-2.5 text-sm text-berry-700">{{ userError() }}</p>
        }
        <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" class="btn-secondary" (click)="shareReset.set(null)">Cancel</button>
          <button type="submit" class="btn-primary" [disabled]="savingUser()"><svg lucideIcon="key-round" class="size-4"></svg> Set password &amp; share</button>
        </div>
      </form>
    </app-modal>

    <!-- Share login: the details to send -->
    <app-modal [open]="share() !== null" title="Share dashboard access" (closed)="share.set(null)">
      @if (share(); as s) {
        <div class="space-y-4">
          <p class="text-sm text-slate-600">Send these details to <b>{{ s.name }}</b>. They open the link and sign in to see the dashboard{{ s.role === 'viewer' ? ' (view only, no other pages)' : '' }}.</p>
          <dl class="divide-y divide-slate-100 rounded-xl border border-slate-200">
            @for (row of [{ k: 'Link', v: s.link }, { k: 'Email', v: s.email }, { k: 'Password', v: s.password }]; track row.k) {
              <div class="flex items-center gap-3 px-3.5 py-2.5">
                <dt class="w-20 shrink-0 text-xs font-medium text-slate-500">{{ row.k }}</dt>
                <dd class="min-w-0 flex-1 truncate font-mono text-sm">{{ row.v }}</dd>
                <button type="button" class="icon-btn" (click)="copy(row.v, row.k)" [attr.aria-label]="'Copy ' + row.k"><svg lucideIcon="copy" class="size-4"></svg></button>
              </div>
            }
          </dl>
          <p class="flex gap-2 rounded-xl bg-gold-100 px-3.5 py-2.5 text-xs text-gold-600">
            <svg lucideIcon="info" class="size-4 shrink-0"></svg> The password is shown only now. Copy it before closing this window.
          </p>
          <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <a class="btn-secondary" [href]="whatsappUrl(s)" target="_blank" rel="noopener"><svg lucideIcon="message-circle" class="size-4"></svg> Send on WhatsApp</a>
            <button type="button" class="btn-primary" (click)="copy(shareMessage(s), 'Login details')"><svg lucideIcon="copy" class="size-4"></svg> Copy all</button>
          </div>
        </div>
      }
    </app-modal>
  `,
})
export class SettingsPage implements OnInit {
  private api = inject(ApiService);
  private ui = inject(UiService);
  private store = inject(SettingsStore);
  private fb = inject(NonNullableFormBuilder);
  protected auth = inject(AuthService);

  protected churchForm = this.fb.group({
    churchName: ['', [Validators.required, Validators.maxLength(120)]],
    eventYear: ['', [Validators.required, Validators.pattern(/^\d{4}$/)]],
  });
  protected pwForm = this.fb.group({
    currentPassword: ['', Validators.required],
    newPassword: ['', [Validators.required, Validators.minLength(8)]],
    confirm: ['', Validators.required],
  });
  protected userForm = this.fb.group({
    name: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    role: ['viewer'],
    password: [''],
  });

  protected savingChurch = signal(false);
  protected savingPw = signal(false);
  protected pwMismatch = signal(false);
  protected users = signal<User[]>([]);
  protected userModal = signal<{ editing: User | null } | null>(null);
  protected savingUser = signal(false);
  protected userError = signal<string | null>(null);
  protected showPw = signal(false);
  protected shareReset = signal<User | null>(null);
  protected sharePw = signal('');
  protected share = signal<ShareDetails | null>(null);

  async ngOnInit() {
    await this.store.load();
    this.churchForm.reset(this.store.settings());
    if (!this.auth.isAdmin()) this.churchForm.disable();
    else await this.loadUsers();
  }

  private async loadUsers() {
    try {
      this.users.set(await this.api.users());
    } catch (err) {
      this.ui.error(errorMessage(err));
    }
  }

  protected async saveChurch() {
    this.churchForm.markAllAsTouched();
    if (this.churchForm.invalid) return;
    this.savingChurch.set(true);
    try {
      const v = this.churchForm.getRawValue();
      this.store.set(await this.api.saveSettings({ churchName: v.churchName.trim(), eventYear: v.eventYear.trim() }));
      this.ui.success('Church details saved.');
    } catch (err) {
      this.ui.error(errorMessage(err));
    } finally {
      this.savingChurch.set(false);
    }
  }

  protected async changePassword() {
    this.pwForm.markAllAsTouched();
    const v = this.pwForm.getRawValue();
    this.pwMismatch.set(!!v.confirm && v.confirm !== v.newPassword);
    if (this.pwForm.invalid || this.pwMismatch()) return;
    this.savingPw.set(true);
    try {
      await this.api.changePassword(v.currentPassword, v.newPassword);
      this.pwForm.reset();
      this.ui.success('Password updated.');
    } catch (err) {
      this.ui.error(errorMessage(err));
    } finally {
      this.savingPw.set(false);
    }
  }

  protected openUser(u: User | null) {
    this.userError.set(null);
    this.userForm.reset({ name: u?.name ?? '', email: u?.email ?? '', role: u?.role ?? 'viewer', password: '' });
    this.showPw.set(false);
    if (u) this.userForm.controls.email.disable();
    else this.userForm.controls.email.enable();
    this.userModal.set({ editing: u });
  }

  protected async saveUser() {
    this.userForm.markAllAsTouched();
    const editing = this.userModal()?.editing;
    const v = this.userForm.getRawValue();
    if (this.userForm.invalid) return this.userError.set('Enter a name and a valid email.');
    if ((!editing || v.password) && v.password.length < 8) return this.userError.set('Password must be at least 8 characters.');
    this.savingUser.set(true);
    this.userError.set(null);
    try {
      if (editing) await this.api.updateUser(editing.id, { name: v.name.trim(), role: v.role, password: v.password || undefined });
      else await this.api.createUser({ name: v.name.trim(), email: v.email.trim(), role: v.role, password: v.password });
      this.ui.success(editing ? 'User updated.' : 'User added.');
      this.userModal.set(null);
      if (v.password && editing?.id !== this.auth.user()?.id) {
        this.openShareDetails({ name: v.name.trim(), email: editing?.email ?? v.email.trim(), role: v.role, password: v.password });
      }
      await this.loadUsers();
      if (editing?.id === this.auth.user()?.id) {
        this.auth.user.update((u) => (u ? { ...u, name: v.name.trim(), role: v.role as User['role'] } : u));
      }
    } catch (err) {
      this.userError.set(errorMessage(err));
    } finally {
      this.savingUser.set(false);
    }
  }

  // ---- Share login details -------------------------------------------------

  protected generatePassword() {
    this.userForm.controls.password.setValue(this.randomPassword());
    this.showPw.set(true);
  }

  /** 12 characters, no look-alikes (0/O, 1/l/I) so it is easy to type from a message. */
  protected randomPassword(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    const bytes = crypto.getRandomValues(new Uint32Array(12));
    return Array.from(bytes, (b) => chars[b % chars.length]).join('');
  }

  protected openShare(u: User) {
    this.userError.set(null);
    this.sharePw.set(this.randomPassword());
    this.shareReset.set(u);
  }

  protected async resetAndShare() {
    const u = this.shareReset();
    const password = this.sharePw().trim();
    if (!u) return;
    if (password.length < 8) return this.userError.set('Password must be at least 8 characters.');
    this.savingUser.set(true);
    this.userError.set(null);
    try {
      await this.api.updateUser(u.id, { name: u.name, role: u.role, password });
      this.shareReset.set(null);
      this.openShareDetails({ name: u.name, email: u.email, role: u.role, password });
    } catch (err) {
      this.userError.set(errorMessage(err));
    } finally {
      this.savingUser.set(false);
    }
  }

  private openShareDetails(d: Omit<ShareDetails, 'link'>) {
    const link = `${location.origin}/login?email=${encodeURIComponent(d.email)}`;
    this.share.set({ ...d, link });
  }

  protected shareMessage(s: ShareDetails): string {
    const church = this.store.settings().churchName;
    return [
      `You have been given access to the ${church ? church + ' ' : ''}Christmas Fund dashboard.`,
      '',
      `Link: ${s.link}`,
      `Email: ${s.email}`,
      `Password: ${s.password}`,
      ...(s.role === 'admin' ? ['', 'Please change your password after signing in (Settings → Change password).'] : []),
    ].join('\n');
  }

  protected whatsappUrl(s: ShareDetails): string {
    return `https://wa.me/?text=${encodeURIComponent(this.shareMessage(s))}`;
  }

  protected async copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
      this.ui.success(`${what} copied.`);
    } catch {
      this.ui.error('Could not copy. Select the text and copy it manually.');
    }
  }

  protected async deleteUser(u: User) {
    const ok = await this.ui.confirm({ title: `Remove ${u.name}?`, message: `${u.email} will no longer be able to sign in.`, confirmText: 'Remove', danger: true });
    if (!ok) return;
    try {
      await this.api.deleteUser(u.id);
      this.ui.success('User removed.');
      await this.loadUsers();
    } catch (err) {
      this.ui.error(errorMessage(err));
    }
  }
}
