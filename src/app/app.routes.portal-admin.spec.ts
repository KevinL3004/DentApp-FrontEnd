import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, CanActivateFn, Route, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { AuthService } from './core/auth/auth.service';
import { routes } from './app.routes';

/** Ejecuta los guards reales de las rutas de /portal-admin con cada rol (sin cargar componentes). */
describe('rutas de /portal-admin/*', () => {
  const usuario = signal<{ rol: string; debeCambiarPassword: boolean } | null>(null);
  const auth = { iniciar: vi.fn().mockResolvedValue('ok'), usuario, codigosPendientes: signal(null), autenticado: () => true };

  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: auth }] }));

  const raiz = routes.find((r) => r.path === '')!;
  const portal = raiz.children!.find((r) => r.path === 'portal-admin')!;
  const hija = (path: string): Route => portal.children!.find((r) => r.path === path)!;

  async function acceso(ruta: Route, rol: string): Promise<true | string> {
    usuario.set({ rol, debeCambiarPassword: false });
    for (const guard of (ruta.canActivate ?? []) as CanActivateFn[]) {
      const r = await TestBed.runInInjectionContext(() => guard({} as ActivatedRouteSnapshot, { url: '/portal-admin' } as RouterStateSnapshot));
      if (r instanceof UrlTree) return TestBed.inject(Router).serializeUrl(r);
      if (r === false) return 'bloqueado';
    }
    return true;
  }

  it('declara las rutas del módulo y / redirige a solicitudes', () => {
    expect(portal.children!.map((r) => r.path)).toEqual(['', 'solicitudes', 'solicitudes/:id', 'comprobantes', 'solicitudes-borrado', 'configuracion']);
    expect(hija('').redirectTo).toBe('solicitudes');
  });

  it.each(['solicitudes', 'solicitudes/:id', 'comprobantes'])('%s: la lectura está abierta a todo el personal', async (path) => {
    for (const rol of ['DOCTOR', 'ASISTENTE_ENCARGADA', 'ASISTENTE']) expect(await acceso(hija(path), rol)).toBe(true);
  });

  it.each(['solicitudes-borrado', 'configuracion'])('%s: la ASISTENTE va a /sin-acceso (guard de gestores)', async (path) => {
    expect(hija(path).canActivate?.length).toBeGreaterThan(0);
    expect(await acceso(hija(path), 'ASISTENTE')).toBe('/sin-acceso');
  });

  it.each(['solicitudes-borrado', 'configuracion'])('%s: DOCTOR y ENCARGADA sí pasan', async (path) => {
    expect(await acceso(hija(path), 'DOCTOR')).toBe(true);
    expect(await acceso(hija(path), 'ASISTENTE_ENCARGADA')).toBe(true);
  });

  it('configuracion protege la salida con cambios sin guardar', () => {
    expect(hija('configuracion').canDeactivate?.length).toBeGreaterThan(0);
  });
});
