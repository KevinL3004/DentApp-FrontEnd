import { Rol } from '../auth/auth.models';
import { fechaCorta, hace } from '../../shared/util/fechas';
import { horaPortal } from '../portal/portal.util';
import { MedioPago } from '../pacientes/plan.models';
import { EstadoSolicitud, MetodoVerificacion, MotivoRechazoComprobante, Parentesco, RelacionEnlace, SolicitudCuenta, TipoSolicitud } from './portal-admin.models';

/**
 * Permisos de la administración del portal (comodidad de interfaz: el API revalida y su 403 es el respaldo).
 * La ASISTENTE solo lee solicitudes y accesos; valida y rechaza comprobantes como los demás.
 */
export interface PermisosPortalAdmin {
  /** Aprobar y denegar solicitudes, revocar/reactivar accesos, contraseña temporal, borrado de cuenta. */
  resolverAccesos: boolean;
  /** Configuración del portal. */
  configurar: boolean;
  /** Actividad inusual de la campana: solo DOCTOR. */
  verActividadInusual: boolean;
}

export function permisosPortalAdmin(rol: Rol | undefined): PermisosPortalAdmin {
  const gestor = rol === 'DOCTOR' || rol === 'ASISTENTE_ENCARGADA';
  return { resolverAccesos: gestor, configurar: gestor, verActividadInusual: rol === 'DOCTOR' };
}

export const METODOS_VERIFICACION: { valor: MetodoVerificacion; texto: string }[] = [
  { valor: 'LLAMADA_NUMERO_FICHA', texto: 'Llamé al celular de la ficha' },
  { valor: 'PRESENCIAL_DPI', texto: 'Se presentó con su DPI' },
];

export const PARENTESCOS: { valor: Parentesco; texto: string }[] = [
  { valor: 'MADRE', texto: 'Madre' },
  { valor: 'PADRE', texto: 'Padre' },
  { valor: 'TUTOR_LEGAL', texto: 'Tutor legal' },
  { valor: 'OTRO', texto: 'Otro' },
];

export const MOTIVOS_RECHAZO: { valor: MotivoRechazoComprobante; texto: string }[] = [
  { valor: 'ILEGIBLE', texto: 'Ilegible' },
  { valor: 'MONTO_INCORRECTO', texto: 'Monto incorrecto' },
  { valor: 'DEPOSITO_NO_ENCONTRADO', texto: 'No encontré el depósito' },
  { valor: 'OTRO', texto: 'Otro' },
];

/** El comprobante es un depósito o transferencia: nunca efectivo. */
export const MEDIOS_COMPROBANTE: { valor: MedioPago; texto: string }[] = [
  { valor: 'TRANSFERENCIA', texto: 'Transferencia' },
  { valor: 'DEPOSITO', texto: 'Depósito' },
  { valor: 'TARJETA', texto: 'Tarjeta' },
  { valor: 'OTRO', texto: 'Otro' },
];
export const textoMedio = (m: string): string => MEDIOS_COMPROBANTE.find((x) => x.valor === m)?.texto ?? m;

export const TEXTO_TIPO: Record<TipoSolicitud, string> = { TITULAR: 'Titular', TUTOR: 'Tutor' };
export const TEXTO_RELACION: Record<RelacionEnlace, string> = { TITULAR: 'Titular', TUTOR: 'Tutor' };
export const TEXTO_ESTADO_SOLICITUD: Record<EstadoSolicitud, string> = { PENDIENTE: 'Pendiente', APROBADA: 'Aprobada', DENEGADA: 'Denegada', VENCIDA: 'Venció' };

const HORAS_72 = 72 * 3_600_000;
/** «Sin atender más de 72 h»: solo una solicitud pendiente puede estarlo. */
export const sinAtender72h = (s: Pick<SolicitudCuenta, 'estado' | 'creadoEn'>, ahora = Date.now()): boolean =>
  s.estado === 'PENDIENTE' && ahora - new Date(s.creadoEn).getTime() > HORAS_72;

/** «dd/mm/aaaa, 9:00 a. m.» (zona de la clínica). */
export const fechaHora12 = (iso: string): string => `${fechaCorta(iso)}, ${horaPortal(iso)}`;
export { hace };

/** «1990-05-01» → «01/05/1990». */
export const fechaNacimientoTexto = (f: string | null): string => (f ? f.split('-').reverse().join('/') : 'No registrada');

/** Dígitos de un celular escrito con espacios o guiones; `null` si no son 8 (acepta el prefijo +502). */
export function celularOcho(texto: string): string | null {
  const solo = texto.replace(/[\s-]/g, '').replace(/^\+?502(?=\d{8}$)/, '');
  return /^\d{8}$/.test(solo) ? solo : null;
}

export const dpiTrece = (texto: string): string | null => {
  const solo = texto.replace(/[\s-]/g, '');
  return /^\d{13}$/.test(solo) ? solo : null;
};

/** Texto en español de «Coincide por…» (siempre texto, nunca solo color). */
export function textoCoincidePor(c: 'DPI' | 'CELULAR' | 'AMBOS'): string {
  return c === 'AMBOS' ? 'DPI y celular' : c === 'DPI' ? 'DPI' : 'Celular';
}

/** Para `track` y a11y: nombre completo sin espacios dobles. */
export const nombreCompleto = (p: { nombres: string; apellidos: string }): string => `${p.nombres} ${p.apellidos}`.replace(/\s+/g, ' ').trim();
