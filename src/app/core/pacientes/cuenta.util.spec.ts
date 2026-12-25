import { conceptoMovimiento, instantePago, restaAlSaldo, textoEstadoMovimiento, validarAbono, validarComprobante } from './cuenta.util';

const ok = { monto: '100.00', fecha: '2026-12-24', medio: 'EFECTIVO' as const, referencia: '' };

describe('validarAbono', () => {
  it('abono válido en efectivo sin referencia', () => {
    expect(validarAbono(ok, '2026-12-24')).toEqual({});
  });
  it('la asistente puede registrar cualquier monto hasta el tope de Q 20,000 por pago', () => {
    expect(validarAbono({ ...ok, monto: '20000.00' }, '2026-12-24')).toEqual({});
    expect(validarAbono({ ...ok, monto: '20000.01' }, '2026-12-24').monto).toContain('20,000.00');
  });
  it('monto vacío, cero o negativo', () => {
    expect(validarAbono({ ...ok, monto: '' }, '2026-12-24').monto).toBe('Ingresa un monto mayor que cero.');
    expect(validarAbono({ ...ok, monto: '0.00' }, '2026-12-24').monto).toBe('Ingresa un monto mayor que cero.');
    expect(validarAbono({ ...ok, monto: '-5' }, '2026-12-24').monto).toBeTruthy();
  });
  it('fecha futura o de hace más de 60 días', () => {
    expect(validarAbono({ ...ok, fecha: '2026-12-25' }, '2026-12-24').fecha).toContain('futura');
    expect(validarAbono({ ...ok, fecha: '2026-10-01' }, '2026-12-24').fecha).toContain('60 días');
    expect(validarAbono({ ...ok, fecha: '' }, '2026-12-24').fecha).toBeTruthy();
  });
  it('la referencia es obligatoria salvo efectivo y máximo 60', () => {
    expect(validarAbono({ ...ok, medio: 'TRANSFERENCIA' }, '2026-12-24').referencia).toBeTruthy();
    expect(validarAbono({ ...ok, medio: 'TARJETA', referencia: 'A1' }, '2026-12-24')).toEqual({});
    expect(validarAbono({ ...ok, medio: 'DEPOSITO', referencia: 'x'.repeat(61) }, '2026-12-24').referencia).toContain('60');
  });
});

describe('instantePago', () => {
  it('hoy usa el instante actual; otro día, mediodía de Guatemala (UTC−6)', () => {
    const ahora = new Date('2026-12-24T15:30:00.000Z');
    expect(instantePago('2026-12-24', '2026-12-24', ahora)).toBe(ahora.toISOString());
    expect(instantePago('2026-12-20', '2026-12-24', ahora)).toBe('2026-12-20T18:00:00.000Z');
  });
});

describe('movimientos', () => {
  it('conceptos y estados en español; claves desconocidas tal cual', () => {
    expect(conceptoMovimiento({ tipo: 'CARGO', cargoTipo: 'TRATAMIENTO' })).toBe('Cargo · Tratamiento');
    expect(conceptoMovimiento({ tipo: 'ABONO' })).toBe('Abono a cuenta');
    expect(conceptoMovimiento({ tipo: 'PAGO', cargoTipo: 'CANCELACION' })).toBe('Pago · Cobro por cancelación');
    expect(conceptoMovimiento({ tipo: 'CARGO', cargoTipo: 'NUEVO' })).toBe('Cargo · NUEVO');
    expect(textoEstadoMovimiento('APLICADO_COMO_ABONO')).toBe('Aplicado como abono');
    expect(textoEstadoMovimiento('RARO')).toBe('RARO');
  });
  it('pagos y abonos restan', () => {
    expect(restaAlSaldo({ tipo: 'CARGO' })).toBe(false);
    expect(restaAlSaldo({ tipo: 'PAGO' })).toBe(true);
    expect(restaAlSaldo({ tipo: 'ABONO' })).toBe(true);
  });
});

describe('validarComprobante', () => {
  it('solo JPG/PNG de hasta 5 MB', () => {
    expect(validarComprobante({ type: 'image/png', size: 100 })).toBe('');
    expect(validarComprobante({ type: 'application/pdf', size: 100 })).toBe('Usa una imagen JPG o PNG.');
    expect(validarComprobante({ type: 'image/jpeg', size: 5 * 1024 * 1024 + 1 })).toBe('La imagen supera 5 MB.');
    expect(validarComprobante({ type: 'image/jpeg', size: 0 })).toBeTruthy();
  });
});
