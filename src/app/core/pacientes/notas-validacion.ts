import { parsearPiezas } from './expediente.util';

/** Límites de `CrearNotaDto`/`CrearAdendaDto` del backend (la fuente es el servidor). */
export const MAX_COMENTARIO = 4000;
export const MAX_ADENDA = 2000;
export const HORAS_EDICION = 24;

export interface BorradorNota {
  fechaAtencion: string;
  piezas: string;
  sistolica: string;
  diastolica: string;
  pulso: string;
  comentario: string;
}

export type ErroresNota = Partial<Record<'fechaAtencion' | 'piezas' | 'presion' | 'pulso' | 'comentario', string>>;

const entero = (t: string, min: number, max: number): boolean => /^\d+$/.test(t.trim()) && Number(t) >= min && Number(t) <= max;

/** Validación de ayuda en el cliente; el servidor revalida todo. `hoy` = «YYYY-MM-DD» en la zona de la clínica. */
export function validarNota(b: BorradorNota, hoy: string): ErroresNota {
  const e: ErroresNota = {};
  if (!b.comentario.trim()) e.comentario = 'Escribe el comentario de la nota.';
  else if (b.comentario.length > MAX_COMENTARIO) e.comentario = `Máximo ${MAX_COMENTARIO} caracteres.`;
  if (b.fechaAtencion && b.fechaAtencion > hoy) e.fechaAtencion = 'La fecha no puede ser futura.';
  if (b.piezas.trim() && parsearPiezas(b.piezas) === null) e.piezas = 'Pieza no válida. Usa numeración FDI (11–48, 51–85).';
  const sis = b.sistolica.trim();
  const dia = b.diastolica.trim();
  if (sis || dia) {
    if (!sis || !dia) e.presion = 'Escribe la presión sistólica y la diastólica, o deja ambas vacías.';
    else if (!entero(sis, 1, 400) || !entero(dia, 1, 300)) e.presion = 'La presión no es válida (sistólica hasta 400, diastólica hasta 300).';
  }
  if (b.pulso.trim() && !entero(b.pulso, 1, 400)) e.pulso = 'El pulso no es válido.';
  return e;
}

export const hayErrores = (e: object): boolean => Object.keys(e).length > 0;
