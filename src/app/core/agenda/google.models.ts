/** Contrato de la importación única desde Google Calendar (DentApp-BackEnd, diseño técnico §6; sin espejo DentApp → Google). */

export type EstadoImportacion = 'NUNCA' | 'PENDIENTE' | 'EN_CURSO' | 'TERMINADA' | 'FALLIDA';
export type ModoGoogle = 'POR_DOCTOR' | 'CLINICA';

export interface CalendarioGoogle {
  id: string;
  nombre: string;
  principal?: boolean;
  /** El calendario elegido ya no existe o no se puede leer en Google. */
  noDisponible?: boolean;
}

export interface ConexionGoogle {
  /** `REVOCADA`: Google dejó de dar permiso; hay que conectar de nuevo para continuar. */
  estado: 'ACTIVA' | 'REVOCADA';
  cuentaCorreo?: string;
  conectadoEn?: string;
  /** Versión de la conexión (`versionEsperada` al guardar calendarios). */
  version: number;
  modo?: ModoGoogle;
  calendarioClinica?: CalendarioGoogle | null;
  doctores?: { doctorId: string; calendario: CalendarioGoogle | null }[];
}

export interface ImportacionGoogle {
  estado: EstadoImportacion;
  importados: number;
  enConflicto: number;
  omitidos?: number;
  /** Se importó solo una parte (tope de eventos por calendario). */
  truncada?: boolean;
  terminadaEn?: string | null;
  /** Solo en FALLIDA: NO_AUTORIZADO, PARAMETROS, SERVIDOR, RED, LIMITE, DESCONECTADA… */
  error?: string | null;
}

export interface EstadoGoogle {
  /** `false` si el servidor no tiene Google configurado. */
  habilitado?: boolean;
  /** Hay conexión con tokens (pasa a `false` al terminar la importación). */
  conectado: boolean;
  conexion: ConexionGoogle | null;
  importacion: ImportacionGoogle;
}

export interface GuardarCalendarios {
  versionEsperada: number;
  modo: ModoGoogle;
  calendarioClinicaId: string | null;
  doctores: { doctorId: string; calendarioId: string | null }[];
}
