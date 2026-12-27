import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { Router, provideRouter } from '@angular/router';
import { PortalInactividadService } from '../../core/portal/portal-inactividad.service';
import { PortalNotificacionesService } from '../../core/portal/portal-notificaciones.service';
import { PortalSesionService } from '../../core/portal/portal-sesion.service';
import { clic, enlacePortal, esperar, sesionFalsa, texto } from '../../../testing/portal';
import { PortalLayout } from './portal-layout';

@Component({ template: '<h1>Pantalla</h1>' })
class Pantalla {}

describe('PortalLayout', () => {
  let sesion: ReturnType<typeof sesionFalsa>;
  const noLeidas = signal(0);
  const avisos = { noLeidas, lista: signal([]), refrescar: vi.fn().mockResolvedValue(undefined), limpiar: vi.fn() };
  const inactividad = { avisoVisible: signal(false), segundosRestantes: signal(120) };

  function crear(configurar: (s: ReturnType<typeof sesionFalsa>) => void = () => undefined): ComponentFixture<PortalLayout> {
    sesion = sesionFalsa();
    configurar(sesion);
    avisos.refrescar.mockClear();
    TestBed.configureTestingModule({
      imports: [PortalLayout],
      providers: [
        provideRouter([{ path: 'portal', component: Pantalla }, { path: 'portal/citas', component: Pantalla }]),
        { provide: PortalSesionService, useValue: sesion },
        { provide: PortalNotificacionesService, useValue: avisos },
        { provide: PortalInactividadService, useValue: inactividad },
      ],
    });
    const f = TestBed.createComponent(PortalLayout);
    f.detectChanges();
    return f;
  }

  it('el pie enlaza privacidad y términos en pestaña nueva, con y sin sesión', () => {
    for (const autenticado of [false, true]) {
      TestBed.resetTestingModule();
      const f = crear((s) => {
        s.autenticado.set(autenticado);
      });
      const pie = (f.nativeElement as HTMLElement).querySelector('footer')!;
      for (const ruta of ['/legal/privacidad', '/legal/terminos', '/legal/eliminar-cuenta']) {
        const a = pie.querySelector<HTMLAnchorElement>(`a[href="${ruta}"]`)!;
        expect(a.target).toBe('_blank');
        expect(a.rel).toBe('noopener noreferrer');
      }
    }
  });

  it('sin sesión: solo la marca y el contenido; ni navegación ni avisos ni «Cerrar sesión»', async () => {
    const f = crear((s) => {
      s.autenticado.set(false);
      s.enlaceActivo.set(null);
      s.enlaces.set([]);
    });
    await esperar(f, 1);
    expect(texto(f)).toContain('DentApp');
    expect((f.nativeElement as HTMLElement).querySelector('nav')).toBeNull();
    expect(texto(f)).not.toContain('Cerrar sesión');
    expect((f.nativeElement as HTMLElement).querySelector('main#contenido')).not.toBeNull();
  });

  it('con sesión: 4 destinos, clínica, «Llamar» y avisos con insignia accesible', async () => {
    noLeidas.set(2);
    const f = crear();
    await esperar(f, 1);
    const destinos = [...(f.nativeElement as HTMLElement).querySelectorAll('nav a')].map((a) => a.textContent?.trim());
    expect(destinos).toEqual(['Inicio', 'Citas', 'Mi información', 'Cuenta']);
    expect(texto(f)).toContain('Clínica Sonrisa');
    expect((f.nativeElement as HTMLElement).querySelector('a[href^="tel:"]')).not.toBeNull();
    expect(texto(f)).toContain('2 avisos nuevos');
    noLeidas.set(0);
  });

  it('contraseña temporal pendiente: sin navegación ni avisos (solo cerrar sesión)', async () => {
    const f = crear((s) => s.debeCambiarPassword.set(true));
    await esperar(f, 1);
    expect((f.nativeElement as HTMLElement).querySelector('nav')).toBeNull();
    expect(texto(f)).not.toContain('Avisos');
    expect(texto(f)).toContain('Cerrar sesión');
  });

  it('con varios pacientes o clínicas muestra el selector', async () => {
    const f = crear((s) => {
      s.enlaces.set([enlacePortal('e1'), enlacePortal('e2', { relacion: 'TUTOR', paciente: { nombres: 'Luis' } })]);
    });
    await esperar(f, 1);
    expect((f.nativeElement as HTMLElement).querySelector('mat-select')).not.toBeNull();
  });

  it('«Cerrar sesión» cierra la sesión del paciente', async () => {
    const f = crear();
    await esperar(f, 1);
    clic(f, 'Cerrar sesión');
    expect(sesion.cerrarSesion).toHaveBeenCalled();
  });

  it('sondea los avisos al tener sesión completa (y un fallo no rompe nada)', async () => {
    avisos.refrescar.mockRejectedValueOnce(new Error('404'));
    const f = crear();
    await esperar(f, 2);
    expect(avisos.refrescar).toHaveBeenCalled();
    expect(texto(f)).toContain('DentApp');
  });

  it('al destruirse deja de escuchar la navegación (sin fugas al alternar /p y /portal)', async () => {
    const f = crear();
    await esperar(f, 1);
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/portal');
    await new Promise((r) => setTimeout(r)); // termina el enfoque pendiente de esta navegación
    const buscar = vi.spyOn(document, 'getElementById');
    f.destroy();
    buscar.mockClear();
    await router.navigateByUrl('/portal/citas');
    await new Promise((r) => setTimeout(r));
    expect(buscar).not.toHaveBeenCalledWith('contenido');
    buscar.mockRestore();
  });
});
