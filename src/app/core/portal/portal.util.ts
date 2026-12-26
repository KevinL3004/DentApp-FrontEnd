import { DestroyRef, Signal, inject, signal } from '@angular/core';
import { validarComprobante } from '../pacientes/cuenta.util';
import { diasEntre, fechaCorta, fechaConDia, hoyLocal, partesLocales } from '../../shared/util/fechas';
import { formatoHora } from '../../shared/util/horas';
import { CitaPortal, EstadoPortalCita, MotivoRechazoComprobante } from './portal.models';

// ---------- Fechas y horas (dd/mm/aaaa, 12 h con a. m./p. m., zona de la clínica) ----------

/** «9:00 a. m.» de un instante ISO, en hora de Guatemala. */
export function horaPortal(iso: string): string {
  return formatoHora(partesLocales(iso).minutos);
}

/** «jueves 24/12/2026, 9:00 a. m.» */
export function fechaHoraPortal(iso: string): string {
  return `${fechaConDia(partesLocales(iso).fecha)}, ${horaPortal(iso)}`;
}

/** «24/12/2026, 9:00 a. m.» */
export function fechaHoraCorta(iso: string): string {
  return `${fechaCorta(iso)}, ${horaPortal(iso)}`;
}

/** «dd/mm/aaaa» escrito por la persona → «YYYY-MM-DD», o `null` si no es una fecha real, es futura o es anterior a 1900. */
export function fechaNacimientoAIso(texto: string, hoy = hoyLocal()): string | null {
  const m = /^(\d{1,2})\s*[/-]\s*(\d{1,2})\s*[/-]\s*(\d{4})$/.exec(texto.trim());
  if (!m) return null;
  const [d, mes, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const f = new Date(Date.UTC(y, mes - 1, d));
  if (f.getUTCFullYear() !== y || f.getUTCMonth() !== mes - 1 || f.getUTCDate() !== d || y < 1900) return null;
  const iso = `${String(y).padStart(4, '0')}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return iso > hoy ? null : iso;
}

/** Años cumplidos a `hoy` (ambas «YYYY-MM-DD»). */
export function edadEn(nacimiento: string, hoy = hoyLocal()): number {
  const [yn, mn, dn] = nacimiento.split('-').map(Number);
  const [yh, mh, dh] = hoy.split('-').map(Number);
  return yh - yn - (mh < mn || (mh === mn && dh < dn) ? 1 : 0);
}

// ---------- Identificadores ----------

/** 8 dígitos del celular escrito con espacios o guiones («5555 1234»); `null` si no son 8. Acepta el prefijo +502. */
export function celular8Digitos(texto: string): string | null {
  const solo = texto.replace(/[\s-]/g, '').replace(/^\+?502(?=\d{8}$)/, '');
  return /^\d{8}$/.test(solo) ? solo : null;
}

export const celularParaPortal = (digitos8: string): string => `+502${digitos8}`;
export const dpiLimpio = (texto: string): string => texto.replace(/[\s-]/g, '');
export const dpiPortalValido = (texto: string): boolean => /^\d{13}$/.test(dpiLimpio(texto));
export const correoPortalValido = (texto: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(texto.trim());

export const MIN_PASSWORD = 12;
export const MAX_PASSWORD = 128;

// ---------- Citas ----------

export interface VistaEstadoCita {
  texto: string;
  /** Icono de la familia `dentapp-icon`; el estado nunca se indica solo con color. */
  icono: 'warning' | 'check_circle' | 'error' | 'info';
  tono: 'warning' | 'muted' | 'success' | 'error';
}

const VISTAS: Record<EstadoPortalCita, VistaEstadoCita> = {
  APARTADA_PAGO_PENDIENTE: { texto: 'Apartada — pago pendiente', icono: 'warning', tono: 'warning' },
  APARTADA_EN_REVISION: { texto: 'Apartada — pago en revisión', icono: 'warning', tono: 'warning' },
  AGENDADA: { texto: 'Agendada', icono: 'info', tono: 'muted' },
  CONFIRMADA: { texto: 'Confirmada', icono: 'check_circle', tono: 'success' },
  ATENDIDA: { texto: 'Atendida', icono: 'check_circle', tono: 'muted' },
  NO_ASISTIO: { texto: 'No asististe', icono: 'info', tono: 'muted' },
  CANCELADA: { texto: 'Cancelada', icono: 'error', tono: 'error' },
};
const PENDIENTE_CLINICA: VistaEstadoCita = { texto: 'Pendiente de confirmar por la clínica', icono: 'warning', tono: 'warning' };

export const esApartada = (c: Pick<CitaPortal, 'estadoPortal'>): boolean =>
  c.estadoPortal === 'APARTADA_PAGO_PENDIENTE' || c.estadoPortal === 'APARTADA_EN_REVISION';

/**
 * Una cita apartada cuya hora ya pasó sin resolverse nunca se marca vencida ni cancelada (decisión del CTO, 2026-12-25):
 * se muestra «Pendiente de confirmar por la clínica» y el paciente solo puede verla.
 */
export function citaPasadaSinResolver(c: CitaPortal, ahora = Date.now()): boolean {
  return esApartada(c) && new Date(c.fin).getTime() < ahora;
}

export function vistaEstadoCita(c: CitaPortal, ahora = Date.now()): VistaEstadoCita {
  if (citaPasadaSinResolver(c, ahora)) return PENDIENTE_CLINICA;
  return VISTAS[c.estadoPortal] ?? VISTAS.AGENDADA;
}

/** El paciente solo puede subir (o volver a subir) comprobante de una cita apartada, aún vigente y sin comprobante en revisión. */
export function puedeSubirComprobante(c: CitaPortal, ahora = Date.now()): boolean {
  return c.estadoPortal === 'APARTADA_PAGO_PENDIENTE' && !citaPasadaSinResolver(c, ahora);
}

const MOTIVO: Record<string, string> = {
  ILEGIBLE: 'ilegible',
  MONTO_INCORRECTO: 'monto incorrecto',
  DEPOSITO_NO_ENCONTRADO: 'no encontramos el depósito',
  OTRO: 'otro motivo',
};
/** Solo la categoría del catálogo (nunca texto libre interno). */
export const textoMotivoRechazo = (m: MotivoRechazoComprobante | string | undefined): string => MOTIVO[m ?? ''] ?? MOTIVO['OTRO'];

/**
 * Citas próximas: las que aún no terminaron (no canceladas ni atendidas), más las apartadas cuya hora ya pasó sin que la clínica
 * las resolviera («Pendiente de confirmar por la clínica», decisión del CTO). La más antigua primero.
 */
export function proximas(citas: CitaPortal[], ahora = Date.now()): CitaPortal[] {
  return citas
    .filter((c) => citaPasadaSinResolver(c, ahora) || (c.estadoPortal !== 'CANCELADA' && c.estadoPortal !== 'ATENDIDA' && c.estadoPortal !== 'NO_ASISTIO' && new Date(c.fin).getTime() >= ahora))
    .sort((a, b) => new Date(a.inicio).getTime() - new Date(b.inicio).getTime());
}

/** Anteriores = el resto, la más reciente primero. */
export function anteriores(citas: CitaPortal[], ahora = Date.now()): CitaPortal[] {
  const prox = new Set(proximas(citas, ahora).map((c) => c.id));
  return citas.filter((c) => !prox.has(c.id)).sort((a, b) => new Date(b.inicio).getTime() - new Date(a.inicio).getTime());
}

/** Días entre hoy y el último día para apartar (30 días, contrato §8). */
export const DIAS_APARTAR = 30;
export const rangoApartar = (hoy = hoyLocal()): { desde: string; hasta: string } => ({ desde: hoy, hasta: sumar(hoy, DIAS_APARTAR) });
function sumar(fecha: string, dias: number): string {
  return new Date(Date.parse(fecha + 'T00:00:00Z') + dias * 86_400_000).toISOString().slice(0, 10);
}
export const diasHasta = (hoy: string, fecha: string): number => diasEntre(hoy, fecha);

// ---------- Espera tras un 429 ----------

/** Cuenta regresiva por tiempo real (los temporizadores de pestañas ocultas se frenan). Se limpia al destruir el componente. */
export interface Espera {
  readonly restante: Signal<number>;
  iniciar(segundos: number): void;
  detener(): void;
}

export function crearEspera(): Espera {
  const restante = signal(0);
  let fin = 0;
  let reloj: ReturnType<typeof setInterval> | null = null;
  const detener = () => {
    if (reloj) clearInterval(reloj);
    reloj = null;
    restante.set(0);
  };
  const tic = () => {
    const s = Math.ceil((fin - Date.now()) / 1000);
    if (s <= 0) detener();
    else restante.set(s);
  };
  inject(DestroyRef).onDestroy(() => {
    if (reloj) clearInterval(reloj);
  });
  return {
    restante: restante.asReadonly(),
    iniciar(segundos: number) {
      detener();
      fin = Date.now() + segundos * 1000;
      restante.set(segundos);
      reloj = setInterval(tic, 1000);
    },
    detener,
  };
}

// ---------- Archivo del comprobante ----------


function leer<T extends string | ArrayBuffer>(archivo: Blob, como: 'buffer' | 'url'): Promise<T> {
  return new Promise((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onload = () => resolver(lector.result as T);
    lector.onerror = () => rechazar(lector.error);
    if (como === 'buffer') lector.readAsArrayBuffer(archivo);
    else lector.readAsDataURL(archivo);
  });
}

/** `true` si los primeros bytes son los de un JPEG (FF D8 FF) o un PNG (89 50 4E 47 0D 0A 1A 0A). El servidor decide; esto es ayuda. */
export function esImagenPorFirma(bytes: Uint8Array): boolean {
  const jpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = bytes.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => bytes[i] === b);
  return jpeg || png;
}

/** Ayuda de cliente: tipo declarado, tamaño (≤ 5 MB) y firma. Devuelve el texto del error o `''`. */
export async function validarArchivoComprobante(archivo: File): Promise<string> {
  const problema = validarComprobante(archivo);
  if (problema) return problema;
  try {
    const bytes = new Uint8Array(await leer<ArrayBuffer>(archivo.slice(0, 8), 'buffer'));
    return esImagenPorFirma(bytes) ? '' : 'Solo se aceptan fotos JPG o PNG.';
  } catch {
    return 'No se pudo leer la imagen. Elige otra.';
  }
}

/**
 * Vista previa en memoria como URL `data:`: la CSP del sitio solo permite `img-src 'self' data:`, así que un object URL (`blob:`)
 * no se vería. No hay nada que revocar; la imagen vive solo en la pantalla y se descarta al salir.
 */
export const vistaPrevia = (archivo: Blob): Promise<string> => leer<string>(archivo, 'url');
