import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { codigosGuard, mfaGuard, rolGuard, sesionGuard, soloConPasswordTemporalGuard, soloVisitanteGuard } from './auth.guards';
import { AuthService } from './auth.service';

describe('guards de autenticación', () => {
  const usuario = signal<{ rol: string; debeCambiarPassword: boolean } | null>(null);
  const codigos = signal<unknown>(null);
  const mfa = signal<{ paso: string } | null>(null);
  const auth = {
    iniciar: vi.fn(),
    usuario,
    codigosPendientes: codigos,
    mfa,
    autenticado: () => usuario() !== null,
    destinoPostLogin: vi.fn(() => '/'),
    fijarVolver: vi.fn(),
  };

  beforeEach(() => {
    usuario.set(null);
    codigos.set(null);
    mfa.set(null);
    auth.iniciar.mockReset();
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: auth }] });
  });

  const run = (guard: (r: ActivatedRouteSnapshot, s: RouterStateSnapshot) => unknown, url = '/', query = '') =>
    TestBed.runInInjectionContext(() =>
      guard({ queryParamMap: new URLSearchParams(query) as unknown as ActivatedRouteSnapshot['queryParamMap'] } as ActivatedRouteSnapshot, { url } as RouterStateSnapshot),
    ) as Promise<boolean | UrlTree> | boolean | UrlTree;
  const url = (r: unknown) => (r as UrlTree).toString();

  describe('sesionGuard', () => {
    it('sin sesión va a login conservando la ruta pedida', async () => {
      auth.iniciar.mockResolvedValue('sin-sesion');
      expect(url(await run(sesionGuard as never, '/administracion/usuarios'))).toBe('/iniciar-sesion?volver=%2Fadministracion%2Fusuarios');
    });
    it('no conserva rutas desconocidas ni la raíz', async () => {
      auth.iniciar.mockResolvedValue('sin-sesion');
      expect(url(await run(sesionGuard as never, '/'))).toBe('/iniciar-sesion');
      expect(url(await run(sesionGuard as never, '//evil.com'))).toBe('/iniciar-sesion');
    });
    it('error de red va a la pantalla de reintento, no a login', async () => {
      auth.iniciar.mockResolvedValue('error');
      expect(url(await run(sesionGuard as never, '/cuenta'))).toBe('/sin-conexion?volver=%2Fcuenta');
    });
    it('con códigos de recuperación pendientes, solo permite esa pantalla', async () => {
      auth.iniciar.mockResolvedValue('ok');
      usuario.set({ rol: 'DOCTOR', debeCambiarPassword: false });
      codigos.set({ codigos: ['x'] });
      expect(url(await run(sesionGuard as never, '/cuenta'))).toBe('/mfa/codigos-recuperacion');
    });
    it('con contraseña temporal solo permite el cambio obligatorio', async () => {
      auth.iniciar.mockResolvedValue('ok');
      usuario.set({ rol: 'DOCTOR', debeCambiarPassword: true });
      expect(url(await run(sesionGuard as never, '/administracion/usuarios'))).toBe('/cambiar-password-temporal');
      expect(await run(sesionGuard as never, '/cambiar-password-temporal')).toBe(true);
    });
    it('sesión normal pasa', async () => {
      auth.iniciar.mockResolvedValue('ok');
      usuario.set({ rol: 'ASISTENTE', debeCambiarPassword: false });
      expect(await run(sesionGuard as never, '/cuenta')).toBe(true);
    });
  });

  describe('soloVisitanteGuard', () => {
    it('sin sesión deja ver el login y recuerda ?volver válido', async () => {
      auth.iniciar.mockResolvedValue('sin-sesion');
      expect(await run(soloVisitanteGuard as never, '/iniciar-sesion', 'volver=/cuenta')).toBe(true);
      expect(auth.fijarVolver).toHaveBeenCalledWith('/cuenta');
    });
    it('con sesión restaurada salta al destino', async () => {
      auth.iniciar.mockResolvedValue('ok');
      expect(url(await run(soloVisitanteGuard as never))).toBe('/');
    });
  });

  it('mfaGuard exige el paso correcto en memoria', () => {
    expect(url(run(mfaGuard('VERIFICAR') as never))).toBe('/iniciar-sesion');
    mfa.set({ paso: 'CONFIGURAR' });
    expect(url(run(mfaGuard('VERIFICAR') as never))).toBe('/iniciar-sesion');
    expect(run(mfaGuard('CONFIGURAR') as never)).toBe(true);
  });

  it('codigosGuard solo deja entrar con códigos pendientes', () => {
    usuario.set({ rol: 'DOCTOR', debeCambiarPassword: false });
    expect(url(run(codigosGuard as never))).toBe('/');
    codigos.set({ codigos: [] });
    expect(run(codigosGuard as never)).toBe(true);
  });

  it('soloConPasswordTemporalGuard', async () => {
    auth.iniciar.mockResolvedValue('ok');
    usuario.set({ rol: 'DOCTOR', debeCambiarPassword: false });
    expect(url(await run(soloConPasswordTemporalGuard as never))).toBe('/');
    usuario.set({ rol: 'DOCTOR', debeCambiarPassword: true });
    expect(await run(soloConPasswordTemporalGuard as never)).toBe(true);
  });

  describe('rolGuard', () => {
    it('deja pasar al rol permitido y manda a "sin acceso" al resto', async () => {
      auth.iniciar.mockResolvedValue('ok');
      usuario.set({ rol: 'ASISTENTE_ENCARGADA', debeCambiarPassword: false });
      expect(await run(rolGuard('DOCTOR', 'ASISTENTE_ENCARGADA') as never)).toBe(true);
      expect(url(await run(rolGuard('DOCTOR') as never))).toBe('/sin-acceso');
      usuario.set({ rol: 'ASISTENTE', debeCambiarPassword: false });
      expect(url(await run(rolGuard('DOCTOR', 'ASISTENTE_ENCARGADA') as never))).toBe('/sin-acceso');
    });
  });
});
