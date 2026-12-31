export type Rol = 'DOCTOR' | 'ASISTENTE_ENCARGADA' | 'ASISTENTE';

export const ROLES_GESTORES: readonly Rol[] = ['DOCTOR', 'ASISTENTE_ENCARGADA'];

export const NOMBRE_ROL: Record<Rol, string> = {
  DOCTOR: 'Doctor',
  ASISTENTE_ENCARGADA: 'Encargada',
  ASISTENTE: 'Asistente',
};

export interface UsuarioSesion {
  id: string;
  nombre: string;
  correo: string;
  rol: Rol;
  clinicaId: string;
  debeCambiarPassword: boolean;
}

/** Respuesta de login final, MFA y refresh (el refresh token WEB va solo en cookie HttpOnly). */
export interface RespuestaSesion {
  accessToken: string;
  accessExpiraEn: string;
  usuario: UsuarioSesion;
  codigosRecuperacion?: string[];
}

export type PasoMfa = 'CONFIGURAR' | 'VERIFICAR';

export interface EstadoMfa {
  token: string;
  paso: PasoMfa;
  correo: string;
}

export interface ConfiguracionMfa {
  otpauthUrl: string;
  qrDataUrl: string;
  secretoBase32: string;
}

export interface SesionDispositivo {
  id: string;
  cliente: 'WEB' | 'MOVIL';
  dispositivoNombre: string | null;
  ip: string | null;
  creadoEn: string;
  ultimaActividadEn: string;
  actual: boolean;
}

/** Resultado de `POST /auth/login`: `COMPLETADO` = dispositivo de confianza (cookie HttpOnly `dentapp_dc`), sin segundo factor. */
export type PasoLogin = PasoMfa | 'COMPLETADO';
export type RespuestaLogin =
  | (RespuestaSesion & { siguientePaso: 'COMPLETADO' })
  | { mfaToken: string; siguientePaso: PasoMfa };

/** `GET /auth/dispositivos`: dispositivos donde no se pide el código de verificación hasta `expiraEn` (90 días). */
export interface DispositivoConfianza {
  id: string;
  cliente: 'WEB' | 'MOVIL';
  descripcion: string | null;
  creadoEn: string;
  ultimoUsoEn: string | null;
  expiraEn: string;
  /** Es el dispositivo desde el que se hace esta consulta. */
  actual: boolean;
}
