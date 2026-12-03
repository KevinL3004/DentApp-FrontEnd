import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError, timeout } from 'rxjs';
import { TIEMPO_AGOTADO } from './api-error';

const LIMITE_MS = 15_000;

/** Convierte la falta de respuesta en un HttpErrorResponse de estado 0 (la UI lo trata como "sin conexión"). */
export const timeoutInterceptor: HttpInterceptorFn = (req, next) =>
  // Sin límite en /auth/refresh: abortarlo tras rotar la cookie dejaría la sesión desincronizada.
  req.url.endsWith('/auth/refresh') ? next(req) : next(req).pipe(
    timeout(LIMITE_MS),
    catchError((e: unknown) =>
      throwError(() =>
        e instanceof HttpErrorResponse
          ? e
          : new HttpErrorResponse({ status: 0, statusText: TIEMPO_AGOTADO, url: req.url }),
      ),
    ),
  );
