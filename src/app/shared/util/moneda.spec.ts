import { centavosATexto, centavosDeApi, formatoQuetzales, normalizarMonto, parsearMonto } from './moneda';

describe('moneda (quetzales en centavos, sin flotantes)', () => {
  it('formatea "Q 1,234.50" con espacio duro y siempre 2 decimales', () => {
    expect(formatoQuetzales(123450)).toBe('Q 1,234.50');
    expect(formatoQuetzales(0)).toBe('Q 0.00');
    expect(formatoQuetzales(20000)).toBe('Q 200.00');
    expect(formatoQuetzales(5)).toBe('Q 0.05');
  });

  it('convierte texto a centavos exactos (los casos que fallan con flotantes)', () => {
    expect(parsearMonto('0.10')).toEqual({ ok: true, centavos: 10 });
    expect(parsearMonto('1.15')).toEqual({ ok: true, centavos: 115 });
    expect(parsearMonto('19.99')).toEqual({ ok: true, centavos: 1999 });
    expect(parsearMonto('200')).toEqual({ ok: true, centavos: 20000 });
    expect(parsearMonto('200.5')).toEqual({ ok: true, centavos: 20050 });
    expect(parsearMonto(' 0.00 ')).toEqual({ ok: true, centavos: 0 });
    expect(parsearMonto('99999999.99')).toEqual({ ok: true, centavos: 9999999999 });
  });

  it('rechaza vacío, formato, negativos y montos enormes', () => {
    expect(parsearMonto('')).toEqual({ ok: false, error: 'VACIO' });
    expect(parsearMonto('  ')).toEqual({ ok: false, error: 'VACIO' });
    for (const malo of ['abc', '1.234', '1,234.50', '1.', '.5', '1e3', 'Q200', '20 0']) {
      expect(parsearMonto(malo)).toEqual({ ok: false, error: 'FORMATO' });
    }
    expect(parsearMonto('-5')).toEqual({ ok: false, error: 'NEGATIVO' });
    expect(parsearMonto('-0.50')).toEqual({ ok: false, error: 'NEGATIVO' });
    expect(parsearMonto('100000000')).toEqual({ ok: false, error: 'GRANDE' });
  });

  it('normaliza a 2 decimales y convierte centavos al texto del API', () => {
    expect(normalizarMonto('200')).toBe('200.00');
    expect(normalizarMonto('7.5')).toBe('7.50');
    expect(normalizarMonto('x')).toBe('x');
    expect(centavosATexto(123450)).toBe('1234.50');
    expect(centavosATexto(5)).toBe('0.05');
    expect(centavosDeApi('200.00')).toBe(20000);
    expect(centavosDeApi('raro')).toBeNull();
  });
});
