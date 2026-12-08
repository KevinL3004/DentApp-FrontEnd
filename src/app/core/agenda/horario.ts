import { DiaHorario } from './agenda.models';

/** Día del editor: todos los campos presentes (`null` = sin elegir). */
export interface DiaEditable {
  dia: number;
  abierto: boolean;
  apertura: number | null;
  cierre: number | null;
  conPausa: boolean;
  pausaInicio: number | null;
  pausaFin: number | null;
}

export const NOMBRE_DIA = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'] as const;

/** Apertura y cierre propuestos al abrir un día cerrado (8:00 a. m. a 5:00 p. m.). */
export const APERTURA_DEFECTO = 8 * 60;
export const CIERRE_DEFECTO = 17 * 60;

const cerrado = (dia: number): DiaEditable => ({ dia, abierto: false, apertura: null, cierre: null, conPausa: false, pausaInicio: null, pausaFin: null });

/** Siempre 7 días ordenados lunes→domingo; los días que falten en el API quedan cerrados. */
export function aEditable(dias: DiaHorario[]): DiaEditable[] {
  return NOMBRE_DIA.map((_, i) => {
    const d = dias.find((x) => x.dia === i + 1);
    if (!d || !d.abierto) return cerrado(i + 1);
    const conPausa = d.pausaInicio != null && d.pausaFin != null;
    return {
      dia: i + 1,
      abierto: true,
      apertura: d.apertura ?? null,
      cierre: d.cierre ?? null,
      conPausa,
      pausaInicio: conPausa ? d.pausaInicio! : null,
      pausaFin: conPausa ? d.pausaFin! : null,
    };
  });
}

/** Cuerpo para el API: los días cerrados no llevan horas; la pausa solo si está marcada. */
export function aApi(dias: DiaEditable[]): DiaHorario[] {
  return dias.map((d) => {
    if (!d.abierto) return { dia: d.dia, abierto: false };
    const base: DiaHorario = { dia: d.dia, abierto: true, apertura: d.apertura, cierre: d.cierre };
    if (d.conPausa) {
      base.pausaInicio = d.pausaInicio;
      base.pausaFin = d.pausaFin;
    }
    return base;
  });
}

/** Abre un día con las horas del lunes (si el lunes está abierto) o con 8:00 a. m. a 5:00 p. m. */
export function abrirDia(dias: DiaEditable[], indice: number): DiaEditable[] {
  const lunes = dias[0];
  const modelo: DiaEditable =
    indice !== 0 && lunes.abierto
      ? { ...lunes }
      : { ...cerrado(1), abierto: true, apertura: APERTURA_DEFECTO, cierre: CIERRE_DEFECTO };
  return dias.map((d, i) => (i === indice ? { ...modelo, dia: d.dia } : d));
}

/** Copia el horario del lunes a los demás días que ya están abiertos (los cerrados no se tocan). */
export function copiarLunes(dias: DiaEditable[]): DiaEditable[] {
  const lunes = dias[0];
  if (!lunes.abierto) return dias;
  return dias.map((d, i) => (i === 0 || !d.abierto ? d : { ...lunes, dia: d.dia }));
}

export interface ErroresDia {
  apertura?: string;
  cierre?: string;
  pausa?: string;
}

export interface ResultadoValidacion {
  /** Por número de día ISO. */
  errores: Record<number, ErroresDia>;
  /** Días con algún error. */
  diasConError: number;
  /** Advertencia que no bloquea el guardado. */
  todosCerrados: boolean;
}

export const TEXTO_HORARIO = {
  elegirApertura: 'Elige la hora de apertura.',
  elegirCierre: 'Elige la hora de cierre.',
  aperturaAntes: 'La hora de apertura debe ser antes de la hora de cierre.',
  elegirPausa: 'Elige cuándo empieza y cuándo termina la pausa.',
  pausaOrden: 'La pausa debe terminar después de empezar.',
  pausaDentro: 'La pausa debe quedar dentro del horario de atención.',
} as const;

/** Reglas de AG-76 (el servidor las vuelve a validar: `HORARIO_INVALIDO`). */
export function validarHorario(dias: DiaEditable[]): ResultadoValidacion {
  const errores: Record<number, ErroresDia> = {};
  for (const d of dias) {
    if (!d.abierto) continue;
    const e: ErroresDia = {};
    if (d.apertura === null) e.apertura = TEXTO_HORARIO.elegirApertura;
    if (d.cierre === null) e.cierre = TEXTO_HORARIO.elegirCierre;
    const horasOk = d.apertura !== null && d.cierre !== null;
    if (horasOk && d.apertura! >= d.cierre!) e.cierre = TEXTO_HORARIO.aperturaAntes;
    if (d.conPausa) {
      if (d.pausaInicio === null || d.pausaFin === null) e.pausa = TEXTO_HORARIO.elegirPausa;
      else if (d.pausaInicio >= d.pausaFin) e.pausa = TEXTO_HORARIO.pausaOrden;
      else if (horasOk && d.apertura! < d.cierre! && !(d.apertura! < d.pausaInicio && d.pausaFin < d.cierre!)) e.pausa = TEXTO_HORARIO.pausaDentro;
    }
    if (Object.keys(e).length) errores[d.dia] = e;
  }
  return { errores, diasConError: Object.keys(errores).length, todosCerrados: dias.every((d) => !d.abierto) };
}
