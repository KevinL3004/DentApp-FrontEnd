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
