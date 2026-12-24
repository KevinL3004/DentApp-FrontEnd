/** Tipos del contrato `docs/api/lanzamiento.md` §3 y §4 (nombres exactos de los DTO del backend B1). */

export type EstadoCivil = 'SOLTERO' | 'CASADO' | 'UNIDO' | 'DIVORCIADO' | 'VIUDO' | 'OTRO';
export type Parentesco = 'MADRE' | 'PADRE' | 'TUTOR_LEGAL' | 'OTRO';
export type Visibilidad = 'EQUIPO' | 'SOLO_DOCTORES' | 'COMPARTIDA';

export interface ResultadoBusqueda {
  id: string;
  nombres: string;
  apellidos: string;
  /** Teléfono ya parcial desde el API (nunca el número completo). */
  telefonoParcial: string;
  proximaCita: { id: string; inicio: string; doctorId: string } | null;
}

export interface PacientePerfil {
  id: string;
  nombres: string;
  apellidos: string;
  /** `+502` + 8 dígitos. */
  telefono: string;
  fechaNacimiento: string | null;
  version: number;
  /** DPI completo (DOCTOR/ENCARGADA) o enmascarado tal como lo envía el API (ASISTENTE); `null` si no hay. Nunca se desenmascara en el cliente. */
  dpi: string | null;
  correo: string | null;
  ocupacion: string | null;
  estadoCivil: EstadoCivil | null;
  municipioCodigo: string | null;
  fotoArchivoId: string | null;
  edad: number | null;
  esMenor: boolean;
  faltaFechaNacimiento: boolean;
}

export interface Tutor {
  id: string;
  nombre: string;
  parentesco: Parentesco;
  celular: string;
  dpi: string | null;
}

export interface Perfil {
  paciente: PacientePerfil;
  tutores: Tutor[];
  /** Claves de alerta (la etiqueta en español se resuelve en el cliente). */
  alertas: string[];
  resumen: { saldo: string; planesActivos: number };
}

export interface TutorEntrada {
  id?: string;
  nombre: string;
  parentesco: Parentesco;
  celular: string;
  dpi?: string;
}

export interface CambiosPaciente {
  dpi?: string | null;
  correo?: string | null;
  ocupacion?: string | null;
  estadoCivil?: EstadoCivil | null;
  municipioCodigo?: string | null;
  fechaNacimiento?: string;
  telefono?: string;
  nombres?: string;
  apellidos?: string;
}

export interface Municipio {
  codigo: string;
  nombre: string;
  departamento: string;
  departamentoCodigo: string;
}

export interface CitaPaciente {
  id: string;
  inicio: string;
  fin: string;
  motivo: string | null;
  estado: 'SOLICITADA' | 'AGENDADA' | 'CONFIRMADA' | 'ATENDIDA' | 'NO_ASISTIO' | 'CANCELADA';
}

// ---------- Historia clínica ----------

export type RespuestaAnt = 'SI' | 'NO' | 'NO_SABE';
export interface Antecedente {
  respuesta?: RespuestaAnt;
  detalle?: string;
}
/** Formulario 1 (HistoriaV1): objeto anidado cuyo esquema valida el servidor con lista blanca estricta. */
export type DatosHistoria = Record<string, Record<string, unknown>>;

export interface AlertaHistoria {
  clave: string;
  origen: 'AUTO' | 'MANUAL';
  visiblePaciente: boolean;
}

export interface Historia {
  formularioVersion: number;
  datos: DatosHistoria;
  alertas: AlertaHistoria[];
  version: number;
  actualizadoEn: string;
  actualizadoPor: { id: string; nombre: string | null };
}

export interface GuardarHistoria {
  versionEsperada: number;
  formularioVersion: 1;
  datos: DatosHistoria;
  alertasManuales: { agregar: { clave: string; visiblePaciente: boolean }[]; quitar: string[] };
}

export interface VersionHistoriaResumen {
  version: number;
  autor: { id: string; nombre: string | null };
  creadoEn: string;
}

export interface VersionHistoria {
  version: number;
  formularioVersion: number;
  datos: DatosHistoria;
  alertas: unknown[];
  creadoEn: string;
}

// ---------- Notas ----------

export interface Nota {
  id: string;
  pacienteId: string;
  autor: { id: string; nombre: string | null };
  fechaAtencion: string;
  citaId: string | null;
  piezas: number[];
  presion: { sistolica: number; diastolica: number } | null;
  pulso: number | null;
  comentario: string;
  visibilidad: Visibilidad;
  compartidaEn: string | null;
  editableHasta: string;
  editable: boolean;
  version: number;
  creadoEn: string;
  actualizadoEn: string;
}

export interface Adenda {
  id: string;
  autor: { id: string; nombre: string | null };
  texto: string;
  visibilidad: Visibilidad;
  compartidaEn: string | null;
  creadoEn: string;
}

export interface NotaConAdendas {
  nota: Nota;
  adendas: Adenda[];
}

export interface PaginaNotas {
  items: NotaConAdendas[];
  siguienteCursor: string | null;
}

export interface DatosNota {
  fechaAtencion: string;
  piezas?: number[];
  presion?: { sistolica: number; diastolica: number };
  pulso?: number;
  comentario: string;
  visibilidad: 'EQUIPO' | 'SOLO_DOCTORES';
}
