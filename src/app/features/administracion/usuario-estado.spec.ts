import { UsuarioDto } from '../../core/usuarios/usuarios.models';
import { chipsDe } from './usuario-estado';

const base: UsuarioDto = {
  id: '1', nombre: 'Ana', correo: 'a@b.co', rol: 'ASISTENTE', colegiado: null, mfaActivo: true, activo: true,
  bloqueado: false, bloqueadoHasta: null, debeCambiarPassword: false, passwordTemporalExpiraEn: null, creadoEn: '2026-12-01T00:00:00Z', version: 1,
};
const textos = (u: UsuarioDto, ahora?: Date) => chipsDe(u, ahora).map((c) => c.texto);

describe('chipsDe', () => {
  it('desactivado: solo el chip neutro', () => {
    expect(textos({ ...base, activo: false, bloqueado: true })).toEqual(['Desactivado']);
  });
  it('activo con MFA', () => {
    expect(textos(base)).toEqual(['Activo', 'MFA activo']);
  });
  it('MFA pendiente en advertencia', () => {
    const c = chipsDe({ ...base, mfaActivo: false });
    expect(c[1]).toMatchObject({ texto: 'MFA pendiente', clase: 'chip--alerta' });
  });
  it('bloqueado sin y con bloqueadoHasta (el backend puede no enviarlo)', () => {
    expect(textos({ ...base, bloqueado: true })[0]).toBe('Bloqueado');
    expect(textos({ ...base, bloqueado: true, bloqueadoHasta: '2026-12-02T16:45:00Z' })[0]).toBe('Bloqueado hasta 10:45');
  });
  it('contraseña temporal: vigente, vencida, o sin fecha', () => {
    const ahora = new Date('2026-12-05T00:00:00Z');
    expect(textos({ ...base, debeCambiarPassword: true }, ahora)[2]).toBe('Contraseña temporal');
    expect(textos({ ...base, debeCambiarPassword: true, passwordTemporalExpiraEn: '2026-12-06T00:00:00Z' }, ahora)[2]).toBe('Contraseña temporal');
    expect(textos({ ...base, debeCambiarPassword: true, passwordTemporalExpiraEn: '2026-12-04T00:00:00Z' }, ahora)[2]).toBe('Contraseña temporal vencida');
  });
  it('nunca más de 3 chips', () => {
    expect(chipsDe({ ...base, bloqueado: true, mfaActivo: false, debeCambiarPassword: true }).length).toBe(3);
  });
});
