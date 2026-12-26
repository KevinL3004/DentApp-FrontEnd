import { Rol } from '../auth/auth.models';
import { fechaDeIsoLocal } from '../../shared/util/fechas';
import { centavosATexto, formatoQuetzales, parsearMonto, TEXTO_ERROR_MONTO } from '../../shared/util/moneda';
import { parsearPiezas } from './expediente.util';
import { EstadoLinea, EstadoPlan, LineaPlan, Plan, Tratamiento } from './plan.models';

/** Tope de un cargo de tratamiento (Q 150,000) y de un pago (Q 20,000): solo ayudan en pantalla; el API decide. */
export const MAX_CARGO_CENTAVOS = 15_000_000;
export const MAX_PAGO_CENTAVOS = 2_000_000;
export const MIN_MOTIVO = 3;
export const MAX_MOTIVO = 200;
export const MAX_NOMBRE_TRATAMIENTO = 80;

const esGestor = (rol: Rol | undefined): boolean => rol === 'DOCTOR' || rol === 'ASISTENTE_ENCARGADA';

/**
 * Qué puede usar cada rol en Plan, Cuenta y Catálogo (comodidad de interfaz: el API siempre revalida).
 * Todo el personal crea y rechaza planes (`GET /planes/opciones` da doctores y motivos a los tres roles);
 * el resto de acciones sensibles son de los gestores (DOCTOR y ENCARGADA).
 */
export interface PermisosPlan {
  personal: boolean;
  crearPlan: boolean;
  rechazar: boolean;
  cambiarPrecios: boolean;
  corregir: boolean;
  reactivar: boolean;
  administrarCatalogo: boolean;
  verMotivos: boolean;
  verRetenido: boolean;
  reemplazarComprobante: boolean;
  anularPago: boolean;
}

export function permisosPlan(rol: Rol | undefined): PermisosPlan {
  const g = esGestor(rol);
  return {
    personal: g || rol === 'ASISTENTE',
    crearPlan: g || rol === 'ASISTENTE',
    rechazar: g || rol === 'ASISTENTE',
    cambiarPrecios: g,
    corregir: g,
    reactivar: g,
    administrarCatalogo: g,
    verMotivos: g,
    verRetenido: g,
    reemplazarComprobante: g,
    anularPago: g,
  };
}

// ---------- Dinero con signo (el API entrega «-20.00» en saldos) ----------

/** «350.00» / «-20.00» → centavos con signo; `null` si no tiene el formato. Sin flotantes. */
export function centavosConSigno(valor: string): number | null {
  const t = valor.trim();
  const neg = t.startsWith('-');
  const r = parsearMonto(neg ? t.slice(1) : t);
  return r.ok ? (neg ? -r.centavos : r.centavos) : null;
}

/** «Q 350.00»; los negativos como «−Q 20.00». Valor desconocido: «—». */
export function dineroApi(valor: string | null | undefined): string {
  const c = valor == null ? null : centavosConSigno(valor);
  if (c === null) return '—';
  return c < 0 ? `−${formatoQuetzales(-c)}` : formatoQuetzales(c);
}

/** Texto para lectores de pantalla: «menos 150 quetzales con 50 centavos». */
export function dineroHablado(valor: string | null | undefined): string {
  const c = valor == null ? null : centavosConSigno(valor);
  if (c === null) return 'monto no disponible';
  const abs = Math.abs(c);
  const q = Math.floor(abs / 100);
  const cent = abs % 100;
  const base = `${q} ${q === 1 ? 'quetzal' : 'quetzales'}${cent ? ` con ${cent} ${cent === 1 ? 'centavo' : 'centavos'}` : ''}`;
  return c < 0 ? `menos ${base}` : base;
}

// ---------- Estados ----------

export const ETIQUETA_ESTADO_PLAN: Record<EstadoPlan, string> = {
  PROPUESTO: 'Propuesto',
  ACEPTADO: 'Aceptado',
  RECHAZADO: 'Rechazado',
  VENCIDO: 'Vencido',
  COMPLETADO: 'Completado',
};

export const planEditable = (estado: EstadoPlan): boolean => estado === 'PROPUESTO' || estado === 'ACEPTADO';

/** Estado de una línea siempre con texto («Pendiente», «Realizada el 05/01/2027»). */
export function textoLinea(l: Pick<LineaPlan, 'estado' | 'realizadaEn'>): string {
  const mapa: Record<EstadoLinea, string> = { PENDIENTE: 'Pendiente', REALIZADA: 'Realizada', QUITADA: 'Quitada' };
  return l.estado === 'REALIZADA' && l.realizadaEn ? `Realizada el ${fechaDeIsoLocal(l.realizadaEn)}` : mapa[l.estado];
}

/** Líneas que se muestran (las quitadas son borrado lógico: no aparecen). */
export const lineasVisibles = (p: Plan): LineaPlan[] => p.lineas.filter((l) => l.estado !== 'QUITADA').sort((a, b) => a.orden - b.orden);

/** Una línea se edita o quita solo mientras el plan es PROPUESTO/ACEPTADO y ella está PENDIENTE. */
export const lineaEditable = (p: Plan, l: LineaPlan): boolean => planEditable(p.estado) && l.estado === 'PENDIENTE';

/** Corregir un cargo: línea realizada, plan ACEPTADO o COMPLETADO, solo DOCTOR/ENCARGADA. */
export const lineaCorregible = (p: Plan, l: LineaPlan, permisos: PermisosPlan): boolean =>
  permisos.corregir && l.estado === 'REALIZADA' && (p.estado === 'ACEPTADO' || p.estado === 'COMPLETADO');

/** Plan con venta pendiente de atención (chip solo en PROPUESTO/ACEPTADO/VENCIDO). */
export const planRequiereAtencion = (estado: EstadoPlan): boolean => estado === 'PROPUESTO' || estado === 'ACEPTADO' || estado === 'VENCIDO';

// ---------- Montos de una línea (todo en centavos enteros) ----------

export interface MontosLinea {
  precio: number;
  descuento: number;
  montoCobrar: number;
}

/** Al editar el descuento: `montoCobrar = precio − descuento`. `null` si el descuento no es un monto o supera el precio. */
export function desdeDescuento(precio: number, descuentoTexto: string): MontosLinea | null {
  const d = parsearMonto(descuentoTexto);
  if (!d.ok || d.centavos > precio) return null;
  return { precio, descuento: d.centavos, montoCobrar: precio - d.centavos };
}

/** Al editar «a cobrar»: `descuento = precio − montoCobrar`. `null` si no es un monto o supera el precio. */
export function desdeCobrar(precio: number, cobrarTexto: string): MontosLinea | null {
  const c = parsearMonto(cobrarTexto);
  if (!c.ok || c.centavos > precio) return null;
  return { precio, descuento: precio - c.centavos, montoCobrar: c.centavos };
}

export interface BorradorLinea {
  tratamiento: Tratamiento | null;
  piezas: string;
  fechaProgramada: string;
  precio: string;
  descuento: string;
  /** «A cobrar»: se recalcula solo; se valida por coherencia. */
  montoCobrar: string;
  motivo: string;
}

export type ErroresLinea = Partial<Record<'tratamiento' | 'piezas' | 'fechaProgramada' | 'precio' | 'descuento' | 'montoCobrar' | 'motivo', string>>;

export const hayErroresLinea = (e: ErroresLinea): boolean => Object.keys(e).length > 0;

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** El motivo se exige si el precio no es el del catálogo o hay descuento (solo cuando se pueden cambiar precios). */
export function exigeMotivo(precio: number, descuento: number, precioCatalogo: number | null): boolean {
  return descuento > 0 || (precioCatalogo !== null && precio !== precioCatalogo);
}

/**
 * Valida una línea. `cambiaPrecios`: la persona puede editar precio/descuento (DOCTOR/ENCARGADA); si no, solo se
 * validan tratamiento, piezas y fecha. `motivoRequerido`: ya calculado por quien llama (en edición solo si algo cambió).
 */
export function validarLinea(b: BorradorLinea, opciones: { cambiaPrecios: boolean; motivoRequerido: boolean; edicion?: boolean }): ErroresLinea {
  const e: ErroresLinea = {};
  if (!opciones.edicion && !b.tratamiento) e.tratamiento = 'Elige un tratamiento de la lista.';
  if (b.piezas.trim() !== '' && parsearPiezas(b.piezas) === null) e.piezas = 'Pieza no válida. Usa numeración FDI (11–48, 51–85), separadas por coma.';
  if (b.fechaProgramada !== '' && !FECHA.test(b.fechaProgramada)) e.fechaProgramada = 'La fecha no es válida.';
  if (!opciones.cambiaPrecios) return e;
  const p = parsearMonto(b.precio);
  if (!p.ok) e.precio = TEXTO_ERROR_MONTO[p.error];
  else if (p.centavos > MAX_CARGO_CENTAVOS) e.precio = 'El monto supera el máximo permitido (Q 150,000.00).';
  if (p.ok && !e.precio) {
    const d = parsearMonto(b.descuento === '' ? '0' : b.descuento);
    if (!d.ok) e.descuento = TEXTO_ERROR_MONTO[d.error];
    else if (d.centavos > p.centavos) e.descuento = 'El descuento no puede ser mayor que el precio.';
  }
  if (opciones.motivoRequerido) {
    const m = b.motivo.trim();
    if (m.length < MIN_MOTIVO) e.motivo = `Escribe el motivo del precio o descuento (mínimo ${MIN_MOTIVO} caracteres).`;
    else if (m.length > MAX_MOTIVO) e.motivo = `El motivo admite hasta ${MAX_MOTIVO} caracteres.`;
  }
  return e;
}

/** Texto del campo de dinero «350.00»; vacío si no es válido. */
export function textoMonto(centavos: number | null): string {
  return centavos === null ? '' : centavosATexto(centavos);
}

// ---------- Motivos obligatorios de las acciones (rechazar, quitar, corregir) ----------

export function validarMotivo(texto: string, etiqueta = 'el motivo'): string {
  const t = texto.trim();
  if (t.length < MIN_MOTIVO) return `Escribe ${etiqueta} (mínimo ${MIN_MOTIVO} caracteres).`;
  if (t.length > MAX_MOTIVO) return `Máximo ${MAX_MOTIVO} caracteres.`;
  return '';
}
