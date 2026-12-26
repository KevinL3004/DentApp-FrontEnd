import { HttpErrorResponse, HttpEventType, HttpHandlerFn, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, tap, throwError } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';
import { leerError } from '../http/api-error';
import { PortalSesionService } from './portal-sesion.service';

/** Rutas públicas del portal (sin token). Un 401 aquí nunca dispara refresh: es parte del propio ingreso. */
const SIN_SESION = ['/portal/auth/login', '/portal/auth/refresh', '/portal/registro', '/portal/solicitar-borrado', '/portal/clinicas/'];

function conToken(req: HttpRequest<unknown>, token: string | null): HttpRequest<unknown> {
  return token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
}

/**
 * Interceptor del portal del paciente (el del personal ignora `/portal/*`). Añade el Bearer del paciente y, **solo** ante
 * 401 `SESION_INVALIDA`, renueva el token una vez (serializado entre pestañas) y reintenta una sola vez. Un 401
 * `PASSWORD_ACTUAL_INCORRECTA` o `CREDENCIALES_INVALIDAS` jamás renueva ni cierra la sesión.
 */
export const portalInterceptor: HttpInterceptorFn = (req, next: HttpHandlerFn) => {
  const base = inject(AppConfigService).apiUrl();
  if (!base || !req.url.startsWith(base + '/portal/')) return next(req);
  const sesion = inject(PortalSesionService);

  const ruta = req.url.slice(base.length);
  const publica = SIN_SESION.some((r) => ruta.startsWith(r));
  const tokenUsado = publica ? null : sesion.accessToken();

  return next(conToken(req, tokenUsado)).pipe(
    tap({ next: (ev) => ev.type !== HttpEventType.Sent && sesion.registrarLlamada() }),
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse)) return throwError(() => error);
      const { status, codigo } = leerError(error);
      if (status === 403 && codigo === 'CAMBIO_PASSWORD_REQUERIDO') {
        sesion.exigirCambioPassword();
        return throwError(() => error);
      }
      if (publica || status !== 401 || codigo !== 'SESION_INVALIDA') return throwError(() => error);

      return from(sesion.renovar(tokenUsado)).pipe(
        switchMap((resultado) => {
          if (resultado === 'ok') return next(conToken(req, sesion.accessToken()));
          if (resultado === 'invalida') sesion.expirar();
          return throwError(() => error);
        }),
      );
    }),
  );
};
