import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { PasoMfa, Rol } from './auth.models';
import { rutaInternaSegura } from './ruta-segura';

const volverDe = (url: string) => {
  const ruta = rutaInternaSegura(url.split('?')[0]);
  return ruta && ruta !== '/' ? { volver: ruta } : undefined;
};

/** Exige sesión (restaurándola por cookie si hace falta) y respeta los pasos obligatorios. */
export const sesionGuard: CanActivateFn = async (_ruta, estado) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const inicio = await auth.iniciar();
  if (inicio === 'error') return router.createUrlTree(['/sin-conexion'], { queryParams: volverDe(estado.url) });
  if (inicio === 'sin-sesion') return router.createUrlTree(['/iniciar-sesion'], { queryParams: volverDe(estado.url) });
  if (auth.codigosPendientes()) return router.createUrlTree(['/mfa/codigos-recuperacion']);
  if (auth.usuario()?.debeCambiarPassword && !estado.url.startsWith('/cambiar-password-temporal')) {
    return router.createUrlTree(['/cambiar-password-temporal']);
  }
  return true;
};

/** Pantalla de login: si ya hay sesión (cookie válida) se salta al inicio. */
export const soloVisitanteGuard: CanActivateFn = async (ruta) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const inicio = await auth.iniciar();
  if (inicio === 'error') return router.createUrlTree(['/sin-conexion']);
  if (inicio === 'ok') return router.parseUrl(auth.codigosPendientes() ? '/mfa/codigos-recuperacion' : auth.destinoPostLogin());
  auth.fijarVolver(ruta.queryParamMap.get('volver'));
  return true;
};

export const mfaGuard =
  (paso: PasoMfa): CanActivateFn =>
  () => {
    const auth = inject(AuthService);
    return auth.mfa()?.paso === paso ? true : inject(Router).createUrlTree(['/iniciar-sesion']);
  };

export const codigosGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.autenticado() && auth.codigosPendientes() ? true : inject(Router).createUrlTree(['/']);
};

// Los guards de una misma ruta corren en paralelo: estos esperan a que la sesión esté restaurada.
export const soloConPasswordTemporalGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.iniciar();
  return auth.usuario()?.debeCambiarPassword ? true : router.createUrlTree(['/']);
};

export const rolGuard =
  (...roles: Rol[]): CanActivateFn =>
  async () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    await auth.iniciar();
    const rol = auth.usuario()?.rol;
    return rol && roles.includes(rol) ? true : router.createUrlTree(['/sin-acceso']);
  };
