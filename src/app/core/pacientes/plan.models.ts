/** Modelos del plan de tratamiento, el catálogo y el estado de cuenta (contrato `docs/api/lanzamiento.md` §5; DTO reales de B2). */

export type EstadoPlan = 'PROPUESTO' | 'ACEPTADO' | 'RECHAZADO' | 'VENCIDO' | 'COMPLETADO';
export type EstadoLinea = 'PENDIENTE' | 'REALIZADA' | 'QUITADA';
export type MedioAceptacion = 'EN_PERSONA' | 'LLAMADA';
/** Enum `MedioPago` del backend (mismo para pagos y abonos). */
export type MedioPago = 'EFECTIVO' | 'TRANSFERENCIA' | 'DEPOSITO' | 'TARJETA' | 'OTRO';

export interface Tratamiento {
  id: string;
  nombre: string;
  /** «350.00» */
  precioSugerido: string;
  activo: boolean;
  version: number;
  creadoEn: string;
  actualizadoEn: string;
}

export interface LineaPlan {
  id: string;
  catalogoId: string;
  nombre: string;
  piezas: number[];
  /** «YYYY-MM-DD» */
  fechaProgramada: string | null;
  precio: string;
  descuento: string;
  montoCobrar: string;
  precioMotivo: string | null;
  estado: EstadoLinea;
  realizadaEn: string | null;
  realizadaPorId: string | null;
  quitadaMotivo: string | null;
  orden: number;
  cargoId: string | null;
  version: number;
}

export interface TotalesPlan {
  total: string;
  descuento: string;
  realizado: string;
  pendientePorRealizar: string;
  pagado: string;
  /** Negativo = a favor. */
  saldo: string;
}

export interface Plan {
  id: string;
  pacienteId: string;
  estado: EstadoPlan;
  version: number;
  doctorTratante: { id: string; nombre: string; colegiado: string | null };
  creadoEn: string | null;
  aceptadoEn: string | null;
  aceptadoMedio: MedioAceptacion | null;
  vencidoEn: string | null;
  reactivadoEn: string | null;
  /** Instante ISO; `null` si ya no vence (rechazado/completado). */
  venceEn: string | null;
  lineas: LineaPlan[];
  totales: TotalesPlan;
}

/** `LineaIn` del API: los montos son texto con 2 decimales. */
export interface LineaEntrada {
  catalogoId: string;
  piezas?: number[];
  fechaProgramada?: string;
  precio?: string;
  descuento?: string;
  montoCobrar?: string;
  precioMotivo?: string;
}

export interface CambiosLinea {
  piezas?: number[];
  fechaProgramada?: string;
  precio?: string;
  descuento?: string;
  montoCobrar?: string;
  precioMotivo?: string;
}

export interface DoctorOpcion {
  id: string;
  nombre: string;
}

/** Motivo de rechazo activo; `pideTexto` (solo «Otro») exige el detalle. */
export interface MotivoRechazoOpcion {
  id: string;
  nombre: string;
  pideTexto: boolean;
}

/** `GET /planes/opciones` (todo el personal): lo mínimo para crear, realizar y rechazar planes. */
export interface OpcionesPlan {
  doctores: DoctorOpcion[];
  motivosRechazo: MotivoRechazoOpcion[];
}

// ---------- Estado de cuenta ----------

export type TipoMovimiento = 'CARGO' | 'PAGO' | 'ABONO';
export type CargoTipo = 'TRATAMIENTO' | 'ANTICIPO' | 'RESERVA' | 'CANCELACION' | string;

export interface Movimiento {
  /** Instante ISO. */
  fecha: string;
  tipo: TipoMovimiento;
  cargoTipo?: CargoTipo;
  /** Cargo: PENDIENTE|PAGADO|ANULADO|EXONERADO|RETENIDO|APLICADO_COMO_ABONO; pago/abono: VIGENTE|ANULADO (o el del cargo). */
  estado: string;
  monto: string;
  cubiertoPorAbono?: string;
  saldoAcumulado: string;
  /** Solo DOCTOR y ENCARGADA. */
  motivos?: { ajuste?: string; exoneracion?: string; anulacion?: string };
  /** Solo en filas PAGO/ABONO (nunca en CARGO): identifican el pago para adjuntar, ver comprobante y anular. */
  pagoId?: string;
  pagoVersion?: number;
  tieneComprobante?: boolean;
  /** Id del comprobante vigente (`GET /archivos/:id/url`); solo si `tieneComprobante`. */
  comprobanteArchivoId?: string;
}

export interface EstadoCuenta {
  movimientos: Movimiento[];
  saldo: string;
  /** Solo DOCTOR y ENCARGADA. */
  retenido?: string;
}

export interface DatosAbono {
  monto: string;
  /** Instante ISO. */
  pagadoEn: string;
  medio: MedioPago;
  referencia?: string;
}

/** Respuesta del comando de abono: solo se usa el id del pago creado (para adjuntar el comprobante). */
export interface ResultadoAbono {
  resultado: string;
  repetida: boolean;
  entidades: { pagos: { id: string; comprobanteArchivoId: string | null }[] };
}
