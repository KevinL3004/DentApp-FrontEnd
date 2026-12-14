const NBSP = '\u00A0';
/** Hasta 8 dígitos enteros (spec AG-81: "El monto es demasiado grande."). */
const MAX_ENTEROS = 8;

export type ErrorMonto = 'VACIO' | 'FORMATO' | 'NEGATIVO' | 'GRANDE';
export type ResultadoMonto = { ok: true; centavos: number } | { ok: false; error: ErrorMonto };

/** Texto escrito por la persona ("200", "200.5", "1234.50") → centavos enteros. Nunca usa flotantes. */
export function parsearMonto(texto: string): ResultadoMonto {
  const t = texto.trim();
  if (t === '') return { ok: false, error: 'VACIO' };
  if (t.startsWith('-')) return /^-\d+(\.\d{1,2})?$/.test(t) ? { ok: false, error: 'NEGATIVO' } : { ok: false, error: 'FORMATO' };
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(t);
  if (!m) return { ok: false, error: 'FORMATO' };
  const enteros = m[1].replace(/^0+(?=\d)/, '');
  if (enteros.length > MAX_ENTEROS) return { ok: false, error: 'GRANDE' };
  return { ok: true, centavos: Number(enteros) * 100 + Number((m[2] ?? '').padEnd(2, '0') || '0') };
}

/** Centavos → "200.00" (formato del API y de los campos). */
export function centavosATexto(centavos: number): string {
  const e = Math.floor(centavos / 100);
  return `${e}.${String(centavos % 100).padStart(2, '0')}`;
}

/** Centavos → "Q 1,234.50" (con espacio duro tras la Q). */
export function formatoQuetzales(centavos: number): string {
  const e = Math.floor(centavos / 100).toLocaleString('en-US');
  return `Q${NBSP}${e}.${String(centavos % 100).padStart(2, '0')}`;
}

/** Da formato de 2 decimales a lo escrito ("200" → "200.00"); si no es válido lo deja igual. */
export function normalizarMonto(texto: string): string {
  const r = parsearMonto(texto);
  return r.ok ? centavosATexto(r.centavos) : texto;
}

/** Monto del API ("200.00") → centavos; `null` si no tiene el formato esperado. */
export function centavosDeApi(valor: string): number | null {
  const r = parsearMonto(valor);
  return r.ok ? r.centavos : null;
}

export const TEXTO_ERROR_MONTO: Record<ErrorMonto, string> = {
  VACIO: 'Escribe un monto. Si no quieres cobrar, escribe 0.00.',
  FORMATO: 'Usa solo números con hasta 2 decimales, por ejemplo 200.00.',
  NEGATIVO: 'El monto no puede ser negativo.',
  GRANDE: 'El monto es demasiado grande.',
};
