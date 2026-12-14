/** Contrato del API de configuración de la agenda (diseño técnico §2.1). Montos como string "200.00". */

export interface DiaHorario {
  /** ISO: 1 = lunes … 7 = domingo. */
  dia: number;
  abierto: boolean;
  /** Minutos desde medianoche (múltiplos de 15). */
  apertura?: number | null;
  cierre?: number | null;
  pausaInicio?: number | null;
  pausaFin?: number | null;
}

export interface ClinicaAgenda {
  zonaHoraria: string;
  montoAnticipo: string;
  montoCancelacion: string;
  horarioProvisional: boolean;
  version: number;
}

export interface HorarioClinica {
  dias: DiaHorario[];
  version: number;
}

export interface HorarioDoctor {
  doctorId: string;
  dias: DiaHorario[];
  version: number;
}

export interface Sillon {
  id: string;
  nombre: string;
  activo: boolean;
  version: number;
}

export type TipoCatalogo = 'ORIGEN_PACIENTE' | 'MOTIVO_CANCELACION';

export interface EntradaCatalogo {
  id: string;
  /** Código interno: inmutable y nunca se muestra. */
  codigo: string;
  nombre: string;
  orden: number;
  activo: boolean;
  /** true solo en «Otro»: fijo al final, no se renombra ni se desactiva. */
  pideTexto: boolean;
  version: number;
}

export interface DoctorAgenda {
  id: string;
  nombre: string;
  activo: boolean;
}

export interface ConfiguracionAgenda {
  clinica: ClinicaAgenda;
  /** `null` si la clínica aún no tiene horario guardado (el contrato lo permite). */
  horarioClinica: HorarioClinica | null;
  horariosDoctor: HorarioDoctor[];
  sillones: Sillon[];
  catalogos: Record<TipoCatalogo, EntradaCatalogo[]>;
  doctores: DoctorAgenda[];
}

/** Cita señalada por un cambio de configuración (sin datos del paciente). */
export interface CitaAfectada {
  id: string;
  inicio: string;
  fin: string;
  doctorId: string;
}

/** Cita que choca con un bloqueo: solo la ven los gestores, por eso trae el nombre. */
export interface CitaEnChoque extends CitaAfectada {
  pacienteNombre?: string;
}

export type TipoBloqueo = 'FERIADO' | 'VACACIONES' | 'CURSO' | 'PERSONAL' | 'OTRO' | 'GOOGLE';
export type OrigenBloqueo = 'WEB' | 'MOVIL' | 'GOOGLE';

export interface Bloqueo {
  id: string;
  doctorId: string | null;
  inicio: string;
  fin: string;
  tipo: TipoBloqueo;
  motivoTexto: string | null;
  origen: OrigenBloqueo;
  conflicto: boolean;
  version: number;
}

export interface DatosBloqueo {
  doctorId: string | null;
  inicio: string;
  fin: string;
  tipo: Exclude<TipoBloqueo, 'GOOGLE'>;
  motivoTexto: string | null;
}

export interface ResultadoHorario {
  citasFueraDeHorario: CitaAfectada[];
}
