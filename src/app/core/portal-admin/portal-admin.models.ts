import { MedioPago } from '../pacientes/plan.models';

/** Verificación de identidad que hace el personal antes de aprobar, reactivar o dar una contraseña temporal (enum cerrado, sin «otro»). */
export type MetodoVerificacion = 'LLAMADA_NUMERO_FICHA' | 'PRESENCIAL_DPI';

export type EstadoSolicitud = 'PENDIENTE' | 'APROBADA' | 'DENEGADA' | 'VENCIDA';
export type TipoSolicitud = 'TITULAR' | 'TUTOR';
export type Parentesco = 'MADRE' | 'PADRE' | 'TUTOR_LEGAL' | 'OTRO';

/** `GET /admin-portal/solicitudes` (el código manda: añade `version`, `estado` y `solicitante` al contrato). */
export interface SugerenciaFicha {
  pacienteId: string;
  ficha: { nombres: string; apellidos: string; fechaNacimiento: string | null; dpiFinal: string | null; telefonoParcial: string | null };
  coincidePor: 'DPI' | 'CELULAR' | 'AMBOS';
  coincideFechaNacimiento: boolean;
}

export interface SolicitudCuenta {
  id: string;
  version: number;
  tipo: TipoSolicitud;
  estado: EstadoSolicitud;
  declarado: { nombres: string; apellidos: string; fechaNacimiento: string | null; dpiFinal: string | null; celularParcial: string | null };
  /** Solo en solicitudes de tutor: quien pide el acceso. */
  solicitante?: { nombres: string; apellidos: string; celularParcial: string | null };
  identificadorEnUso: boolean;
  creadoEn: string;
  sugerencias: SugerenciaFicha[];
}

export interface CrearPacienteDesdeSolicitud {
  /** Id del cliente: se reutiliza al reintentar para que un corte de red no cree la ficha dos veces. */
  id: string;
  origenId: string;
  /** `+502XXXXXXXX`; solo si la solicitud no trae celular. */
  telefono?: string;
  parentesco?: Parentesco;
}

export interface AprobarSolicitud {
  versionEsperada: number;
  pacienteId?: string;
  crearPaciente?: CrearPacienteDesdeSolicitud;
  metodoVerificacion: MetodoVerificacion;
  dpiFicha?: string;
}

export interface ResultadoAprobar {
  enlaceId: string;
  pacienteId: string;
}

export type RelacionEnlace = 'TITULAR' | 'TUTOR';

/** `GET /admin-portal/pacientes/:id/accesos`. */
export interface AccesoPortal {
  enlaceId: string;
  relacion: RelacionEnlace;
  /** `id` (cuenta) hace falta para la contraseña temporal; el contrato actual no lo devuelve (ver CLAUDE.md). */
  cuenta: { id?: string; nombres: string; celularParcial: string | null };
  aprobadoEn: string;
  suspendido: boolean;
}

export type MotivoRevocar = 'PERSONAL' | 'TUTOR_REVOCADO';

export interface PasswordTemporal {
  passwordTemporal: string;
  expiraEn: string;
}

export interface SolicitudBorrado {
  id: string;
  creadoEn: string;
  cuentasCoincidentes: { cuentaId: string; nombres: string; apellidos: string; celularParcial: string | null }[];
}

export type EstadoComprobante = 'PENDIENTE' | 'VALIDADO' | 'RECHAZADO';
export type MotivoRechazoComprobante = 'ILEGIBLE' | 'MONTO_INCORRECTO' | 'DEPOSITO_NO_ENCONTRADO' | 'OTRO';

export interface ComprobantePendiente {
  id: string;
  version: number;
  estado: EstadoComprobante;
  cita: { id: string; inicio: string; doctorId: string };
  paciente: { id: string; nombres: string; apellidos: string };
  /** «200.00». */
  monto: string;
  pagadoEn: string;
  medio: MedioPago;
  referencia: string;
  archivoId: string;
  rechazoMotivo?: MotivoRechazoComprobante | null;
  creadoEn: string;
}

export interface ValidarComprobante {
  opId: string;
  versionEsperada: number;
  monto: string;
  pagadoEn: string;
  medio: MedioPago;
  referencia: string;
}

export interface ConfiguracionPortal {
  portalActivo: boolean;
  portalSlug: string | null;
  portalMediosPago: string | null;
  portalTelefono: string | null;
  /** «200.00». */
  montoReserva: string;
  portalAnticipacionMinHoras: number;
  version: number;
}

export type GuardarConfiguracionPortal = Omit<ConfiguracionPortal, 'version'> & { versionEsperada: number };

// ---------- Campana: `GET /avisos` ----------

export interface PacienteAviso {
  id: string;
  nombres: string;
  apellidos: string;
}

export interface Avisos {
  generadoEn: string;
  solicitudesPortal: { id: string; tipo: TipoSolicitud; nombres: string; apellidos: string; creadoEn: string; vencida72h: boolean }[];
  comprobantesPorValidar: { id: string; citaId: string; inicio: string; paciente: PacienteAviso; creadoEn: string }[];
  citasSinPago: { citaId: string; inicio: string; doctorId: string; paciente: PacienteAviso; comprobantePendiente: boolean }[];
  planesVencidos: { planId: string; vencidoEn: string; doctorTratanteId: string; paciente: PacienteAviso }[];
  solicitudesBorrado: { id: string; creadoEn: string }[];
  reactivacionesPendientes: { enlaceId: string; relacion: RelacionEnlace; suspendidoEn: string; paciente: PacienteAviso }[];
  cambiosDeCredenciales: { tipo: 'PASSWORD' | 'IDENTIFICADOR' | 'CUENTA_ELIMINADA'; creadoEn: string; pacientes: PacienteAviso[] }[];
  accesosFallidosRepetidos: { bloqueos: number; ultimoEn: string; pacientes: PacienteAviso[] }[];
  /** Solo DOCTOR (para los demás llega `[]`). */
  actividadInusual: { usuarioId: string; nombre: string; eventos: number; ultimoEn: string }[];
}
