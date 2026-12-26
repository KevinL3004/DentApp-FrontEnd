import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { PortalSesionService } from './portal-sesion.service';

const RUTA_CAMBIO = '/portal/cambiar-password';

/** Exige sesión del paciente (la restaura con la cookie) y fuerza el cambio de la contraseña temporal. */
export const portalSesionGuard: CanActivateFn = async (_ruta, estado) => {
  const sesion = inject(PortalSesionService);
  const router = inject(Router);
  const inicio = await sesion.iniciar();
  if (inicio === 'error') return router.createUrlTree(['/portal/sin-conexion']);
  if (inicio === 'sin-sesion') return router.createUrlTree(['/portal/entrar']);
  if (sesion.debeCambiarPassword() && !estado.url.startsWith(RUTA_CAMBIO)) return router.createUrlTree([RUTA_CAMBIO]);
  return true;
};

/** Pantallas de entrada: si ya hay sesión (cookie válida) se salta a la app. Una red caída no impide ver el login. */
export const portalVisitanteGuard: CanActivateFn = async () => {
  const sesion = inject(PortalSesionService);
  const router = inject(Router);
  const inicio = await sesion.iniciar();
  if (inicio !== 'ok') return true;
  return router.createUrlTree([sesion.debeCambiarPassword() ? RUTA_CAMBIO : '/portal']);
};

/** El cambio obligatorio solo existe mientras la contraseña es temporal. */
export const portalSoloTemporalGuard: CanActivateFn = async () => {
  const sesion = inject(PortalSesionService);
  const router = inject(Router);
  await sesion.iniciar();
  return sesion.debeCambiarPassword() ? true : router.createUrlTree(['/portal']);
};

/** Las pantallas con datos necesitan un paciente y una clínica elegidos; si no, se vuelve al inicio (selector). */
export const portalContextoGuard: CanActivateFn = async () => {
  const sesion = inject(PortalSesionService);
  const router = inject(Router); // antes del await: después ya no hay contexto de inyección
  await sesion.iniciar();
  return sesion.enlaceId() ? true : router.createUrlTree(['/portal']);
};
