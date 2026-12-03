import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError, timeout } from 'rxjs';
import { TIEMPO_AGOTADO } from './api-error';

const LIMITE_MS = 15_000;
/** Solo /auth/refresh: abortarlo justo tras rotar la cookie desincronizaría la sesión, pero no debe colgarse para siempre. */
const LIMITE_REFRESH_MS = 60_000;

/** Convierte la falta de respuesta en un HttpErrorResponse de estado 0 (la UI lo trata como "sin conexión"). */
export const timeoutInterceptor: HttpInterceptorFn = (req, next) =>
  next(req).pipe(
    timeout(req.url.endsWith('/auth/refresh') ? LIMITE_REFRESH_MS : LIMITE_MS),
    catchError((e: unknown) =>
      throwError(() =>
        e instanceof HttpErrorResponse
          ? e
          : new HttpErrorResponse({ status: 0, statusText: TIEMPO_AGOTADO, url: req.url }),
      ),
    ),
  );
