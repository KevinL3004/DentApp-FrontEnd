import { leerError, mensajeError } from '../http/api-error';

/** Textos de la especificación (§12) para los códigos de la configuración de la agenda. */
const POR_CODIGO: Record<string, string> = {
  VERSION_DESACTUALIZADA: 'Otra persona cambió esto mientras lo editabas. Cargamos la versión nueva; revisa y guarda de nuevo.',
  HORARIO_INVALIDO: 'El horario no es válido. Revisa las horas de apertura, cierre y pausa.',
  MONTO_INVALIDO: 'Revisa el monto: usa números con hasta 2 decimales, por ejemplo 200.00.',
  OTRO_NO_DESACTIVABLE: '«Otro» no se puede desactivar. Siempre debe estar disponible.',
  DOCTOR_NO_VALIDO: 'Ese doctor ya no está disponible. Elige otro.',
  BLOQUEO_PASADO: 'No se puede bloquear un horario que ya pasó.',
  ACCION_NO_PERMITIDA: 'Solo el doctor o la encargada pueden hacer esto.',
  FECHA_FUERA_DE_RANGO: 'La fecha está demasiado lejos: el bloqueo no puede terminar a más de 2 años desde hoy.',
  GOOGLE_NO_CONFIGURADO: 'Google todavía no está configurado en DentApp. Avisa a quien administra el sistema.',
  GOOGLE_SIN_CONEXION: 'Google no está conectado. Conéctalo para continuar.',
  GOOGLE_PERMISO_CADUCADO: 'Google dejó de dar permiso a DentApp. Conéctalo de nuevo para continuar.',
  GOOGLE_NO_RESPONDE: 'Google no está respondiendo. Inténtalo de nuevo en unos minutos.',
  GOOGLE_CALENDARIO_NO_VALIDO: 'Ese calendario ya no está disponible en Google. Actualiza la lista y elige otro.',
  GOOGLE_IMPORTACION_YA_REALIZADA: 'Esta clínica ya importó sus eventos de Google. La importación se hace una sola vez y no se repite.',
  VALIDACION: 'Revisa los datos elegidos e inténtalo de nuevo.',
  GOOGLE_IMPORTACION_EN_CURSO: 'La importación está en curso; espera a que termine o desconecta.',
  GOOGLE_IMPORTACION_NO_FALLIDA: 'La importación no necesita reintento. Actualizamos el estado.',
  RANGO_INVALIDO: 'Revisa las fechas: el rango no es válido.',
  ORDEN_INCOMPLETO: 'La lista cambió mientras la ordenabas. Cargamos la versión nueva; vuelve a intentarlo.',
  OP_ID_EN_USO: 'No se pudo guardar. Inténtalo de nuevo.',
  ID_INVALIDO: 'No se pudo guardar. Inténtalo de nuevo.',
};

export interface ContextoError {
  /** Texto de `NOMBRE_DUPLICADO` según la pantalla (sillón u opción de catálogo). */
  duplicado?: string;
  /** Texto del 404 según el recurso. */
  noEncontrado?: string;
}

export function esConflictoVersion(e: unknown): boolean {
  const err = leerError(e);
  return err.status === 409 && err.codigo === 'VERSION_DESACTUALIZADA';
}

export function esAccesoDenegado(e: unknown): boolean {
  const err = leerError(e);
  return err.status === 403 && err.codigo !== 'ACCION_NO_PERMITIDA';
}

/** Texto de interfaz para un error de la configuración de la agenda; nunca el `mensaje` crudo del servidor. */
export function mensajeErrorAgenda(e: unknown, contexto: ContextoError = {}): string {
  const err = leerError(e);
  if (err.status === 404) return contexto.noEncontrado ?? 'No encontramos lo que buscabas.';
  if (err.codigo === 'NOMBRE_DUPLICADO') return contexto.duplicado ?? 'Ya existe una opción con ese nombre.';
  if (err.codigo && POR_CODIGO[err.codigo]) return POR_CODIGO[err.codigo];
  return mensajeError(e);
}

/** Resultado de una acción puntual que chocó con otra edición (409 `VERSION_DESACTUALIZADA`). */
export const CONFLICTO_VERSION = 'CONFLICTO_VERSION' as const;

/**
 * Ejecuta una acción puntual (desactivar, eliminar, renombrar…). Si otra persona cambió el recurso,
 * refresca los datos con `alConflicto` y devuelve `CONFLICTO_VERSION` para que el diálogo se cierre y
 * la pantalla avise; cualquier otro error se propaga para mostrarse en el diálogo.
 */
export async function ejecutarOConflicto<T>(accion: () => Promise<T>, alConflicto: () => Promise<unknown>): Promise<T | typeof CONFLICTO_VERSION> {
  try {
    return await accion();
  } catch (e) {
    if (!esConflictoVersion(e)) throw e;
    await alConflicto();
    return CONFLICTO_VERSION;
  }
}
