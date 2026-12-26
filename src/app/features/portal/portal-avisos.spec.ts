import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { PortalNotificacionesService } from '../../core/portal/portal-notificaciones.service';
import { PortalSesionService } from '../../core/portal/portal-sesion.service';
import { clic, errorPortal, esperar, sesionFalsa, texto } from '../../../testing/portal';
import { PortalAvisos } from './portal-avisos';

const n = (id: string, tipo: string, leidaEn: string | null = null, creadoEn = '2026-12-25T10:00:00Z') => ({ id, tipo, creadoEn, leidaEn });

describe('PortalAvisos', () => {
  let fixture: ComponentFixture<PortalAvisos>;
  let sesion: ReturnType<typeof sesionFalsa>;
  const lista = signal<ReturnType<typeof n>[]>([]);
  const avisos = { lista, noLeidas: signal(0), refrescar: vi.fn(), marcarLeidas: vi.fn(), marcarLeidasLocal: vi.fn(), limpiar: vi.fn() };

  async function crear() {
    sesion = sesionFalsa();
    avisos.refrescar.mockReset();
    avisos.marcarLeidas.mockReset().mockResolvedValue(undefined);
    avisos.marcarLeidasLocal.mockReset();
    TestBed.configureTestingModule({ imports: [PortalAvisos], providers: [provideRouter([]), { provide: PortalSesionService, useValue: sesion }, { provide: PortalNotificacionesService, useValue: avisos }] });
  }
  async function abrir() {
    fixture = TestBed.createComponent(PortalAvisos);
    fixture.detectChanges();
    await esperar(fixture);
  }

  beforeEach(() => {
    lista.set([]);
  });

  it('sin avisos: estado vacío', async () => {
    await crear();
    avisos.refrescar.mockResolvedValue(undefined);
    await abrir();
    expect(texto(fixture)).toContain('No tienes avisos.');
  });

  it('el endpoint de B5 aún no existe (404): la pantalla no se rompe y dice que no hay avisos', async () => {
    await crear();
    avisos.refrescar.mockRejectedValue(errorPortal(404));
    await abrir();
    expect(texto(fixture)).toContain('No tienes avisos.');
    expect(texto(fixture)).not.toContain('Reintentar');
  });

  it('otro fallo permite reintentar', async () => {
    await crear();
    avisos.refrescar.mockRejectedValue(errorPortal(503));
    await abrir();
    expect(texto(fixture)).toContain('Reintentar');
  });

  it('muestra texto fijo por tipo, los nuevos primero, y los marca como leídos al abrir', async () => {
    await crear();
    lista.set([n('a', 'PASSWORD_CAMBIADA', '2026-12-25T11:00:00Z', '2026-12-25T12:00:00Z'), n('b', 'CITA_CONFIRMADA', null, '2026-12-24T10:00:00Z')]);
    avisos.refrescar.mockResolvedValue(undefined);
    await abrir();
    const items = [...(fixture.nativeElement as HTMLElement).querySelectorAll('li')].map((li) => li.textContent ?? '');
    expect(items[0]).toContain('Tu cita fue confirmada.');
    expect(items[0]).toContain('Nuevo.');
    expect(items[1]).toContain('Tu contraseña fue cambiada.');
    expect(avisos.marcarLeidas).toHaveBeenCalledWith(['b']);
    expect(avisos.marcarLeidasLocal).toHaveBeenCalledWith(['b']);
  });

  it('«¿No fuiste tú?» en un inicio de sesión cierra todas las sesiones', async () => {
    await crear();
    lista.set([n('x', 'NUEVO_INICIO_SESION')]);
    avisos.refrescar.mockResolvedValue(undefined);
    await abrir();
    clic(fixture, '¿No fuiste tú?');
    expect(sesion.cerrarSesion).toHaveBeenCalledWith(true);
  });

  it('un aviso de un tipo desconocido muestra un texto neutro (nunca datos clínicos)', async () => {
    await crear();
    lista.set([n('x', 'TIPO_FUTURO')]);
    avisos.refrescar.mockResolvedValue(undefined);
    await abrir();
    expect(texto(fixture)).toContain('Tienes un aviso nuevo.');
  });
});
