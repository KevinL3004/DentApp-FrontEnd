import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { AvisosService } from '../../core/portal-admin/avisos.service';
import { PortalAdminService } from '../../core/portal-admin/portal-admin.service';
import { errorHttp } from '../../../testing/expediente';
import { asentar, avisosVacios, textoDe } from '../../../testing/portal-admin';
import { Campana } from './campana';

const pac = { id: 'p1', nombres: 'Ana', apellidos: 'Pérez' };

describe('Campana (A6)', () => {
  const api = { avisos: vi.fn() };
  const usuario = signal<{ id: string; rol: string } | null>({ id: 'u1', rol: 'DOCTOR' });
  let fixture: ComponentFixture<Campana>;
  const el = () => fixture.nativeElement as HTMLElement;

  async function montar(rol: string | null = 'DOCTOR') {
    usuario.set(rol ? { id: 'u1', rol } : null);
    TestBed.configureTestingModule({ imports: [Campana], providers: [provideRouter([]), { provide: AuthService, useValue: { usuario } }, { provide: PortalAdminService, useValue: api }] });
    fixture = TestBed.createComponent(Campana);
    fixture.detectChanges();
    await asentar(fixture);
  }
  const abrirPanel = async () => {
    el().querySelector<HTMLButtonElement>('button.boton')!.click();
    fixture.detectChanges();
    await asentar(fixture);
    return textoDe(document.body.querySelector('.mat-mdc-menu-panel') ?? document.body);
  };
  const completos = () =>
    avisosVacios({
      solicitudesPortal: [{ id: 's1', creadoEn: '2027-01-10T10:00:00Z', tipo: 'TITULAR', nombres: 'Ana', apellidos: 'Pérez' } as never],
      comprobantesPorValidar: [{ id: 'c1', citaId: 'ci1', inicio: '2027-01-12T15:00:00Z', paciente: pac, creadoEn: '2027-01-10T10:00:00Z' } as never],
      actividadInusual: [{ usuarioId: 'u1', nombre: 'Marta Ruiz', eventos: 3, ultimoEn: '2027-01-10T10:00:00Z' } as never],
    });

  beforeEach(() => api.avisos.mockReset());
  afterEach(() => {
    TestBed.inject(AvisosService).detener();
    document.querySelectorAll('.cdk-overlay-container *').forEach((n) => n.remove());
  });

  it('etiqueta accesible con el número de avisos y la insignia', async () => {
    api.avisos.mockResolvedValue(completos());
    await montar('DOCTOR');
    const b = el().querySelector<HTMLButtonElement>('button.boton')!;
    expect(b.getAttribute('aria-label')).toMatch(/^Avisos, \d+ pendientes/);
    expect(el().querySelector('.insignia')!.textContent!.trim()).not.toBe('');
  });

  it('un solo aviso: etiqueta en singular', async () => {
    api.avisos.mockResolvedValue(avisosVacios({ comprobantesPorValidar: [{ id: 'c1', citaId: 'ci1', inicio: '2027-01-12T15:00:00Z', paciente: pac, creadoEn: '2027-01-10T10:00:00Z' } as never] }));
    await montar('ASISTENTE');
    expect(el().querySelector('button.boton')!.getAttribute('aria-label')).toBe('Avisos, 1 pendiente');
  });

  it('sin avisos: etiqueta con 0 y mensaje de vacío al abrir', async () => {
    api.avisos.mockResolvedValue(avisosVacios());
    await montar();
    expect(el().querySelector('.insignia')).toBeNull();
    expect(await abrirPanel()).toContain('No hay avisos pendientes.');
  });

  it('el DOCTOR ve la actividad inusual en el panel', async () => {
    api.avisos.mockResolvedValue(completos());
    await montar('DOCTOR');
    expect(await abrirPanel()).toContain('Marta Ruiz');
  });

  it.each(['ASISTENTE_ENCARGADA', 'ASISTENTE'])('%s no ve la actividad inusual', async (rol) => {
    api.avisos.mockResolvedValue(completos());
    await montar(rol);
    const panel = await abrirPanel();
    expect(panel).not.toContain('Marta Ruiz');
    expect(panel).not.toMatch(/inusual/i);
  });

  it('no tiene "marcar como leído"', async () => {
    api.avisos.mockResolvedValue(completos());
    await montar('DOCTOR');
    expect(await abrirPanel()).not.toMatch(/marcar/i);
  });

  it('si falla el sondeo lo dice en la etiqueta y en el panel (no en silencio)', async () => {
    api.avisos.mockRejectedValueOnce(errorHttp(500));
    await montar();
    expect(el().querySelector('button.boton')!.getAttribute('aria-label')).toContain('No se pudieron actualizar');
    expect(await abrirPanel()).toContain('No se pudieron actualizar los avisos.');
  });

  it('al cerrar sesión deja de sondear y borra los avisos', async () => {
    api.avisos.mockResolvedValue(completos());
    await montar('DOCTOR');
    const avisos = TestBed.inject(AvisosService);
    expect(avisos.total()).toBeGreaterThan(0);
    usuario.set(null);
    fixture.detectChanges();
    await asentar(fixture);
    expect(avisos.datos()).toBeNull();
    expect(avisos.total()).toBe(0);
  });

  it('cambio directo de identidad A → B: descarta lo de A y vuelve a pedir los avisos de B', async () => {
    api.avisos.mockResolvedValueOnce(completos()).mockResolvedValueOnce(avisosVacios());
    await montar('DOCTOR');
    const avisos = TestBed.inject(AvisosService);
    expect(avisos.total()).toBeGreaterThan(0);
    expect(api.avisos).toHaveBeenCalledTimes(1);
    usuario.set({ id: 'u2', rol: 'ASISTENTE' });
    fixture.detectChanges();
    await asentar(fixture);
    expect(api.avisos).toHaveBeenCalledTimes(2);
    expect(avisos.total()).toBe(0);
  });

  it('refrescar el perfil del mismo usuario (objeto nuevo, mismo id) no reinicia el sondeo', async () => {
    api.avisos.mockResolvedValue(completos());
    await montar('DOCTOR');
    usuario.set({ id: 'u1', rol: 'DOCTOR' });
    fixture.detectChanges();
    await asentar(fixture);
    expect(api.avisos).toHaveBeenCalledTimes(1);
  });

  it('una respuesta de A que llega después del cambio a B no se muestra', async () => {
    let soltarA!: (a: ReturnType<typeof completos>) => void;
    api.avisos.mockImplementationOnce(() => new Promise((r) => (soltarA = r))).mockResolvedValueOnce(avisosVacios());
    await montar('DOCTOR');
    usuario.set({ id: 'u2', rol: 'DOCTOR' });
    fixture.detectChanges();
    await asentar(fixture);
    soltarA(completos());
    await asentar(fixture);
    expect(TestBed.inject(AvisosService).total()).toBe(0);
  });

  it('al destruirse detiene el servicio', async () => {
    api.avisos.mockResolvedValue(completos());
    await montar();
    const avisos = TestBed.inject(AvisosService);
    fixture.destroy();
    expect(avisos.datos()).toBeNull();
  });
});
