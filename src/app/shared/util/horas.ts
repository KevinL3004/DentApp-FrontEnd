const NBSP = '\u00A0';

/** Minutos desde medianoche → "9:00 a. m." (12 h; 12:00 a. m. = medianoche, 12:00 p. m. = mediodía). */
export function formatoHora(minutos: number): string {
  const h24 = Math.floor(minutos / 60) % 24;
  const m = String(minutos % 60).padStart(2, '0');
  const h12 = h24 % 12 || 12;
  return `${h12}:${m}${NBSP}${h24 < 12 ? 'a.' : 'p.'}${NBSP}m.`;
}

export interface OpcionHora {
  valor: number;
  texto: string;
}

/** Opciones cada 15 minutos, de "12:00 a. m." a "11:45 p. m." */
export const OPCIONES_HORA: readonly OpcionHora[] = Array.from({ length: 96 }, (_, i) => ({
  valor: i * 15,
  texto: formatoHora(i * 15),
}));
