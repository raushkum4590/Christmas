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
      { path: 'requirements', title: 'Contribution Requirements · Christmas Fund', loadComponent: () => import('./pages/requirements.page').then((m) => m.RequirementsPage) },
      { path: 'contributors', title: 'Contributors · Christmas Fund', loadComponent: () => import('./pages/contributors.page').then((m) => m.ContributorsPage) },
      { path: 'add-contribution', title: 'Add Contribution · Christmas Fund', loadComponent: () => import('./pages/add-contribution.page').then((m) => m.AddContributionPage) },
      { path: 'expenses', title: 'Expenses · Christmas Fund', loadComponent: () => import('./pages/expenses.page').then((m) => m.ExpensesPage) },
      { path: 'reports', title: 'Financial Reports · Christmas Fund', loadComponent: () => import('./pages/reports.page').then((m) => m.ReportsPage) },
      { path: 'google-sheets', title: 'Google Sheets · Christmas Fund', loadComponent: () => import('./pages/sheets.page').then((m) => m.SheetsPage) },
      { path: 'settings', title: 'Settings · Christmas Fund', loadComponent: () => import('./pages/settings.page').then((m) => m.SettingsPage) },
    ],
  },
  { path: '**', redirectTo: '' },
];
