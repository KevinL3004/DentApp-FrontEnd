import { diasEntre, hoyLocal, instanteLocal, partesLocales, sumarDias } from '../../shared/util/fechas';
import { Bloqueo, DatosBloqueo, TipoBloqueo } from './agenda.models';

export const TIPOS_BLOQUEO: { valor: Exclude<TipoBloqueo, 'GOOGLE'>; texto: string }[] = [
  { valor: 'FERIADO', texto: 'Feriado' },
  { valor: 'VACACIONES', texto: 'Vacaciones' },
  { valor: 'CURSO', texto: 'Curso' },
  { valor: 'PERSONAL', texto: 'Personal' },
  { valor: 'OTRO', texto: 'Otro' },
];

/** Rango máximo de la consulta de bloqueos (AG-78). */
export const MAX_DIAS_RANGO = 400;

/** Valores del formulario de bloqueo (fechas locales "YYYY-MM-DD", horas en minutos). */
export interface ValoresBloqueo {
  alcance: 'CLINICA' | 'DOCTOR' | null;
  doctorId: string | null;
  tipo: Exclude<TipoBloqueo, 'GOOGLE'> | null;
  detalle: string;
  todoDia: boolean;
  desde: string;
  horaDesde: number | null;
  hasta: string;
  horaHasta: number | null;
}

export type CampoBloqueo = 'alcance' | 'doctorId' | 'tipo' | 'detalle' | 'desde' | 'horaDesde' | 'hasta' | 'horaHasta';
export type ErroresBloqueo = Partial<Record<CampoBloqueo, string>>;

export const MAX_DETALLE = 120;

/** El `fin` de un bloqueo no puede estar a más de 2 años (422 `FECHA_FUERA_DE_RANGO`); se usa 730 días, que nunca supera ese plazo. */
export const MAX_DIAS_HORIZONTE = 730;
export const TEXTO_FECHA_LEJANA = 'La fecha final no puede estar a más de 2 años desde hoy.';

/** Valida (AG-78) y arma el cuerpo del API. Todo el día: «Hasta» es el último día incluido y `fin` = inicio del día siguiente. */
export function construirBloqueo(v: ValoresBloqueo, ahora = new Date()): { errores: ErroresBloqueo; datos: DatosBloqueo | null } {
  const e: ErroresBloqueo = {};
  if (!v.alcance) e.alcance = 'Elige el alcance.';
  if (v.alcance === 'DOCTOR' && !v.doctorId) e.doctorId = 'Elige un doctor.';
  if (!v.tipo) e.tipo = 'Elige el motivo.';
  const detalle = v.detalle.trim();
  if (v.tipo === 'OTRO' && !detalle) e.detalle = 'Escribe el motivo.';
  else if (detalle.length > MAX_DETALLE) e.detalle = `Máximo ${MAX_DETALLE} caracteres.`;
  if (!v.desde) e.desde = 'Elige la fecha de inicio.';
  if (!v.hasta) e.hasta = 'Elige la fecha final.';
  if (v.desde && v.hasta && v.hasta < v.desde) e.hasta = 'La fecha final no puede ser antes de la inicial.';
  if (!v.todoDia) {
    if (v.horaDesde === null) e.horaDesde = 'Elige la hora de inicio.';
    if (v.horaHasta === null) e.horaHasta = 'Elige la hora final.';
    if (!e.hasta && v.desde && v.hasta === v.desde && v.horaDesde !== null && v.horaHasta !== null && v.horaHasta <= v.horaDesde) {
      e.horaHasta = 'La hora final debe ser después de la inicial.';
    }
  }
  if (!e.hasta && v.hasta && diasEntre(hoyLocal(ahora), v.hasta) > MAX_DIAS_HORIZONTE) e.hasta = TEXTO_FECHA_LEJANA;
  if (Object.keys(e).length) return { errores: e, datos: null };
  return {
    errores: e,
    datos: {
      doctorId: v.alcance === 'DOCTOR' ? v.doctorId : null,
      inicio: instanteLocal(v.desde, v.todoDia ? 0 : v.horaDesde!),
      fin: v.todoDia ? instanteLocal(sumarDias(v.hasta, 1), 0) : instanteLocal(v.hasta, v.horaHasta!),
      tipo: v.tipo!,
      motivoTexto: detalle || null,
    },
  };
}

/** Un bloqueo de día completo empieza y termina a medianoche local. */
export function esTodoElDia(b: Pick<Bloqueo, 'inicio' | 'fin'>): boolean {
  const i = partesLocales(b.inicio);
  const f = partesLocales(b.fin);
  return i.minutos === 0 && f.minutos === 0 && f.fecha > i.fecha;
}

/** Valores del formulario para editar un bloqueo existente. */
export function valoresDe(b: Bloqueo): ValoresBloqueo {
  const i = partesLocales(b.inicio);
  const f = partesLocales(b.fin);
  const todoDia = esTodoElDia(b);
  return {
    alcance: b.doctorId ? 'DOCTOR' : 'CLINICA',
    doctorId: b.doctorId,
    tipo: b.tipo === 'GOOGLE' ? null : b.tipo,
    detalle: b.motivoTexto ?? '',
    todoDia,
    desde: i.fecha,
    horaDesde: todoDia ? null : i.minutos,
    hasta: todoDia ? sumarDias(f.fecha, -1) : f.fecha,
    horaHasta: todoDia ? null : f.minutos,
  };
}

/** Rango de consulta (fechas locales) → instantes para el API; `null` si supera 400 días o está invertido. */
export function rangoConsulta(desde: string, hasta: string): { desde: string; hasta: string } | { error: string } {
  if (!desde || !hasta) return { error: 'Elige las dos fechas.' };
  if (hasta < desde) return { error: 'La fecha final no puede ser antes de la inicial.' };
  if (diasEntre(desde, hasta) > MAX_DIAS_RANGO) return { error: 'El rango no puede ser mayor a 400 días.' };
  return { desde: instanteLocal(desde, 0), hasta: instanteLocal(sumarDias(hasta, 1), 0) };
}
