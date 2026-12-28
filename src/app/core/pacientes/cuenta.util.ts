import { isDevMode } from '@angular/core';
import { diasEntre, instanteLocal, partesLocales } from '../../shared/util/fechas';
import { centavosDeApi, parsearMonto, TEXTO_ERROR_MONTO } from '../../shared/util/moneda';
import { MAX_PAGO_CENTAVOS } from './plan.util';
import { MedioPago, Movimiento } from './plan.models';
import { PermisosPlan } from './plan.util';

export const MEDIOS_PAGO: { valor: MedioPago; texto: string }[] = [
  { valor: 'EFECTIVO', texto: 'Efectivo' },
  { valor: 'TRANSFERENCIA', texto: 'Transferencia' },
  { valor: 'DEPOSITO', texto: 'Depósito' },
  { valor: 'TARJETA', texto: 'Tarjeta' },
  { valor: 'OTRO', texto: 'Otro' },
];
export const MAX_REFERENCIA = 60;
/** El API acepta pagos de hasta 60 días atrás; aquí 59 para no rozar el límite por la hora. */
export const DIAS_ATRAS_PAGO = 59;
export const MAX_COMPROBANTE = 5 * 1024 * 1024;

const TIPO_CARGO: Record<string, string> = {
  TRATAMIENTO: 'Tratamiento',
  ANTICIPO: 'Anticipo',
  RESERVA: 'Reserva',
  CANCELACION: 'Cobro por cancelación',
};

const ESTADO: Record<string, string> = {
  PENDIENTE: 'Pendiente',
  PAGADO: 'Pagado',
  ANULADO: 'Anulado',
  EXONERADO: 'Exonerado',
  RETENIDO: 'Retenido',
  APLICADO_COMO_ABONO: 'Aplicado como abono',
  VIGENTE: 'Vigente',
};

/** Concepto de una fila: «Tratamiento», «Pago · Reserva», «Abono a cuenta»… Claves desconocidas se muestran tal cual. */
export function conceptoMovimiento(m: Pick<Movimiento, 'tipo' | 'cargoTipo'>): string {
  const cargo = m.cargoTipo ? (TIPO_CARGO[m.cargoTipo] ?? m.cargoTipo) : '';
  if (m.tipo === 'CARGO') return cargo ? `Cargo · ${cargo}` : 'Cargo';
  if (m.tipo === 'PAGO') return cargo ? `Pago · ${cargo}` : 'Pago';
  return cargo ? `Abono · ${cargo}` : 'Abono a cuenta';
}

export const textoEstadoMovimiento = (estado: string): string => ESTADO[estado] ?? estado;

/**
 * Texto de la columna «Estado». El API reparte el crédito libre a los cargos vigentes sin cambiar su estado (sigue PENDIENTE): si ese
 * crédito cubre todo el cargo, mostrar «Pendiente» junto a «Cubierto con abono» contradice. Solo es presentación; el API no cambia.
 * Con cobertura parcial el estado real sigue siendo «Pendiente».
 */
export function textoEstadoMostrado(m: Pick<Movimiento, 'tipo' | 'estado' | 'monto' | 'cubiertoPorAbono'>): string {
  if (m.tipo === 'CARGO' && m.estado === 'PENDIENTE' && m.cubiertoPorAbono) {
    const cubierto = centavosDeApi(m.cubiertoPorAbono);
    const monto = centavosDeApi(m.monto);
    if (cubierto !== null && monto !== null && monto > 0 && cubierto >= monto) return 'Cubierto';
  }
  return textoEstadoMovimiento(m.estado);
}

/** Los pagos y abonos restan: se muestran con signo menos (el API los envía positivos). */
export const restaAlSaldo = (m: Pick<Movimiento, 'tipo'>): boolean => m.tipo !== 'CARGO';

/** Un movimiento anulado se tacha y además lleva el texto «Anulado». */
export const movimientoAnulado = (m: Pick<Movimiento, 'estado'>): boolean => m.estado === 'ANULADO';

export interface BorradorAbono {
  monto: string;
  /** «YYYY-MM-DD» */
  fecha: string;
  medio: MedioPago;
  referencia: string;
}
export type ErroresAbono = Partial<Record<'monto' | 'fecha' | 'referencia', string>>;

export function validarAbono(b: BorradorAbono, hoy: string): ErroresAbono {
  const e: ErroresAbono = {};
  const m = parsearMonto(b.monto);
  if (!m.ok) e.monto = m.error === 'VACIO' ? 'Ingresa un monto mayor que cero.' : TEXTO_ERROR_MONTO[m.error];
  else if (m.centavos === 0) e.monto = 'Ingresa un monto mayor que cero.';
  else if (m.centavos > MAX_PAGO_CENTAVOS) e.monto = 'El monto máximo por pago es Q 20,000.00.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.fecha)) e.fecha = 'Elige la fecha del pago.';
  else if (b.fecha > hoy) e.fecha = 'La fecha del pago no puede ser futura.';
  else if (diasEntre(b.fecha, hoy) > DIAS_ATRAS_PAGO) e.fecha = 'La fecha del pago no puede ser de hace más de 60 días.';
  const ref = b.referencia.trim();
  if (b.medio !== 'EFECTIVO' && ref === '') e.referencia = 'Escribe la referencia o número de boleta.';
  else if (ref.length > MAX_REFERENCIA) e.referencia = `La referencia admite hasta ${MAX_REFERENCIA} caracteres.`;
  return e;
}

/** Instante del pago: hoy = ahora; otro día = mediodía de Guatemala (queda dentro de la ventana de 60 días del API). */
export function instantePago(fecha: string, hoy: string, ahora = new Date()): string {
  return fecha === hoy ? ahora.toISOString() : instanteLocal(fecha, 12 * 60);
}

export const hoyGuatemala = (ahora = new Date()): string => partesLocales(ahora).fecha;

/** Archivo de comprobante: JPG o PNG hasta 5 MB. Devuelve el texto del error o `''`. */
export function validarComprobante(archivo: Pick<File, 'type' | 'size'>): string {
  if (archivo.type !== 'image/jpeg' && archivo.type !== 'image/png') return 'Usa una imagen JPG o PNG.';
  if (archivo.size > MAX_COMPROBANTE) return 'La imagen supera 5 MB.';
  if (archivo.size === 0) return 'El archivo está vacío.';
  return '';
}

/** Acciones disponibles en la fila de un pago o abono (comodidad de interfaz; el API revalida el rol y el estado). */
export interface AccionesPago {
  /** Id del pago; `null` si la fila no es un pago o el API no lo entregó (no hay nada que hacer). */
  pagoId: string | null;
  ver: boolean;
  adjuntar: boolean;
  reemplazar: boolean;
  anular: boolean;
}

export const SIN_ACCIONES_PAGO: AccionesPago = { pagoId: null, ver: false, adjuntar: false, reemplazar: false, anular: false };

/**
 * - «Ver comprobante»: solo si tiene (también en pagos anulados: es evidencia).
 * - «Adjuntar»: pago vigente sin comprobante (todo el personal). «Reemplazar»: vigente con comprobante, solo DOCTOR y ENCARGADA.
 * - «Anular»: pago vigente con `pagoVersion`, solo DOCTOR y ENCARGADA.
 * Las filas CARGO nunca traen `pagoId`.
 */
export function accionesPago(m: Pick<Movimiento, 'tipo' | 'estado' | 'pagoId' | 'pagoVersion' | 'tieneComprobante' | 'comprobanteArchivoId'>, permisos: PermisosPlan): AccionesPago {
  if (m.tipo === 'CARGO' || !m.pagoId) return SIN_ACCIONES_PAGO;
  const vigente = !movimientoAnulado(m);
  const tiene = !!m.tieneComprobante;
  return {
    pagoId: m.pagoId,
    ver: tiene && !!m.comprobanteArchivoId,
    adjuntar: vigente && !tiene,
    reemplazar: vigente && tiene && permisos.reemplazarComprobante,
    anular: vigente && m.pagoVersion !== undefined && permisos.anularPago,
  };
}

export const hayAccionesPago = (a: AccionesPago): boolean => a.ver || a.adjuntar || a.reemplazar || a.anular;

/**
 * Clave estable de una fila para `track`: el id del pago; los cargos no traen id, así que se usa su contenido
 * (fecha + tipo) más un contador para los idénticos. No depende del orden de llegada de otras filas distintas.
 */
export function clavesMovimientos(movimientos: Pick<Movimiento, 'fecha' | 'tipo' | 'cargoTipo' | 'pagoId'>[]): string[] {
  const vistos = new Map<string, number>();
  return movimientos.map((m) => {
    if (m.pagoId) return `pago:${m.pagoId}`;
    const base = `${m.tipo}:${m.cargoTipo ?? ''}:${m.fecha}`;
    const n = vistos.get(base) ?? 0;
    vistos.set(base, n + 1);
    return `${base}:${n}`;
  });
}

/**
 * Solo se abre un enlace de comprobante `https`; `http` únicamente en localhost y solo fuera de producción
 * (`permitirLocal`, por defecto `isDevMode()`: en el build de producción nunca).
 */
export function urlComprobanteSegura(texto: unknown, permitirLocal: boolean = isDevMode()): string | null {
  if (typeof texto !== 'string') return null;
  try {
    const u = new URL(texto);
    const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
    return u.protocol === 'https:' || (permitirLocal && u.protocol === 'http:' && local) ? u.href : null;
  } catch {
    return null;
  }
}

/** Texto del 403 de cada acción por fila (el API revalida el rol). */
export const ACCESO_CUENTA = {
  ver: 'Tu rol no permite ver este comprobante.',
  adjuntar: 'Tu rol no permite adjuntar comprobantes.',
  reemplazar: 'Solo el doctor o la encargada pueden reemplazar un comprobante.',
  anular: 'Solo el doctor o la encargada pueden anular pagos.',
} as const;
