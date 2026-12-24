import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { Session } from './session';

/** Adds the token, and on a 401 refreshes it once and tries again. */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  if (request.url.startsWith('/api/auth/')) {
    return next(request);
  }
  const session = inject(Session);
  const withToken = (r: HttpRequest<unknown>) => {
    const token = session.data()?.accessToken;
    return token ? r.clone({ setHeaders: { Authorization: 'Bearer ' + token } }) : r;
  };
  return next(withToken(request)).pipe(
    catchError((error: HttpErrorResponse) =>
      error.status === 401 && session.data()
        ? from(session.refresh()).pipe(
            switchMap((ok) => (ok ? next(withToken(request)) : throwError(() => error))))
        : throwError(() => error)),
  );
};
