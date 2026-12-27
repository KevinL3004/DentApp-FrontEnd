import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Subject } from 'rxjs';
import { errorHttp } from '../../../testing/expediente';
import { asentar, boton, textoDe } from '../../../testing/portal-admin';
import { SolicitudBorrado } from '../../core/portal-admin/portal-admin.models';
import { PortalAdminService } from '../../core/portal-admin/portal-admin.service';
import { Confirmar } from '../../shared/dialogos/confirmar';
import { AccionPortalDialogo } from './accion-dialogo';
import { PortalSolicitudesBorrado } from './solicitudes-borrado';

const solicitud = (extra: Partial<SolicitudBorrado> = {}): SolicitudBorrado => ({
  id: 'sb-1',
  creadoEn: '2027-01-10T19:00:00.000Z',
  cuentasCoincidentes: [{ cuentaId: 'cta-1', nombres: 'Ana', apellidos: 'Pérez', celularParcial: '****1234' }],
  ...extra,
});

describe('PortalSolicitudesBorrado', () => {
  const api = { solicitudesBorrado: vi.fn(), ejecutarBorrado: vi.fn(), descartarBorrado: vi.fn() };
  const abrir = vi.fn();
  let fixture: ComponentFixture<PortalSolicitudesBorrado>;
  let cerrar: Subject<unknown>;
  const el = () => fixture.nativeElement as HTMLElement;
  const texto = () => textoDe(el());

  async function montar() {
    TestBed.configureTestingModule({ imports: [PortalSolicitudesBorrado], providers: [{ provide: PortalAdminService, useValue: api }] });
    TestBed.inject(MatDialog).open = abrir as never;
    vi.spyOn(TestBed.inject(MatSnackBar), 'open').mockReturnValue(undefined as never);
    fixture = TestBed.createComponent(PortalSolicitudesBorrado);
    fixture.detectChanges();
    await asentar(fixture);
  }
  beforeEach(() => {
    Object.values(api).forEach((f) => f.mockReset());
    abrir.mockReset();
    cerrar = new Subject<unknown>();
    abrir.mockReturnValue({ afterClosed: () => cerrar });
  });

  it('vacío', async () => {
    api.solicitudesBorrado.mockResolvedValue([]);
    await montar();
    expect(texto()).toContain('No hay solicitudes de borrado.');
  });

  it.each([
    [500, 'No se pudo cargar. Inténtalo de nuevo.'],
    [403, 'No tienes acceso a esta sección.'],
  ])('error %s: texto y Reintentar', async (status, esperado) => {
    api.solicitudesBorrado.mockRejectedValueOnce(errorHttp(status)).mockResolvedValueOnce([solicitud()]);
    await montar();
    expect(texto()).toContain(esperado);
    boton(el(), 'Reintentar')!.click();
    await asentar(fixture);
    expect(texto()).toContain('Ana Pérez');
  });

  it('429: Reintentar bloqueado', async () => {
    api.solicitudesBorrado.mockRejectedValueOnce(errorHttp(429));
    await montar();
    expect(boton(el(), 'Reintentar')!.disabled).toBe(true);
  });

  it('lista las cuentas coincidentes con celular parcial; sin coincidencias solo se puede descartar', async () => {
    api.solicitudesBorrado.mockResolvedValue([solicitud(), solicitud({ id: 'sb-2', cuentasCoincidentes: [] })]);
    await montar();
    expect(texto()).toContain('Ana Pérez · ****1234');
    expect(texto()).toContain('No encontramos una cuenta con ese dato en esta clínica.');
    expect(el().querySelectorAll('button.btn-peligro')).toHaveLength(1);
  });

  it('borrar abre el diálogo con método de verificación y límite por hora, y ejecuta con la cuenta elegida', async () => {
    api.solicitudesBorrado.mockResolvedValue([solicitud()]);
    api.ejecutarBorrado.mockResolvedValue(undefined);
    await montar();
    boton(el(), 'Borrar esta cuenta')!.click();
    expect(abrir.mock.calls[0][0]).toBe(AccionPortalDialogo);
    const datos = abrir.mock.calls[0][1].data;
    expect(datos.metodo).toBe(true);
    expect(datos.limiteAcceso).toBe(true);
    expect(datos.destructiva).toBe(true);
    await datos.ejecutar({ metodo: 'PRESENCIAL_DPI' });
    expect(api.ejecutarBorrado).toHaveBeenCalledWith('sb-1', 'cta-1', 'PRESENCIAL_DPI');
    api.solicitudesBorrado.mockResolvedValue([]);
    cerrar.next(true);
    await asentar(fixture);
    expect(api.solicitudesBorrado).toHaveBeenCalledTimes(2);
    expect(texto()).toContain('No hay solicitudes de borrado.');
  });

  it('si otra persona ya la resolvió: muestra el motivo y recarga', async () => {
    api.solicitudesBorrado.mockResolvedValue([solicitud()]);
    await montar();
    boton(el(), 'Borrar esta cuenta')!.click();
    cerrar.next({ recargar: 'Otra persona ya resolvió esta solicitud.' });
    await asentar(fixture);
    expect(texto()).toContain('Otra persona ya resolvió esta solicitud.');
    expect(api.solicitudesBorrado).toHaveBeenCalledTimes(2);
  });

  it('cancelar el diálogo vuelve a habilitar los botones sin recargar', async () => {
    api.solicitudesBorrado.mockResolvedValue([solicitud()]);
    await montar();
    boton(el(), 'Borrar esta cuenta')!.click();
    fixture.detectChanges();
    expect(boton(el(), 'Borrar esta cuenta')!.disabled).toBe(true);
    cerrar.next(undefined);
    fixture.detectChanges();
    expect(boton(el(), 'Borrar esta cuenta')!.disabled).toBe(false);
    expect(api.solicitudesBorrado).toHaveBeenCalledTimes(1);
  });

  it('descartar usa el diálogo de confirmación y la API de descarte; confirmar recarga', async () => {
    api.solicitudesBorrado.mockResolvedValue([solicitud()]);
    api.descartarBorrado.mockResolvedValue(undefined);
    await montar();
    boton(el(), 'Descartar solicitud')!.click();
    expect(abrir.mock.calls[0][0]).toBe(Confirmar);
    const datos = abrir.mock.calls[0][1].data;
    await expect(datos.ejecutar()).resolves.toBe(true);
    expect(api.descartarBorrado).toHaveBeenCalledWith('sb-1');
    expect(datos.mensajeError(errorHttp(404))).toContain('No encontramos esta información.');
    expect(datos.mensajeError(errorHttp(403))).toContain('Tu rol no permite esta acción.');
    cerrar.next(true);
    await asentar(fixture);
    expect(api.solicitudesBorrado).toHaveBeenCalledTimes(2);
  });
});
