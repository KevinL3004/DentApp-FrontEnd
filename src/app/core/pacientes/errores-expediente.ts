import { leerError, mensajeError } from '../http/api-error';

/** Textos de la especificación (`docs/design/expediente.md` §0, §3–§5); nunca el `mensaje` crudo del servidor. */
const POR_CODIGO: Record<string, string> = {
  DPI_INVALIDO: 'El DPI no es válido. Debe tener 13 dígitos.',
  MUNICIPIO_INVALIDO: 'Elige un municipio válido.',
  TUTOR_REQUERIDO: 'Un menor de edad necesita al menos un tutor. Agrégalo primero.',
  TELEFONO_INVALIDO: 'El teléfono debe tener 8 dígitos.',
  FORMULARIO_INVALIDO: 'Revisa los campos de la historia: alguno no es válido.',
  PIEZA_INVALIDA: 'Pieza no válida. Usa numeración FDI (11–48, 51–85).',
  CITA_NO_VALIDA: 'Elige una cita atendida de este paciente.',
  VISIBILIDAD_INVALIDA: 'Esa visibilidad no se puede elegir aquí.',
  CURSOR_INVALIDO: 'La lista cambió. La cargamos de nuevo desde el inicio.',
  YA_COMPARTIDA: 'La nota ya estaba compartida. Actualizamos la lista.',
  NO_COMPARTIDA: 'La nota ya estaba sin compartir. Actualizamos la lista.',
  ARCHIVO_TIPO_NO_PERMITIDO: 'Usa una imagen JPG o PNG.',
  ARCHIVO_MUY_GRANDE: 'La imagen supera 5 MB.',
  ARCHIVO_NO_DISPONIBLE: 'La imagen no está disponible por ahora.',
  FECHA_INVALIDA: 'La fecha de atención no es válida.',
};

export interface ContextoExpediente {
  /** Texto del 403 según la acción. */
  acceso?: string;
}

export const esConflicto = (e: unknown): boolean => {
  const r = leerError(e);
  return r.status === 409 && r.codigo === 'VERSION_DESACTUALIZADA';
};
export const esNoEncontrado = (e: unknown): boolean => leerError(e).status === 404;
export const esAccesoDenegado = (e: unknown): boolean => leerError(e).status === 403;

export const TEXTO_CONFLICTO = 'Otra persona modificó esto mientras lo editabas. Recarga para ver los cambios; tu texto se conserva abajo.';
export const TEXTO_NO_ENCONTRADO = 'No encontramos este paciente. Puede que ya no esté disponible.';

export function mensajeErrorExpediente(e: unknown, ctx: ContextoExpediente = {}): string {
  const r = leerError(e);
  if (r.status === 403) return ctx.acceso ?? 'Tu rol no permite esta acción.';
  if (r.status === 404) return TEXTO_NO_ENCONTRADO;
  if (r.status === 413) return POR_CODIGO['ARCHIVO_MUY_GRANDE'];
  if (r.status === 503 && r.codigo === 'ARCHIVO_NO_DISPONIBLE') return POR_CODIGO['ARCHIVO_NO_DISPONIBLE'];
  if (r.status === 503) return 'El almacenamiento de fotos no está disponible.';
  if (r.status === 429) return 'Demasiados intentos. Espera un momento.';
  if (r.status === 409 && r.codigo === 'VERSION_DESACTUALIZADA') return TEXTO_CONFLICTO;
  if (r.status === 409 && r.codigo === 'DPI_DUPLICADO') return 'Ya existe un paciente con este DPI.';
  if (r.status === 409 && r.codigo === 'NOTA_NO_EDITABLE') {
    const motivo = (r.detalle as { motivo?: unknown } | undefined)?.motivo;
    return motivo === 'COMPARTIDA' ? 'Deja de compartir la nota para editarla.' : 'Ya pasaron 24 horas. Agrega una adenda.';
  }
  if (r.status === 422 && r.codigo && POR_CODIGO[r.codigo]) return POR_CODIGO[r.codigo];
  if (r.status === 422) return 'Revisa los campos marcados.';
  if (r.status >= 500 || r.red) return 'No se pudo cargar. Intenta de nuevo.';
  return mensajeError(e);
}

/** Paciente con el mismo DPI (`detalle.paciente`): solo id y nombre; `null` si el detalle no tiene esa forma. */
export function pacienteDuplicado(e: unknown): { id: string; nombre: string } | null {
  const r = leerError(e);
  if (r.status !== 409 || r.codigo !== 'DPI_DUPLICADO') return null;
  const p = (r.detalle as { paciente?: { id?: unknown; nombres?: unknown; apellidos?: unknown } } | undefined)?.paciente;
  if (!p || typeof p.id !== 'string') return null;
  return { id: p.id, nombre: `${typeof p.nombres === 'string' ? p.nombres : ''} ${typeof p.apellidos === 'string' ? p.apellidos : ''}`.trim() };
}

export function motivoNotaNoEditable(e: unknown): 'COMPARTIDA' | 'PLAZO' | null {
  const r = leerError(e);
  if (r.status !== 409 || r.codigo !== 'NOTA_NO_EDITABLE') return null;
  return (r.detalle as { motivo?: unknown } | undefined)?.motivo === 'COMPARTIDA' ? 'COMPARTIDA' : 'PLAZO';
}
