import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { portalContextoGuard, portalSesionGuard, portalSoloTemporalGuard, portalVisitanteGuard } from './portal.guards';
import { PortalSesionService } from './portal-sesion.service';

describe('guards del portal', () => {
  const debeCambiar = signal(false);
  const enlaceId = signal<string | null>(null);
  const sesion = { iniciar: vi.fn(), debeCambiarPassword: debeCambiar, enlaceId };
  let router: Router;

  beforeEach(() => {
    debeCambiar.set(false);
    enlaceId.set(null);
    sesion.iniciar.mockReset();
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: PortalSesionService, useValue: sesion }] });
    router = TestBed.inject(Router);
  });

  const ejecutar = (guard: typeof portalSesionGuard, url = '/portal/citas') =>
    TestBed.runInInjectionContext(() => guard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot)) as Promise<boolean | UrlTree>;
  const destino = (r: boolean | UrlTree) => (r instanceof UrlTree ? router.serializeUrl(r) : r);

  it('sesión: sin sesión va a entrar, sin red a sin-conexion, con sesión pasa', async () => {
    sesion.iniciar.mockResolvedValueOnce('sin-sesion');
    expect(destino(await ejecutar(portalSesionGuard))).toBe('/portal/entrar');
    sesion.iniciar.mockResolvedValueOnce('error');
    expect(destino(await ejecutar(portalSesionGuard))).toBe('/portal/sin-conexion');
    sesion.iniciar.mockResolvedValueOnce('ok');
    expect(await ejecutar(portalSesionGuard)).toBe(true);
  });

  it('con contraseña temporal solo se permite el cambio obligatorio', async () => {
    debeCambiar.set(true);
    sesion.iniciar.mockResolvedValue('ok');
    expect(destino(await ejecutar(portalSesionGuard, '/portal/citas'))).toBe('/portal/cambiar-password');
    expect(await ejecutar(portalSesionGuard, '/portal/cambiar-password')).toBe(true);
  });

  it('visitante: con sesión salta al inicio (o al cambio si es temporal); sin sesión o con red caída deja ver el login', async () => {
    sesion.iniciar.mockResolvedValueOnce('ok');
    expect(destino(await ejecutar(portalVisitanteGuard))).toBe('/portal');
    debeCambiar.set(true);
    sesion.iniciar.mockResolvedValueOnce('ok');
    expect(destino(await ejecutar(portalVisitanteGuard))).toBe('/portal/cambiar-password');
    sesion.iniciar.mockResolvedValueOnce('sin-sesion');
    expect(await ejecutar(portalVisitanteGuard)).toBe(true);
    sesion.iniciar.mockResolvedValueOnce('error');
    expect(await ejecutar(portalVisitanteGuard)).toBe(true);
  });

  it('solo-temporal: sin contraseña temporal vuelve al inicio', async () => {
    sesion.iniciar.mockResolvedValue('ok');
    expect(destino(await ejecutar(portalSoloTemporalGuard))).toBe('/portal');
    debeCambiar.set(true);
    expect(await ejecutar(portalSoloTemporalGuard)).toBe(true);
  });

  it('contexto: sin paciente/clínica elegidos vuelve al inicio (selector)', async () => {
    sesion.iniciar.mockResolvedValue('ok');
    expect(destino(await ejecutar(portalContextoGuard))).toBe('/portal');
    enlaceId.set('e1');
    expect(await ejecutar(portalContextoGuard)).toBe(true);
  });
});
