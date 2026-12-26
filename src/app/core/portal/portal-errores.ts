import { leerError } from '../http/api-error';

/** Segundos de espera ante un 429 sin `Retry-After` (decisión del CTO, 2026-12-25). */
export const ESPERA_429_S = 30;

/**
 * Mapa único código del API → texto del portal (`docs/design/portal.md` §0). Siempre por código: el `mensaje` crudo del
 * servidor nunca se muestra y ningún texto revela si un celular, correo, DPI o clínica existe.
 */
const POR_CODIGO: Record<string, string> = {
  CREDENCIALES_INVALIDAS: 'Celular, correo o contraseña incorrectos.',
  SESION_INVALIDA: 'Tu sesión terminó. Entra de nuevo.',
  PASSWORD_ACTUAL_INCORRECTA: 'La contraseña actual no es correcta.',
  ACCESO_DENEGADO: 'No tienes acceso a esta sección.',
  NO_ENCONTRADO: 'No encontramos esta información. Puede que ya no esté disponible.',
  PASSWORD_DEBIL: 'Elige otra contraseña: al menos 12 caracteres, que no sea común ni contenga tu nombre, celular o correo.',
  MENOR_DE_EDAD: 'Para menores de 18 años la solicitud la hace su madre, padre o tutor.',
  TERMINOS_DESACTUALIZADOS: 'Los términos cambiaron. Léelos y acéptalos de nuevo.',
  IDENTIFICADOR_NO_DISPONIBLE: 'Ese celular o correo no está disponible.',
  HORARIO_NO_DISPONIBLE: 'Ese horario ya no está disponible. Elige otro.',
  LIMITE_CITAS: 'Ya tienes el máximo de citas apartadas. Llama a la clínica.',
  COMPROBANTE_EN_REVISION: 'Ya enviaste un comprobante; la clínica lo está revisando.',
  CITA_NO_ADMITE_COMPROBANTE: 'Esta cita ya no necesita comprobante.',
  COMPROBANTE_RECHAZOS_AGOTADOS: 'Esta cita ya no admite más comprobantes. Llama a la clínica.',
  ARCHIVO_MUY_GRANDE: 'La imagen pesa más de 5 MB. Elige una más ligera.',
  ARCHIVO_TIPO_NO_PERMITIDO: 'Solo se aceptan fotos JPG o PNG.',
  ARCHIVO_NO_DISPONIBLE: 'La imagen no está disponible por ahora.',
  FECHA_PAGO_INVALIDA: 'La fecha del pago no es válida: no puede ser futura ni de hace más de 60 días.',
  MONTO_INVALIDO: 'El monto no es válido. Revísalo.',
  REFERENCIA_REQUERIDA: 'Escribe la referencia o número de boleta.',
};

export const TEXTO_CREDENCIALES = POR_CODIGO['CREDENCIALES_INVALIDAS'];
export const TEXTO_SIN_RED = 'Necesitas conexión a internet para ver esto.';
export const TEXTO_5XX = 'No se pudo cargar. Inténtalo de nuevo.';
export const TEXTO_429 = 'Demasiados intentos. Espera un momento e inténtalo otra vez.';
export const TEXTO_VALIDACION = 'Revisa los campos marcados.';
export const TEXTO_NO_ENCONTRADO = POR_CODIGO['NO_ENCONTRADO'];

/** Texto de interfaz para un error del portal. `extra` sobrescribe códigos concretos (p. ej. «La contraseña no es correcta.»). */
export function mensajePortal(e: unknown, extra: Record<string, string> = {}): string {
  const err = leerError(e);
  if (err.red) return TEXTO_SIN_RED;
  if (err.status === 429) return TEXTO_429;
  if (err.status >= 500) return TEXTO_5XX;
  if (err.codigo && extra[err.codigo]) return extra[err.codigo];
  if (err.codigo && POR_CODIGO[err.codigo]) return POR_CODIGO[err.codigo];
  // El 404 es uniforme: no distingue enlace inactivo, portal desactivado ni dato ajeno.
  if (err.status === 404) return TEXTO_NO_ENCONTRADO;
  if (err.status === 400 || err.status === 422) return TEXTO_VALIDACION;
  if (err.status === 403) return POR_CODIGO['ACCESO_DENEGADO'];
  return 'Algo salió mal. Inténtalo de nuevo.';
}

/** Segundos que se deshabilita el botón tras un 429: `Retry-After` o 30 s. `null` si el error no es un 429. */
export function esperaTras429(e: unknown): number | null {
  const err = leerError(e);
  return err.status === 429 ? (err.reintentarEnS ?? ESPERA_429_S) : null;
}

export const esSinRed = (e: unknown): boolean => leerError(e).red;
export const esNoEncontrado = (e: unknown): boolean => leerError(e).status === 404;
