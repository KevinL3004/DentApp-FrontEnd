import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { asentar, boton, solicitud, textoDe } from '../../../testing/portal-admin';
import { authCon, errorHttp } from '../../../testing/expediente';
import { PortalAdminService } from '../../core/portal-admin/portal-admin.service';
import { PortalSolicitudes } from './solicitudes';

describe('PortalSolicitudes (A1)', () => {
  const api = { solicitudes: vi.fn() };
  let fixture: ComponentFixture<PortalSolicitudes>;
  const el = () => fixture.nativeElement as HTMLElement;

  async function montar(rol: 'DOCTOR' | 'ASISTENTE_ENCARGADA' | 'ASISTENTE' = 'DOCTOR') {
    TestBed.configureTestingModule({ imports: [PortalSolicitudes], providers: [provideRouter([]), authCon(rol), { provide: PortalAdminService, useValue: api }] });
    fixture = TestBed.createComponent(PortalSolicitudes);
    fixture.detectChanges();
    await asentar(fixture);
  }
  beforeEach(() => api.solicitudes.mockReset());

  it('carga las PENDIENTES por defecto y las ordena de la más antigua a la más reciente', async () => {
    api.solicitudes.mockResolvedValue([
      solicitud({ id: 'b', declarado: { nombres: 'Beto', apellidos: 'Reciente', fechaNacimiento: '1990-01-01', dpiFinal: null, celularParcial: null }, creadoEn: '2027-01-10T10:00:00Z' }),
      solicitud({ id: 'a', declarado: { nombres: 'Ana', apellidos: 'Antigua', fechaNacimiento: '1990-01-01', dpiFinal: null, celularParcial: null }, creadoEn: '2027-01-02T10:00:00Z' }),
    ]);
    await montar();
    expect(api.solicitudes).toHaveBeenCalledWith('PENDIENTE');
    const filas = [...el().querySelectorAll('tbody tr')].map((f) => textoDe(f));
    expect(filas[0]).toContain('Ana Antigua');
    expect(filas[1]).toContain('Beto Reciente');
    expect(el().querySelector('caption')).not.toBeNull();
  });

  it('muestra el estado de carga mientras espera', async () => {
    let soltar!: (r: never[]) => void;
    api.solicitudes.mockReturnValue(new Promise((r) => (soltar = r)));
    TestBed.configureTestingModule({ imports: [PortalSolicitudes], providers: [provideRouter([]), authCon('DOCTOR'), { provide: PortalAdminService, useValue: api }] });
    fixture = TestBed.createComponent(PortalSolicitudes);
    fixture.detectChanges();
    expect(textoDe(el())).toContain('Cargando…');
    soltar([]);
    await asentar(fixture);
  });

  it('al enfocar un botón del filtro lo trae a la vista (el contenedor tiene scroll interno a 360 px)', async () => {
    api.solicitudes.mockResolvedValue([]);
    await montar();
    const boton4 = el().querySelectorAll<HTMLButtonElement>('mat-button-toggle button')[3];
    const espia = vi.fn();
    boton4.scrollIntoView = espia;
    boton4.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(espia).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
  });

  it('vacío: dice que no hay solicitudes pendientes', async () => {
    api.solicitudes.mockResolvedValue([]);
    await montar();
    expect(textoDe(el())).toContain('No hay solicitudes pendientes.');
    expect(el().querySelector('table')).toBeNull();
  });

  it('error 500: texto de carga y Reintentar vuelve a pedir', async () => {
    api.solicitudes.mockRejectedValueOnce(errorHttp(500)).mockResolvedValueOnce([solicitud()]);
    await montar();
    expect(textoDe(el())).toContain('No se pudo cargar. Inténtalo de nuevo.');
    boton(el(), 'Reintentar')!.click();
    await asentar(fixture);
    expect(api.solicitudes).toHaveBeenCalledTimes(2);
    expect(el().querySelector('table')).not.toBeNull();
  });

  it('403: dice que no tiene acceso a la sección', async () => {
    api.solicitudes.mockRejectedValueOnce(errorHttp(403));
    await montar();
    expect(api.solicitudes).toHaveBeenCalledTimes(1);
    expect(textoDe(el())).toContain('No tienes acceso a esta sección.');
  });

  it('sin red: pide conexión', async () => {
    api.solicitudes.mockRejectedValueOnce(errorHttp(0));
    await montar();
    expect(textoDe(el())).toContain('Necesitas conexión a internet');
  });

  it('429: bloquea Reintentar con la cuenta atrás de 30 s', async () => {
    api.solicitudes.mockRejectedValueOnce(errorHttp(429));
    await montar();
    expect(textoDe(el())).toContain('Reintentar (30 s)');
    expect(boton(el(), 'Reintentar')!.disabled).toBe(true);
  });

  it('cambiar el filtro pide ese estado', async () => {
    api.solicitudes.mockResolvedValue([]);
    await montar();
    api.solicitudes.mockClear();
    (el().querySelectorAll<HTMLButtonElement>('mat-button-toggle button')[1]).click();
    await asentar(fixture);
    expect(api.solicitudes).toHaveBeenCalledWith('APROBADA');
    expect(textoDe(el())).toContain('No hay solicitudes aprobadas.');
  });

  it('marca "Ya tiene cuenta" y "Sin atender más de 72 h" y enlaza a la revisión', async () => {
    const vieja = new Date(Date.now() - 80 * 3600_000).toISOString();
    api.solicitudes.mockResolvedValue([solicitud({ identificadorEnUso: true, creadoEn: vieja })]);
    await montar();
    expect(textoDe(el())).toContain('Ya tiene cuenta');
    expect(textoDe(el())).toContain('Sin atender más de 72 h');
    expect(el().querySelector('a[href*="/portal-admin/solicitudes/"]')).not.toBeNull();
  });

  it('una solicitud reciente sin cuenta previa no lleva marcas', async () => {
    api.solicitudes.mockResolvedValue([solicitud()]);
    await montar();
    expect(textoDe(el())).not.toContain('Ya tiene cuenta');
    expect(textoDe(el())).not.toContain('72 h');
  });

  it('la ASISTENTE ve el aviso de que solo gestores aprueban; el DOCTOR no', async () => {
    api.solicitudes.mockResolvedValue([]);
    await montar('ASISTENTE');
    expect(textoDe(el())).toContain('Solo el doctor o la encargada pueden aprobar o denegar');
    TestBed.resetTestingModule();
    await montar('DOCTOR');
    expect(textoDe(el())).not.toContain('Solo el doctor o la encargada pueden aprobar o denegar');
  });
});
