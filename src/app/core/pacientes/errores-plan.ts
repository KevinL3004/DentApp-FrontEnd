import { leerError } from '../http/api-error';
import { mensajeErrorExpediente } from './errores-expediente';

/**
 * Textos de la especificación (`docs/design/expediente.md` §7–§9) para los códigos del plan, el catálogo y la cuenta.
 * Siempre por código: nunca el `mensaje` crudo del servidor. Los topes llegan del backend como `MONTO_INVALIDO`
 * (el contrato nombra `CARGO_TRATAMIENTO_MAXIMO` y `PAGO_MONTO_MAXIMO`, pero el código real usa `MONTO_INVALIDO`):
 * se aceptan ambas formas.
 */
const POR_CODIGO: Record<string, string> = {
  VERSION_DESACTUALIZADA: 'Otra persona modificó esto mientras lo hacías. Actualizamos los datos; revísalos y vuelve a intentarlo.',
  PLAN_ACTIVO_EXISTE: 'Este paciente ya tiene un plan propuesto o aceptado con este doctor.',
  PLAN_NO_EDITABLE: 'El plan ya no se puede editar en su estado actual. Actualizamos la pantalla.',
  LINEA_NO_EDITABLE: 'La línea ya fue realizada; no se puede editar. Pide una corrección.',
  LINEA_NO_PENDIENTE: 'La línea ya no está pendiente. Actualizamos la pantalla.',
  LINEA_NO_REALIZADA: 'La línea todavía no se ha realizado, no hay nada que corregir.',
  CARGO_CON_PAGOS: 'El cargo ya tiene pagos. Anula el pago primero (doctor o encargada).',
  CARGO_NO_CORREGIBLE: 'El cargo de esta línea ya no se puede corregir.',
  TRANSICION_INVALIDA: 'El plan cambió de estado. Actualizamos la pantalla.',
  PLAN_NO_ACEPTADO: 'El plan debe estar aceptado para hacer esto. Actualizamos la pantalla.',
  OP_ID_EN_USO: 'No se pudo guardar. Inténtalo de nuevo.',
  ID_INVALIDO: 'No se pudo guardar. Inténtalo de nuevo.',
  NOMBRE_DUPLICADO: 'Ya existe un tratamiento con ese nombre.',
  REFERENCIA_DUPLICADA: 'Ya existe un pago con esa referencia.',
  MONTO_INVALIDO: 'El monto no es válido o supera el máximo permitido. Revísalo.',
  MONTO_INCOHERENTE: 'El monto a cobrar debe ser el precio menos el descuento.',
  CARGO_TRATAMIENTO_MAXIMO: 'El monto supera el máximo permitido (Q 150,000.00).',
  PAGO_MONTO_MAXIMO: 'El monto máximo por pago es Q 20,000.00.',
  MOTIVO_REQUERIDO: 'Escribe el motivo del precio o del descuento.',
  TEXTO_REQUERIDO: 'Escribe el motivo.',
  PIEZA_INVALIDA: 'Pieza no válida. Usa numeración FDI (11–48, 51–85).',
  FECHA_INVALIDA: 'La fecha no es válida: no puede ser futura ni anterior a la creación del plan.',
  PLAN_SIN_LINEAS: 'El plan necesita al menos un tratamiento.',
  CATALOGO_NO_VALIDO: 'Esa opción ya no está disponible. Elige otra.',
  TRATAMIENTO_INACTIVO: 'Ese tratamiento está desactivado. Elige otro.',
  LIMITE_LINEAS: 'El plan alcanzó el máximo de tratamientos.',
  SIN_CAMBIOS: 'No hay nada que cambiar.',
  REFERENCIA_REQUERIDA: 'Escribe la referencia o boleta del pago.',
  FECHA_PAGO_INVALIDA: 'La fecha del pago no es válida: no puede ser futura ni de hace más de 60 días.',
  PAGO_YA_ANULADO: 'Ese pago ya estaba anulado. Actualizamos la pantalla.',
  ARCHIVO_TIPO_NO_PERMITIDO: 'Usa una imagen JPG o PNG.',
  ARCHIVO_MUY_GRANDE: 'La imagen supera 5 MB.',
};

export interface ContextoPlan {
  /** Texto del 404 según el recurso (por defecto: el plan). */
  noEncontrado?: string;
  /** Texto del 403 según la acción. */
  acceso?: string;
}

export const esErrorCodigo = (e: unknown, status: number, codigo: string): boolean => {
  const r = leerError(e);
  return r.status === status && r.codigo === codigo;
};

/** Errores que obligan a recargar el plan (otra persona lo cambió o cambió de estado). */
export function planDesactualizado(e: unknown): boolean {
  const r = leerError(e);
  if (r.status !== 409 && r.status !== 422) return false;
  return ['VERSION_DESACTUALIZADA', 'TRANSICION_INVALIDA', 'PLAN_NO_ACEPTADO', 'PLAN_NO_EDITABLE', 'LINEA_NO_EDITABLE', 'LINEA_NO_PENDIENTE'].includes(r.codigo ?? '');
}

/** Errores que obligan a recargar la cuenta (el pago cambió o ya estaba anulado). */
export function pagoDesactualizado(e: unknown): boolean {
  const r = leerError(e);
  return r.status === 409 && (r.codigo === 'VERSION_DESACTUALIZADA' || r.codigo === 'PAGO_YA_ANULADO');
}

/** `planId` del 409 `PLAN_ACTIVO_EXISTE` (para «Abrir ese plan»); solo si es un UUID. */
export function planActivoExistente(e: unknown): string | null {
  const r = leerError(e);
  if (r.status !== 409 || r.codigo !== 'PLAN_ACTIVO_EXISTE') return null;
  const id = (r.detalle as { planId?: unknown } | undefined)?.planId;
  return typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id) ? id : null;
}

export function mensajeErrorPlan(e: unknown, ctx: ContextoPlan = {}): string {
  const r = leerError(e);
  if (r.status === 403) {
    if (r.codigo === 'ACCION_NO_PERMITIDA') return ctx.acceso ?? 'Tu rol no permite cambiar precios ni aplicar descuentos.';
    return ctx.acceso ?? 'Tu rol no permite esta acción.';
  }
  if (r.status === 404) return ctx.noEncontrado ?? 'No encontramos el plan. Puede que ya no esté disponible.';
  if ((r.status === 409 || r.status === 422) && r.codigo && POR_CODIGO[r.codigo]) return POR_CODIGO[r.codigo];
  if (r.status === 422) return 'Revisa los campos marcados.';
  if (r.status === 503 && r.codigo !== 'ARCHIVO_NO_DISPONIBLE') return 'No se pudo cargar. Intenta de nuevo.';
  return mensajeErrorExpediente(e, { acceso: ctx.acceso });
}

/** Cuenta y comprobantes: el 403 depende de la acción (`ctx.acceso`); por defecto, el del reemplazo de comprobante. */
export function mensajeErrorCuenta(e: unknown, ctx: ContextoPlan = {}): string {
  const r = leerError(e);
  // Sin contexto, el 403 de la cuenta es el del reemplazo de comprobante; cada acción pasa su propio texto en `acceso`.
  if (r.status === 403 && r.codigo === 'ACCION_NO_PERMITIDA') return ctx.acceso ?? 'Solo el doctor o la encargada pueden reemplazar un comprobante.';
  if (r.status === 404) return ctx.noEncontrado ?? 'No encontramos el pago o el paciente. Puede que ya no esté disponible.';
  if (r.status === 409 && r.codigo === 'TRANSICION_INVALIDA') return 'El pago está anulado y no admite comprobante.';
  if (r.status === 422 && r.codigo === 'MONTO_INVALIDO') return 'Ingresa un monto mayor que cero y hasta Q 20,000.00.';
  return mensajeErrorPlan(e, ctx);
}
