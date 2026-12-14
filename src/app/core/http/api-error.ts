import { HttpErrorResponse } from '@angular/common/http';

/** Error de la API normalizado: la UI nunca muestra `mensaje` crudo del servidor. */
export interface ApiError {
  /** 0 = sin red o tiempo agotado. */
  status: number;
  codigo?: string;
  /** El servidor no respondió (sin red o tiempo agotado). */
  red: boolean;
  tiempoAgotado: boolean;
  /** Segundos de la cabecera Retry-After (429), si llegó. */
  reintentarEnS?: number;
  /** `detalle` del 409/422 (solo ids y horas, sin textos libres); estructura sin validar. */
  detalle?: unknown;
}

export const TIEMPO_AGOTADO = 'TIEMPO_AGOTADO';

export function leerError(e: unknown): ApiError {
  if (e instanceof HttpErrorResponse) {
    const cuerpo = e.error as { codigo?: unknown; detalle?: unknown } | null;
    const codigo = typeof cuerpo?.codigo === 'string' ? cuerpo.codigo : undefined;
    const espera = Number(e.headers?.get('Retry-After'));
    return {
      status: e.status,
      codigo,
      red: e.status === 0,
      tiempoAgotado: e.status === 0 && e.statusText === TIEMPO_AGOTADO,
      reintentarEnS: Number.isFinite(espera) && espera > 0 ? Math.ceil(espera) : undefined,
      detalle: cuerpo?.detalle,
    };
  }
  return { status: 0, red: true, tiempoAgotado: false };
}

const POR_CODIGO: Record<string, string> = {
  ROL_NO_PERMITIDO: 'No puedes gestionar ese rol.',
  ROL_PROPIO: 'No puedes cambiar tu propio rol.',
  OPERACION_PROPIA: 'No puedes hacerlo sobre ti mismo.',
  ULTIMO_GESTOR: 'Debe quedar al menos un doctor activo en la clínica.',
  CORREO_REGISTRADO: 'Ese correo ya está registrado. Usa otro correo.',
  COLEGIADO_REQUERIDO: 'El número de colegiado es obligatorio para un doctor.',
  VERSION: 'Los datos cambiaron mientras los editabas. Cargamos la versión nueva; revisa y guarda de nuevo.',
  PASSWORD_DEBIL:
    'Esa contraseña no es suficientemente segura. Usa al menos 12 caracteres y no incluyas tu nombre ni tu correo.',
  PASSWORD_COMUN: 'Esa contraseña es muy común. Elige una frase más difícil de adivinar.',
  PASSWORD_IGUAL: 'La contraseña nueva debe ser distinta de la actual.',
  ORIGEN_NO_PERMITIDO: 'No se pudo verificar tu sesión. Avisa al soporte de DentApp.',
};

function textoEspera(s?: number): string {
  if (!s) return 'Espera un minuto';
  if (s < 60) return `Espera ${s} ${s === 1 ? 'segundo' : 'segundos'}`;
  const min = Math.ceil(s / 60);
  return `Espera ${min} ${min === 1 ? 'minuto' : 'minutos'}`;
}

/** Texto de interfaz para un error de la API (catálogo de la especificación, §7). */
export function mensajeError(e: unknown): string {
  const err = leerError(e);
  if (err.red) return 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.';
  if (err.status === 429) return `Demasiados intentos. ${textoEspera(err.reintentarEnS)} e inténtalo de nuevo.`;
  if (err.status >= 500) return 'Algo salió mal de nuestro lado. Inténtalo de nuevo en unos minutos.';
  if (err.codigo === 'ACCESO_DENEGADO') return 'No tienes permiso para esta acción.';
  if (err.codigo && POR_CODIGO[err.codigo]) return POR_CODIGO[err.codigo];
  if (err.status === 400) return 'Revisa los datos e inténtalo de nuevo.';
  return 'Algo salió mal. Inténtalo de nuevo.';
}
