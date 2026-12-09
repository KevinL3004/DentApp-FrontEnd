const ZONA = 'America/Guatemala';

function partes(fecha: Date, opciones: Intl.DateTimeFormatOptions): Record<string, string> {
  const fmt = new Intl.DateTimeFormat('es-GT', { timeZone: ZONA, ...opciones });
  return Object.fromEntries(fmt.formatToParts(fecha).map((p) => [p.type, p.value]));
}

/** "02/12/2026" en hora de Guatemala. */
export function fechaCorta(iso: string | Date): string {
  const p = partes(new Date(iso), { day: '2-digit', month: '2-digit', year: 'numeric' });
  return `${p['day']}/${p['month']}/${p['year']}`;
}

/** "02/12/2026 08:15" (24 h) en hora de Guatemala. */
export function fechaHora(iso: string | Date): string {
  const f = new Date(iso);
  const p = partes(f, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return `${fechaCorta(f)} ${p['hour']}:${p['minute']}`;
}

/** "14:30" en hora de Guatemala. */
export function soloHora(iso: string | Date): string {
  const p = partes(new Date(iso), { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return `${p['hour']}:${p['minute']}`;
}

/** "hace 5 minutos". */
export function hace(iso: string | Date, ahora = new Date()): string {
  const seg = Math.round((new Date(iso).getTime() - ahora.getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
  const abs = Math.abs(seg);
  if (abs < 60) return 'hace un momento';
  if (abs < 3600) return rtf.format(Math.round(seg / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(seg / 3600), 'hour');
  return rtf.format(Math.round(seg / 86400), 'day');
}

// ---------- Fechas de la agenda (zona de la clínica) ----------

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

/** Fecha ("YYYY-MM-DD") y minutos desde medianoche de un instante, en hora de Guatemala. */
export function partesLocales(iso: string | Date): { fecha: string; minutos: number } {
  const p = partes(new Date(iso), { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return { fecha: `${p['year']}-${p['month']}-${p['day']}`, minutos: Number(p['hour']) * 60 + Number(p['minute']) };
}

const aUtc = (fecha: string, minutos = 0): number => {
  const [y, m, d] = fecha.split('-').map(Number);
  return Date.UTC(y, m - 1, d, 0, minutos);
};

/** "2026-12-10" + 15:00 (900 min) en Guatemala → instante ISO UTC. No supone un desfase fijo: lo corrige con la zona. */
export function instanteLocal(fecha: string, minutos: number): string {
  const objetivo = aUtc(fecha, minutos);
  let t = objetivo;
  for (let i = 0; i < 2; i++) {
    const p = partesLocales(new Date(t));
    t += objetivo - aUtc(p.fecha, p.minutos);
  }
  return new Date(t).toISOString();
}

/** Suma (o resta) días a una fecha "YYYY-MM-DD". */
export function sumarDias(fecha: string, dias: number): string {
  return new Date(aUtc(fecha) + dias * 86_400_000).toISOString().slice(0, 10);
}

/** Días entre dos fechas "YYYY-MM-DD" (hasta − desde). */
export function diasEntre(desde: string, hasta: string): number {
  return Math.round((aUtc(hasta) - aUtc(desde)) / 86_400_000);
}

/** "2026-12-24" → "24/12/2026". */
export function fechaDeIsoLocal(fecha: string): string {
  const [y, m, d] = fecha.split('-');
  return `${d}/${m}/${y}`;
}

/** "jueves 10/12/2026" a partir de una fecha local "YYYY-MM-DD". */
export function fechaConDia(fecha: string): string {
  return `${DIAS[new Date(aUtc(fecha)).getUTCDay()]} ${fechaDeIsoLocal(fecha)}`;
}

/** Hoy en Guatemala como "YYYY-MM-DD". */
export function hoyLocal(ahora = new Date()): string {
  return partesLocales(ahora).fecha;
}

