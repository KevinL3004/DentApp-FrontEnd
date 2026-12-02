import { rutaInternaSegura } from './ruta-segura';

describe('rutaInternaSegura', () => {
  it('acepta rutas internas conocidas', () => {
    for (const r of ['/', '/cuenta', '/cuenta/sesiones', '/administracion/usuarios', '/administracion/usuarios/abc-123/editar']) {
      expect(rutaInternaSegura(r)).toBe(r);
    }
  });
  it('rechaza redirecciones abiertas y rutas desconocidas', () => {
    for (const r of ['//evil.com', 'https://evil.com', '/\\evil.com', 'javascript:alert(1)', '/otra', '/cuenta?x=1', '/cuenta/../x:', null, undefined, 5]) {
      expect(rutaInternaSegura(r)).toBeNull();
    }
  });
});
