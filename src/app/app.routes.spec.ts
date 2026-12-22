import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, CanActivateFn, Route, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { AuthService } from './core/auth/auth.service';
import { routes } from './app.routes';

/**
 * Las rutas de la agenda cuelgan de `administracion`, protegida por `rolGuard(DOCTOR, ENCARGADA)`.
 * Se ejecutan los guards reales de la cadena de rutas con cada rol (sin cargar componentes).
 */
describe('rutas de /administracion/agenda/*', () => {
  const usuario = signal<{ rol: string; debeCambiarPassword: boolean } | null>(null);
  const auth = { iniciar: vi.fn().mockResolvedValue('ok'), usuario, codigosPendientes: signal(null), autenticado: () => true };

  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: auth }] }));

  const raiz = routes.find((r) => r.path === '')!;
  const admin = raiz.children!.find((r) => r.path === 'administracion')!;
  const agenda = admin.children!.find((r) => r.path === 'agenda')!;

  /** Corre los canActivate de una ruta con el rol dado; devuelve `true` o la URL a la que redirige. */
  async function acceso(ruta: Route, rol: string): Promise<true | string> {
    usuario.set({ rol, debeCambiarPassword: false });
    for (const guard of (ruta.canActivate ?? []) as CanActivateFn[]) {
      const r = await TestBed.runInInjectionContext(() => guard({} as ActivatedRouteSnapshot, { url: '/administracion/agenda' } as RouterStateSnapshot));
      if (r instanceof UrlTree) return TestBed.inject(Router).serializeUrl(r);
      if (r === false) return 'bloqueado';
    }
    return true;
  }

  it('las seis pestañas existen bajo `administracion` (con su guard de rol) y /agenda redirige a Horario', () => {
    expect(admin.canActivate?.length).toBeGreaterThan(0);
    const hijas = agenda.children!.map((r) => r.path);
    expect(hijas).toEqual(['', 'horario', 'doctores', 'bloqueos', 'sillones', 'montos', 'catalogos', 'google']);
    expect(agenda.children![0].redirectTo).toBe('horario');
  });

  it('ASISTENTE no pasa el guard de `administracion` (donde cuelga toda la agenda): va a /sin-acceso', async () => {
    expect(await acceso(admin, 'ASISTENTE')).toBe('/sin-acceso');
  });

  it.each(['DOCTOR', 'ASISTENTE_ENCARGADA'])('%s sí pasa', async (rol) => {
    expect(await acceso(admin, rol)).toBe(true);
  });

  it('ninguna pestaña de la agenda debilita la protección: ningún hijo de agenda quita el guard del padre', () => {
    // Un `canActivate` propio solo añade restricciones; aquí además se fija que ninguna pestaña declara `canMatch` ni `data` de acceso libre.
    for (const hija of agenda.children!) {
      expect(hija.canMatch).toBeUndefined();
      expect(hija.data).toBeUndefined();
    }
  });
});
