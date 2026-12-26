import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { PortalNotificacionesService } from '../../core/portal/portal-notificaciones.service';
import { PortalService } from '../../core/portal/portal.service';
import { PortalSesionService } from '../../core/portal/portal-sesion.service';
import { enlacePortal, esperar, sesionFalsa, texto } from '../../../testing/portal';
import { PortalInicio } from './portal-inicio';

describe('PortalInicio', () => {
  const servicio = { citas: vi.fn() };
  const avisos = { noLeidas: signal(0) };
  let sesion: ReturnType<typeof sesionFalsa>;

  async function crear(configurar: (s: ReturnType<typeof sesionFalsa>) => void = () => undefined): Promise<ComponentFixture<PortalInicio>> {
    servicio.citas.mockReset().mockResolvedValue([]);
    sesion.cuenta.update((c) => c);
    configurar(sesion);
    TestBed.configureTestingModule({ imports: [PortalInicio], providers: [provideRouter([]), { provide: PortalSesionService, useValue: sesion }, { provide: PortalService, useValue: servicio }, { provide: PortalNotificacionesService, useValue: avisos }] });
    const f = TestBed.createComponent(PortalInicio);
    f.detectChanges();
    await esperar(f);
    return f;
  }

  it('titular con una sola clínica: va directo al inicio con accesos y sin selector', async () => {
    sesion = sesionFalsa();
    const f = await crear();
    expect(texto(f)).toContain('Hola, Ana');
    expect(texto(f)).toContain('Todavía no tienes citas.');
    expect(texto(f)).toContain('Estado de cuenta');
    expect(texto(f)).not.toContain('¿De quién quieres ver la información?');
    expect(servicio.citas).toHaveBeenCalledWith('e1');
  });

  it('tutor con varios pacientes: pide elegir de quién ve la información y deshabilita los suspendidos', async () => {
    sesion = sesionFalsa([enlacePortal('e1'), enlacePortal('e2', { relacion: 'TUTOR', paciente: { nombres: 'Luis' } }), enlacePortal('e3', { suspendido: true })]);
    sesion.enlaceId.set(null);
    sesion.enlaceActivo.set(null);
    const f = await crear();
    expect(texto(f)).toContain('¿De quién quieres ver la información?');
    expect(texto(f)).toContain('Ver: Yo');
    expect(texto(f)).toContain('Ver: Luis');
    expect(texto(f)).toContain('Acceso en revisión por la clínica');
    const radios = (f.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>('mat-radio-button input');
    expect(radios).toHaveLength(3);
    expect(radios[2].disabled).toBe(true);
    radios[1].click();
    expect(sesion.elegirEnlace).toHaveBeenCalledWith('e2');
    expect(servicio.citas).not.toHaveBeenCalled();
  });

  it('tutor con un paciente elegido: avisa de a quién está viendo', async () => {
    sesion = sesionFalsa([enlacePortal('e2', { relacion: 'TUTOR', paciente: { nombres: 'Luis' } })]);
    const f = await crear();
    expect(texto(f)).toContain('Estás viendo la información de Luis.');
  });

  it('sin accesos y con solicitud pendiente: «sigue en revisión» sin inventar datos', async () => {
    sesion = sesionFalsa([]);
    sesion.cuenta.set({ nombres: 'Ana', apellidos: 'Pérez', celular: null, correo: null, enlaces: [], solicitudes: [{ clinicaNombre: 'Clínica Sonrisa', estado: 'PENDIENTE' }] } as never);
    const f = await crear();
    expect(texto(f)).toContain('Tu solicitud sigue en revisión.');
    expect(texto(f)).toContain('Clínica Sonrisa');
    expect(servicio.citas).not.toHaveBeenCalled();
  });

  it('solo accesos suspendidos: invita a pedir la reactivación, sin datos', async () => {
    sesion = sesionFalsa([enlacePortal('e1', { suspendido: true })]);
    sesion.enlaceId.set(null);
    sesion.enlaceActivo.set(null);
    const f = await crear();
    expect(texto(f)).toContain('pide a esa clínica que reactive tu acceso');
    expect((f.nativeElement as HTMLElement).querySelector('a[href^="tel:"]')).not.toBeNull();
  });
});
