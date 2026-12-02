import { detalleDe, EVENTOS } from './bitacora';

describe('bitácora: textos', () => {
  it('traduce solo motivos conocidos y nunca vuelca el JSON', () => {
    expect(detalleDe({ motivo: 'PASSWORD_INCORRECTA' })).toBe('Contraseña incorrecta');
    expect(detalleDe({ motivo: 'PASSWORD_TEMPORAL_VENCIDA' })).toBe('Contraseña temporal vencida');
    expect(detalleDe({ motivo: 'DESCONOCIDO', correo: 'x@y.z' })).toBe('');
    expect(detalleDe({ campos: ['nombre'] })).toBe('');
    expect(detalleDe(null)).toBe('');
    expect(detalleDe('texto')).toBe('');
  });
  it('los eventos sospechosos van resaltados', () => {
    for (const a of ['CUENTA_BLOQUEADA', 'MFA_CODIGO_RECUPERACION_USADO', 'REFRESH_REUTILIZADO', 'ACCESO_DENEGADO']) {
      expect(EVENTOS[a].alerta).toBe(true);
    }
    expect(EVENTOS['LOGIN_EXITOSO'].alerta).toBeUndefined();
  });
});
