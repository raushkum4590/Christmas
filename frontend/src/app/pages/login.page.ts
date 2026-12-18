import { Component, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiService, errorMessage } from '../services/api.service';
import { AuthService } from '../services/auth.service';

@Component({
  selector: 'app-login-page',
  imports: [ReactiveFormsModule, LucideDynamicIcon],
  template: `
    <div class="grid min-h-dvh lg:grid-cols-2">
      <!-- Festive panel -->
      <section class="relative hidden overflow-hidden bg-pine-900 p-12 text-white lg:flex lg:flex-col">
        <div class="pointer-events-none absolute inset-0 opacity-[0.07]" style="background-image: radial-gradient(circle at 1px 1px, white 1px, transparent 0); background-size: 28px 28px"></div>
        <div class="relative flex items-center gap-3">
          <div class="flex size-12 items-center justify-center rounded-2xl bg-pine-700 ring-1 ring-pine-500/40">
            <svg lucideIcon="tree-pine" class="size-7 text-pine-200"></svg>
          </div>
          <p class="font-display text-xl font-bold">Christmas Fund</p>
        </div>
        <div class="relative mt-auto max-w-md">
          <svg lucideIcon="star" class="size-8 fill-gold-400 text-gold-400"></svg>
          <h1 class="mt-5 font-display text-4xl leading-tight font-bold text-white">
            Every gift counted.<br />Every rupee accounted for.
          </h1>
          <p class="mt-4 text-pine-200">
            Track Christmas targets, contributions from every member, and expenses — with a live balance the whole committee can trust.
          </p>
        </div>
        <div class="relative mt-10 flex gap-2">
          <span class="h-1.5 w-10 rounded-full bg-berry-500"></span>
          <span class="h-1.5 w-6 rounded-full bg-gold-400"></span>
          <span class="h-1.5 w-3 rounded-full bg-pine-400"></span>
        </div>
      </section>

      <!-- Sign-in form -->
      <section class="flex items-center justify-center px-5 py-12 sm:px-8">
        <div class="w-full max-w-sm">
          <div class="mb-8 flex items-center gap-3 lg:hidden">
            <div class="flex size-11 items-center justify-center rounded-2xl bg-pine-800">
              <svg lucideIcon="tree-pine" class="size-6 text-pine-200"></svg>
            </div>
            <p class="font-display text-xl font-bold">Christmas Fund</p>
          </div>
          <h2 class="font-display text-3xl font-bold">Welcome back</h2>
          <p class="mt-1.5 text-sm text-slate-500">Sign in to manage contributions and expenses.</p>

          @if (noUsers()) {
            <div class="mt-6 flex gap-3 rounded-xl border border-gold-400/40 bg-gold-100 p-3.5 text-sm text-gold-600">
              <svg lucideIcon="info" class="mt-0.5 size-4 shrink-0"></svg>
              <p>No accounts exist yet. Run <code class="rounded bg-white/70 px-1 font-mono text-xs">npm run db:seed</code> to create the admin account.</p>
            </div>
          }

          <form [formGroup]="form" (ngSubmit)="submit()" class="mt-8 space-y-4" novalidate>
            <div>
              <label class="label" for="email">Email</label>
              <div class="relative">
                <svg lucideIcon="mail" class="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400"></svg>
                <input id="email" class="input pl-10" type="email" formControlName="email" autocomplete="username" placeholder="you@example.com" />
              </div>
            </div>
            <div>
              <label class="label" for="password">Password</label>
              <div class="relative">
                <svg lucideIcon="lock" class="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400"></svg>
                <input id="password" class="input pl-10" type="password" formControlName="password" autocomplete="current-password" placeholder="••••••••" />
              </div>
            </div>
            @if (error()) {
              <p class="flex items-center gap-2 rounded-xl bg-berry-50 px-3.5 py-2.5 text-sm text-berry-700">
                <svg lucideIcon="circle-exclamation-point" class="size-4 shrink-0"></svg>{{ error() }}
              </p>
            }
            <button type="submit" class="btn-primary w-full py-3" [disabled]="loading()">
              @if (loading()) {
                <svg lucideIcon="loader-circle" class="size-4 animate-spin"></svg> Signing in…
              } @else {
                Sign in <svg lucideIcon="arrow-right" class="size-4"></svg>
              }
            </button>
          </form>
        </div>
      </section>
    </div>
  `,
})
export class LoginPage implements OnInit {
  private auth = inject(AuthService);
  private api = inject(ApiService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  protected form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });
  protected loading = signal(false);
  protected error = signal<string | null>(null);
  protected noUsers = signal(false);

  ngOnInit() {
    // Shared access links look like /login?email=someone@example.com
    const email = this.route.snapshot.queryParamMap.get('email');
    if (email) this.form.controls.email.setValue(email);
    this.api
      .setupStatus()
      .then((s) => this.noUsers.set(!s.hasUsers))
      .catch(() => undefined);
  }

  protected async submit() {
    if (this.form.invalid) {
      this.error.set('Enter your email and password.');
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    try {
      const { email, password } = this.form.getRawValue();
      await this.auth.login(email.trim(), password);
      await this.router.navigateByUrl('/dashboard');
    } catch (err) {
      this.error.set(errorMessage(err, 'Could not sign in.'));
    } finally {
      this.loading.set(false);
    }
  }
}
