import { HttpErrorResponse, HttpEventType, HttpHandlerFn, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, tap, throwError } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';
import { leerError } from '../http/api-error';
import { AuthService } from './auth.service';

/** Rutas donde un 401 nunca debe disparar un refresh (son parte del propio ingreso o de la recuperación, públicas y sin Bearer). */
const SIN_REFRESH = ['/auth/login', '/auth/mfa/', '/auth/refresh', '/auth/password/'];

function conToken(req: HttpRequest<unknown>, token: string | null): HttpRequest<unknown> {
  return token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
}

/**
 * Añade el Bearer y, ante `SESION_INVALIDA`, renueva el token una vez (serializado entre pestañas)
 * y reintenta la petición original una sola vez. Un 401 con otro código (contraseña actual
 * incorrecta, código MFA inválido…) nunca expulsa al usuario.
 */
export const authInterceptor: HttpInterceptorFn = (req, next: HttpHandlerFn) => {
  const auth = inject(AuthService);
  const base = inject(AppConfigService).apiUrl();
  if (!base || !(req.url === base || req.url.startsWith(base + '/'))) return next(req);

  const ruta = req.url.slice(base.length);
  if (ruta.startsWith('/portal/')) return next(req); // el portal del paciente tiene su propio interceptor y sesión
  const esIngreso = SIN_REFRESH.some((r) => ruta.startsWith(r));
  const tokenUsado = esIngreso ? null : auth.accessToken();

  return next(conToken(req, tokenUsado)).pipe(
    tap({ next: (ev) => ev.type !== HttpEventType.Sent && auth.registrarLlamada() }),
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse)) return throwError(() => error);
      const { status, codigo } = leerError(error);
      if (status === 403 && codigo === 'CAMBIO_PASSWORD_REQUERIDO') {
        auth.exigirCambioPassword();
        return throwError(() => error);
      }
      if (esIngreso || status !== 401 || codigo !== 'SESION_INVALIDA') return throwError(() => error);

      return from(auth.renovar(tokenUsado)).pipe(
        switchMap((resultado) => {
          if (resultado === 'ok') return next(conToken(req, auth.accessToken()));
          if (resultado === 'invalida') auth.expirar();
          return throwError(() => error);
        }),
      );
    }),
  );
};
