import { accionesPago, clavesMovimientos, conceptoMovimiento, hayAccionesPago, instantePago, restaAlSaldo, textoEstadoMovimiento, textoEstadoMostrado, urlComprobanteSegura, validarAbono, validarComprobante } from './cuenta.util';
import { permisosPlan } from './plan.util';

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
  it('un cargo PENDIENTE cubierto por completo con abono se muestra «Cubierto»; si es parcial o no hay cobertura sigue «Pendiente»', () => {
    const cargo = (extra: object = {}) => ({ tipo: 'CARGO' as const, estado: 'PENDIENTE', monto: '200.00', ...extra });
    expect(textoEstadoMostrado(cargo({ cubiertoPorAbono: '200.00' }))).toBe('Cubierto');
    expect(textoEstadoMostrado(cargo({ cubiertoPorAbono: '250.00' }))).toBe('Cubierto');
    expect(textoEstadoMostrado(cargo({ cubiertoPorAbono: '50.00' }))).toBe('Pendiente');
    expect(textoEstadoMostrado(cargo())).toBe('Pendiente');
    expect(textoEstadoMostrado(cargo({ cubiertoPorAbono: 'raro' }))).toBe('Pendiente');
    // cobertura nula, monto en cero o decimales inválidos: nunca «Cubierto»
    expect(textoEstadoMostrado(cargo({ cubiertoPorAbono: '0.00' }))).toBe('Pendiente');
    expect(textoEstadoMostrado(cargo({ monto: '0.00', cubiertoPorAbono: '0.00' }))).toBe('Pendiente');
    expect(textoEstadoMostrado(cargo({ monto: '0.00', cubiertoPorAbono: '50.00' }))).toBe('Pendiente');
    expect(textoEstadoMostrado(cargo({ cubiertoPorAbono: '199.995' }))).toBe('Pendiente');
    expect(textoEstadoMostrado(cargo({ cubiertoPorAbono: 'abc' }))).toBe('Pendiente');
    expect(textoEstadoMostrado(cargo({ monto: 'abc', cubiertoPorAbono: '200.00' }))).toBe('Pendiente');
    // solo cambia PENDIENTE: el resto de estados mantiene su texto
    expect(textoEstadoMostrado(cargo({ estado: 'PAGADO', cubiertoPorAbono: '200.00' }))).toBe('Pagado');
    expect(textoEstadoMostrado({ tipo: 'PAGO', estado: 'VIGENTE', monto: '200.00', cubiertoPorAbono: '200.00' })).toBe('Vigente');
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

describe('accionesPago (por rol y estado de la fila)', () => {
  const sinComprobante = { tipo: 'ABONO' as const, estado: 'VIGENTE', pagoId: 'pg1', pagoVersion: 3, tieneComprobante: false };
  const conComprobante = { ...sinComprobante, tieneComprobante: true, comprobanteArchivoId: 'a1' };
  const anulado = { ...conComprobante, estado: 'ANULADO' };

  it('ASISTENTE: adjunta si no hay comprobante, ve el que existe, pero no reemplaza ni anula', () => {
    const p = permisosPlan('ASISTENTE');
    expect(accionesPago(sinComprobante, p)).toEqual({ pagoId: 'pg1', ver: false, adjuntar: true, reemplazar: false, anular: false });
    expect(accionesPago(conComprobante, p)).toEqual({ pagoId: 'pg1', ver: true, adjuntar: false, reemplazar: false, anular: false });
  });

  it('DOCTOR y ENCARGADA: adjuntan, reemplazan y anulan', () => {
    for (const rol of ['DOCTOR', 'ASISTENTE_ENCARGADA'] as const) {
      const p = permisosPlan(rol);
      expect(accionesPago(sinComprobante, p)).toEqual({ pagoId: 'pg1', ver: false, adjuntar: true, reemplazar: false, anular: true });
      expect(accionesPago(conComprobante, p)).toEqual({ pagoId: 'pg1', ver: true, adjuntar: false, reemplazar: true, anular: true });
    }
  });

  it('un pago anulado solo permite ver el comprobante (evidencia): no adjunta, reemplaza ni anula', () => {
    expect(accionesPago(anulado, permisosPlan('DOCTOR'))).toEqual({ pagoId: 'pg1', ver: true, adjuntar: false, reemplazar: false, anular: false });
    expect(accionesPago({ ...sinComprobante, estado: 'ANULADO' }, permisosPlan('DOCTOR'))).toMatchObject({ adjuntar: false, anular: false });
  });

  it('las filas de cargo o sin pagoId no tienen acciones; sin pagoVersion no se anula; sin id de archivo no se ve', () => {
    const p = permisosPlan('DOCTOR');
    expect(hayAccionesPago(accionesPago({ tipo: 'CARGO', estado: 'PENDIENTE' }, p))).toBe(false);
    expect(hayAccionesPago(accionesPago({ tipo: 'PAGO', estado: 'VIGENTE' }, p))).toBe(false);
    expect(accionesPago({ ...sinComprobante, pagoVersion: undefined }, p).anular).toBe(false);
    expect(accionesPago({ ...sinComprobante, tieneComprobante: true }, p).ver).toBe(false);
  });

  it('sin rol no hay acciones de escritura', () => {
    expect(accionesPago(sinComprobante, permisosPlan(undefined))).toMatchObject({ reemplazar: false, anular: false });
  });
});

describe('clavesMovimientos (track estable)', () => {
  it('los pagos usan su id; los cargos, su contenido más un contador para los idénticos', () => {
    const c = { fecha: '2027-01-05T15:00:00.000Z', tipo: 'CARGO' as const, cargoTipo: 'TRATAMIENTO' };
    const claves = clavesMovimientos([c, c, { ...c, tipo: 'PAGO', pagoId: 'pg1' }]);
    expect(claves[0]).not.toBe(claves[1]);
    expect(claves[2]).toBe('pago:pg1');
    expect(new Set(claves).size).toBe(3);
  });
  it('no cambia si se agrega otra fila distinta antes', () => {
    const c = { fecha: '2027-01-05T15:00:00.000Z', tipo: 'CARGO' as const, cargoTipo: 'TRATAMIENTO' };
    const otro = { fecha: '2027-01-01T15:00:00.000Z', tipo: 'CARGO' as const, cargoTipo: 'ANTICIPO' };
    expect(clavesMovimientos([otro, c])[1]).toBe(clavesMovimientos([c])[0]);
  });
});

describe('urlComprobanteSegura', () => {
  it('solo https (o http en localhost)', () => {
    expect(urlComprobanteSegura('https://r2.test/x?firma=1')).toBe('https://r2.test/x?firma=1');
    expect(urlComprobanteSegura('http://localhost:9000/x')).toBe('http://localhost:9000/x');
    expect(urlComprobanteSegura('http://r2.test/x')).toBeNull();
    expect(urlComprobanteSegura('javascript:alert(1)')).toBeNull();
    expect(urlComprobanteSegura('data:text/html,hola')).toBeNull();
    expect(urlComprobanteSegura('no es url')).toBeNull();
    expect(urlComprobanteSegura(undefined)).toBeNull();
  });
  it('en producción (permitirLocal = false) http://localhost tampoco se abre, https sí', () => {
    expect(urlComprobanteSegura('http://localhost:9000/x', false)).toBeNull();
    expect(urlComprobanteSegura('http://127.0.0.1/x', false)).toBeNull();
    expect(urlComprobanteSegura('https://almacen.test/x', false)).toBe('https://almacen.test/x');
  });
  it('por defecto sigue isDevMode(): las pruebas corren en modo desarrollo', () => {
    expect(urlComprobanteSegura('http://localhost:9000/x')).toBe('http://localhost:9000/x');
  });
});
