/** Modelos del portal del paciente (contrato `docs/api/lanzamiento.md` §8; si difiere, manda el código del backend). */

export type Relacion = 'TITULAR' | 'TUTOR';

export interface EnlacePortal {
  enlaceId: string;
  clinica: { nombre: string; telefono: string | null };
  relacion: Relacion;
  paciente: { nombres: string };
  suspendido: boolean;
}

export type EstadoSolicitud = 'PENDIENTE' | 'DENEGADA' | 'VENCIDA';

export interface CuentaPortal {
  nombres: string;
  apellidos: string;
  celular: string | null;
  correo: string | null;
  enlaces: EnlacePortal[];
  solicitudes: { clinicaNombre: string; estado: EstadoSolicitud | string }[];
}

/** Respuesta de login y refresh (el refresh token web va en la cookie `dentapp_prt`, nunca en el cuerpo). */
export interface RespuestaSesionPortal {
  accessToken: string;
  accessExpiraEn?: string;
  debeCambiarPassword: boolean;
}

export interface SesionPortalDispositivo {
  id: string;
  cliente: 'WEB' | 'MOVIL';
  dispositivoNombre: string | null;
  creadoEn: string;
  ultimaActividadEn: string;
  actual: boolean;
}

export interface ClinicaPublica {
  nombre: string;
  logoUrl?: string | null;
}

export interface DatosRegistro {
  clinicaSlug: string;
  nombres: string;
  apellidos: string;
  /** «YYYY-MM-DD» */
  fechaNacimiento: string;
  celular?: string;
  correo?: string;
  dpi?: string;
  password: string;
  terminosVersion: string;
  privacidadVersion: string;
}

export interface SolicitudAcceso {
  clinicaSlug: string;
  tipo: Relacion;
  menor?: { nombres: string; apellidos: string; fechaNacimiento: string; dpi?: string };
  dpi?: string;
}

export interface ConfiguracionPortal {
  /** «200.00» */
  montoReserva: string;
  esNuevo: boolean;
  montoAnticipo: string;
  /** Texto libre del personal (≤ 500); se muestra como texto plano. */
  mediosPago: string | null;
  telefono: string | null;
  anticipacionMinHoras: number;
}

export interface DoctorOpcionPortal {
  id: string;
  nombre: string;
}

export interface TramoPortal {
  /** Instante ISO. */
  inicio: string;
  doctorIds: string[];
}
export interface DiaEspacios {
  /** «YYYY-MM-DD» */
  fecha: string;
  tramos: TramoPortal[];
}

export type EstadoPortalCita =
  | 'APARTADA_PAGO_PENDIENTE'
  | 'APARTADA_EN_REVISION'
  | 'AGENDADA'
  | 'CONFIRMADA'
  | 'ATENDIDA'
  | 'NO_ASISTIO'
  | 'CANCELADA';

export type MotivoRechazoComprobante = 'ILEGIBLE' | 'MONTO_INCORRECTO' | 'DEPOSITO_NO_ENCONTRADO' | 'OTRO';

export interface CobroPendiente {
  id: string;
  tipo: 'ANTICIPO' | 'RESERVA' | string;
  monto: string;
  estado: string;
}

export interface CitaPortal {
  id: string;
  inicio: string;
  fin: string;
  doctor: { id: string; nombre: string | null };
  estado: string;
  estadoPortal: EstadoPortalCita;
  cobroPendiente?: CobroPendiente;
  comprobante?: { estado: 'PENDIENTE' | 'RECHAZADO' | string; motivoRechazo?: MotivoRechazoComprobante | string };
}

export interface ResultadoApartar {
  cita: CitaPortal;
  cargo?: CobroPendiente;
}

export interface DatosApartar {
  opId: string;
  id: string;
  inicio: string;
  doctorId?: string;
  motivo?: string;
}

export type MedioComprobante = 'TRANSFERENCIA' | 'DEPOSITO' | 'TARJETA' | 'OTRO';

export interface DatosComprobante {
  monto: string;
  /** Instante ISO. */
  pagadoEn: string;
  medio: MedioComprobante;
  referencia: string;
}

export interface PerfilPortal {
  id: string;
  nombres: string;
  apellidos: string;
  telefono: string | null;
  correo: string | null;
  fechaNacimiento: string | null;
  ocupacion: string | null;
  estadoCivil: string | null;
  municipioCodigo: string | null;
  /** Ya enmascarado por el servidor («****1234»). */
  dpiParcial: string | null;
  relacion: Relacion;
}

export interface HistoriaPortal {
  existe: boolean;
  antecedentesMedicos?: Record<string, unknown>;
  alergias?: Record<string, unknown>;
  medicamentos?: Record<string, unknown>;
  /** Claves de alerta visibles para el paciente. */
  alertas: string[];
  actualizadoEn: string | null;
}

export interface NotaPortal {
  id: string;
  /** «YYYY-MM-DD» */
  fechaAtencion: string;
  doctor: string | null;
  piezas: number[];
  comentario: string;
  adendas: { id: string; texto: string; creadoEn: string }[];
}

export interface PaginaNotasPortal {
  items: NotaPortal[];
  siguienteCursor: string | null;
}

/** Línea y plan tal como los entrega el portal (lista blanca: sin motivos ni ids internos). */
export interface LineaPlanPortal {
  id: string;
  nombre: string;
  piezas: number[];
  fechaProgramada: string | null;
  precio: string;
  descuento: string;
  montoCobrar: string;
  estado: 'PENDIENTE' | 'REALIZADA' | 'QUITADA';
  realizadaEn: string | null;
  orden: number;
}
export interface PlanPortal {
  id: string;
  estado: 'PROPUESTO' | 'ACEPTADO' | 'RECHAZADO' | 'VENCIDO' | 'COMPLETADO';
  doctorTratante: { nombre: string };
  creadoEn: string | null;
  aceptadoEn: string | null;
  venceEn: string | null;
  lineas: LineaPlanPortal[];
  totales: { total: string; descuento: string; realizado: string; pendientePorRealizar: string; pagado: string; saldo: string };
}

/** Tipos cerrados del contrato §8; el texto lo compone el cliente (la notificación no lleva texto). */
export type TipoNotificacion =
  | 'SOLICITUD_APROBADA'
  | 'SOLICITUD_DENEGADA'
  | 'CITA_APARTADA'
  | 'COMPROBANTE_RECIBIDO'
  | 'COMPROBANTE_RECHAZADO'
  | 'CITA_CONFIRMADA'
  | 'CITA_CANCELADA'
  | 'TUTOR_ACCESO_POR_TERMINAR'
  | 'NUEVO_INICIO_SESION'
  | 'PASSWORD_CAMBIADA'
  | 'PASSWORD_TEMPORAL_ASIGNADA';

export interface NotificacionPortal {
  id: string;
  tipo: TipoNotificacion | string;
  clinicaId?: string | null;
  enlaceId?: string | null;
  citaId?: string | null;
  sesionPortalId?: string | null;
  creadoEn: string;
  leidaEn?: string | null;
}
