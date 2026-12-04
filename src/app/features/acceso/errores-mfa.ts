import { leerError, mensajeError } from '../../core/http/api-error';
import { AuthService } from '../../core/auth/auth.service';

export type ResultadoErrorMfa = { tipo: 'codigo' } | { tipo: 'reiniciado' } | { tipo: 'mensaje'; texto: string };

/**
 * Errores de activar/verificar MFA: el código incorrecto se queda en pantalla; cualquier otro 401
 * (mfaToken vencido, bloqueo) devuelve al login conservando el correo.
 */
export function manejarErrorMfa(e: unknown, auth: AuthService): ResultadoErrorMfa {
  const err = leerError(e);
  if (err.status === 401 && err.codigo === 'CODIGO_INVALIDO') return { tipo: 'codigo' };
  if (err.status === 401) {
    auth.reiniciarLogin(
      err.codigo === 'CREDENCIALES_INVALIDAS'
        ? 'No pudimos verificar tu acceso. Inicia sesión de nuevo.'
        : 'Pasó demasiado tiempo. Inicia sesión de nuevo.',
    );
    return { tipo: 'reiniciado' };
  }
  if (err.status === 400) return { tipo: 'mensaje', texto: 'Revisa el código e inténtalo de nuevo.' };
  return { tipo: 'mensaje', texto: mensajeError(e) };
}
