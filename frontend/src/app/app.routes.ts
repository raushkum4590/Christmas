import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { ShellComponent } from './components/shell.component';
import { AuthService } from './services/auth.service';

// inject() is only valid before the first `await`, so resolve every dependency up front.
const authGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ensureLoaded();
  return auth.isLoggedIn() || router.parseUrl('/login');
};

const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ensureLoaded();
  return !auth.isLoggedIn() || router.parseUrl('/dashboard');
};

/** Viewers can only see the dashboard; every other page is for admins. */
const adminGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ensureLoaded();
  return auth.isAdmin() || router.parseUrl('/dashboard');
};

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    title: 'Sign in · Christmas Fund',
    loadComponent: () => import('./pages/login.page').then((m) => m.LoginPage),
  },
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', title: 'Dashboard · Christmas Fund', loadComponent: () => import('./pages/dashboard.page').then((m) => m.DashboardPage) },
      { path: 'requirements', canActivate: [adminGuard], title: 'Contribution Requirements · Christmas Fund', loadComponent: () => import('./pages/requirements.page').then((m) => m.RequirementsPage) },
      { path: 'contributors', canActivate: [adminGuard], title: 'Contributors · Christmas Fund', loadComponent: () => import('./pages/contributors.page').then((m) => m.ContributorsPage) },
      { path: 'add-contribution', canActivate: [adminGuard], title: 'Add Contribution · Christmas Fund', loadComponent: () => import('./pages/add-contribution.page').then((m) => m.AddContributionPage) },
      { path: 'expenses', canActivate: [adminGuard], title: 'Expenses · Christmas Fund', loadComponent: () => import('./pages/expenses.page').then((m) => m.ExpensesPage) },
      { path: 'reports', canActivate: [adminGuard], title: 'Financial Reports · Christmas Fund', loadComponent: () => import('./pages/reports.page').then((m) => m.ReportsPage) },
      { path: 'google-sheets', canActivate: [adminGuard], title: 'Google Sheets · Christmas Fund', loadComponent: () => import('./pages/sheets.page').then((m) => m.SheetsPage) },
      { path: 'settings', canActivate: [adminGuard], title: 'Settings · Christmas Fund', loadComponent: () => import('./pages/settings.page').then((m) => m.SettingsPage) },
    ],
  },
  { path: '**', redirectTo: '' },
];
