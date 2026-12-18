import { HttpErrorResponse, HttpInterceptorFn, provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { routes } from './app.routes';
import { provideAppIcons } from './icons';
import { AuthService } from './services/auth.service';

/** Any 401 from a protected endpoint means the session ended: return to the login page. */
const sessionInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  return next(req).pipe(
    catchError((err: unknown) => {
      const isAuthCall = req.url.includes('/api/auth/login') || req.url.includes('/api/auth/me');
      if (err instanceof HttpErrorResponse && err.status === 401 && !isAuthCall && auth.isLoggedIn()) auth.clear();
      return throwError(() => err);
    }),
  );
};

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(routes, withComponentInputBinding(), withInMemoryScrolling({ scrollPositionRestoration: 'top' })),
    provideHttpClient(withFetch(), withInterceptors([sessionInterceptor])),
    provideAppIcons(),
    provideAppInitializer(() => inject(AuthService).ensureLoaded()),
  ],
};
