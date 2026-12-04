import { Rol } from './auth.models';

/** Espejo en cliente de la política del API (comodidad de interfaz; el servidor siempre revalida). */
export function puedeGestionar(rolActor: Rol | undefined, rolObjetivo: Rol): boolean {
  if (rolActor === 'DOCTOR') return true;
  if (rolActor === 'ASISTENTE_ENCARGADA') return rolObjetivo === 'ASISTENTE';
  return false;
}
