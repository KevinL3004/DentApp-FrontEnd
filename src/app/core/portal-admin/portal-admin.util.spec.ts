import { celularOcho, dpiTrece, fechaNacimientoTexto, permisosPortalAdmin, sinAtender72h, textoCoincidePor, fechaHora12 } from './portal-admin.util';

describe('permisosPortalAdmin', () => {
  it('DOCTOR y ENCARGADA resuelven accesos y configuran; la ASISTENTE solo lee', () => {
    expect(permisosPortalAdmin('DOCTOR')).toEqual({ resolverAccesos: true, configurar: true, verActividadInusual: true });
    expect(permisosPortalAdmin('ASISTENTE_ENCARGADA')).toEqual({ resolverAccesos: true, configurar: true, verActividadInusual: false });
    expect(permisosPortalAdmin('ASISTENTE')).toEqual({ resolverAccesos: false, configurar: false, verActividadInusual: false });
    expect(permisosPortalAdmin(undefined).resolverAccesos).toBe(false);
  });
});

describe('utilidades de la administración del portal', () => {
  it('«Sin atender más de 72 h» solo aplica a pendientes y con más de 72 h', () => {
    const ahora = Date.parse('2027-01-10T12:00:00Z');
    expect(sinAtender72h({ estado: 'PENDIENTE', creadoEn: '2027-01-07T11:59:00Z' }, ahora)).toBe(true);
    expect(sinAtender72h({ estado: 'PENDIENTE', creadoEn: '2027-01-07T12:00:00Z' }, ahora)).toBe(false);
    expect(sinAtender72h({ estado: 'APROBADA', creadoEn: '2026-12-01T00:00:00Z' }, ahora)).toBe(false);
  });

  it('celular y DPI: aceptan separadores y rechazan largos incorrectos', () => {
    expect(celularOcho('5555 1234')).toBe('55551234');
    expect(celularOcho('+502 5555-1234')).toBe('55551234');
    expect(celularOcho('555512')).toBeNull();
    expect(dpiTrece('2345 67890 0101')).toBe('2345678900101');
    expect(dpiTrece('123')).toBeNull();
  });

  it('textos: coincidencia por DPI/celular y fecha de nacimiento dd/mm/aaaa', () => {
    expect(textoCoincidePor('AMBOS')).toBe('DPI y celular');
    expect(textoCoincidePor('CELULAR')).toBe('Celular');
    expect(fechaNacimientoTexto('1990-05-01')).toBe('01/05/1990');
    expect(fechaNacimientoTexto(null)).toBe('No registrada');
  });

  it('fecha y hora de 12 h con a. m. / p. m. en la zona de la clínica', () => {
    expect(fechaHora12('2027-01-12T15:00:00.000Z')).toMatch(/^12\/01\/2027,\s9:00\sa\.\s?m\.$/);
    expect(fechaHora12('2027-01-12T21:30:00.000Z')).toMatch(/^12\/01\/2027,\s3:30\sp\.\s?m\.$/);
  });
});
