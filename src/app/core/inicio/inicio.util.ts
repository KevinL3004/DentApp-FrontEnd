import { centavosDeApi, formatoQuetzales } from '../../shared/util/moneda';
import { DiaSemana, EstadoCitaInicio } from './inicio.models';

const ZONA_FECHAS = 'UTC'; // las fechas "YYYY-MM-DD" del API ya son fechas de calendario de la clínica: se formatean sin desfase.

/** 05:00-11:59 «Buenos días», 12:00-18:59 «Buenas tardes», 19:00-04:59 «Buenas noches» (hora local del navegador). */
export function saludoPorHora(ahora: Date): string {
  const h = ahora.getHours();
  if (h >= 5 && h < 12) return 'Buenos días';
  if (h >= 12 && h < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

/** Quita el tratamiento («Dr.», «Dra.») del nombre: el saludo lleva solo el nombre. */
export function nombreParaSaludo(nombre: string | null | undefined): string {
  return (nombre ?? '').trim().replace(/^(?:dr|dra|doctor|doctora)\.?\s+/i, '').trim();
}

export function textoSaludo(ahora: Date, nombre: string | null | undefined): string {
  const n = nombreParaSaludo(nombre);
  return n ? `${saludoPorHora(ahora)}, ${n}` : saludoPorHora(ahora);
}

const aFecha = (fecha: string): Date => new Date(`${fecha}T12:00:00Z`);

/** "miércoles 30 de diciembre de 2026" desde "2026-12-30". */
export function fechaLarga(fecha: string): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('es-GT', { timeZone: ZONA_FECHAS, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
      .formatToParts(aFecha(fecha))
      .map((x) => [x.type, x.value]),
  );
  return `${p['weekday']} ${p['day']} de ${p['month']} de ${p['year']}`;
}

/** "lun" desde "2026-12-28". */
export function diaCorto(fecha: string): string {
  return new Intl.DateTimeFormat('es-GT', { timeZone: ZONA_FECHAS, weekday: 'short' }).format(aFecha(fecha)).replace('.', '');
}

/** "lunes 28" desde "2026-12-28" (nombre accesible de cada barra). */
export function diaLargo(fecha: string): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('es-GT', { timeZone: ZONA_FECHAS, weekday: 'long', day: 'numeric' })
      .formatToParts(aFecha(fecha))
      .map((x) => [x.type, x.value]),
  );
  return `${p['weekday']} ${p['day']}`;
}

/** "09:45" → "9:45 a. m." (12 h, igual que el resto de la web). */
export function hora12(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m) return hhmm;
  const h = Number(m[1]);
  const sufijo = h < 12 ? 'a. m.' : 'p. m.';
  return `${h % 12 === 0 ? 12 : h % 12}:${m[2]} ${sufijo}`;
}

/** Monto del API ("1250.00") → "Q 1,250.00". Si no tiene el formato esperado, un guion (nunca un número inventado). */
export function montoQuetzales(valor: string): string {
  const c = centavosDeApi(valor);
  return c === null ? '—' : formatoQuetzales(c);
}

export interface BarraSemana {
  fecha: string;
  citas: number;
  etiqueta: string;
  nombre: string;
  /** Alto de la barra en % del máximo de la semana (mínimo 3 % para que un día sin citas siga viéndose). */
  alto: number;
  esHoy: boolean;
}

export function barrasSemana(semana: DiaSemana[], hoy: string): { barras: BarraSemana[]; total: number; vacia: boolean } {
  const max = Math.max(0, ...semana.map((d) => d.citas));
  const barras = semana.map((d) => ({
    fecha: d.fecha,
    citas: d.citas,
    etiqueta: diaCorto(d.fecha),
    nombre: diaLargo(d.fecha),
    alto: max === 0 ? 3 : Math.max(3, Math.round((d.citas / max) * 100)),
    esHoy: d.fecha === hoy,
  }));
  return { barras, total: semana.reduce((s, d) => s + d.citas, 0), vacia: max === 0 };
}

/** Resumen para lectores de pantalla: "Citas de la semana: lunes 28, 3 citas; martes 29, sin citas; …". */
export function resumenSemana(barras: BarraSemana[]): string {
  const partes = barras.map((b) => `${b.nombre}${b.esHoy ? ' (hoy)' : ''}: ${b.citas === 0 ? 'sin citas' : b.citas === 1 ? '1 cita' : `${b.citas} citas`}`);
  return `Citas de la semana. ${partes.join('; ')}.`;
}

export const ESTADO_CITA: Record<EstadoCitaInicio, { texto: string; icono: 'schedule' | 'check_circle' | 'warning'; clase: string }> = {
  SOLICITADA: { texto: 'Por aceptar', icono: 'warning', clase: 'aviso' },
  AGENDADA: { texto: 'Agendada', icono: 'schedule', clase: 'neutro' },
  CONFIRMADA: { texto: 'Confirmada', icono: 'check_circle', clase: 'ok' },
};

export function textoCitas(n: number): string {
  return n === 1 ? '1 cita' : `${n} citas`;
}
