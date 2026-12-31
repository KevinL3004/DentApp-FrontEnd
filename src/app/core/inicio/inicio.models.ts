import { Rol } from '../auth/auth.models';

/** Contrato de `GET /inicio/resumen` (`DentApp-BackEnd/docs/api/inicio.md`). Los montos llegan como texto ("230.00"). */
export type EstadoCitaInicio = 'SOLICITADA' | 'AGENDADA' | 'CONFIRMADA';

export interface ProximaCita {
  id: string;
  /** Instante ISO UTC. */
  inicio: string;
  /** HH:mm en la zona de la clínica. */
  hora: string;
  pacienteNombre: string;
  /** Texto no clínico de la cita. */
  motivo: string | null;
  estado: EstadoCitaInicio;
  sillon: string | null;
  doctorNombre: string;
}

export interface HoyInicio {
  /** YYYY-MM-DD en la zona de la clínica. */
  fecha: string;
  citasTotal: number;
  citasPendientes: number;
  citasAtendidas: number;
  citasNoAsistio: number;
  citasCanceladas: number;
  proximasCitas: ProximaCita[];
}

export interface PendientesInicio {
  comprobantesPorRevisar: number;
  solicitudesAccesoPortal: number;
  citasPorAceptar: number;
}

/** Solo la envía el API a DOCTOR y ASISTENTE_ENCARGADA; para ASISTENTE la clave no existe. */
export interface FinanzasInicio {
  cobradoHoy: string;
  cobradoMes: string;
  saldoPendienteTotal: string;
  moneda: string;
}

export interface PacientesInicio {
  nuevosMes: number;
  totalActivos: number;
}

export interface DiaSemana {
  /** YYYY-MM-DD. */
  fecha: string;
  citas: number;
}

export interface ResumenInicio {
  generadoEn: string;
  usuario: { nombre: string; rol: Rol };
  clinica: { nombre: string };
  hoy: HoyInicio;
  pendientes: PendientesInicio;
  finanzas?: FinanzasInicio;
  pacientes: PacientesInicio;
  semana: DiaSemana[];
}
