import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Subject } from 'rxjs';
import { errorHttp } from '../../../testing/expediente';
import { asentar, boton, comprobante, textoDe } from '../../../testing/portal-admin';
import { PortalAdminService } from '../../core/portal-admin/portal-admin.service';
import { ComprobanteDialogo } from './comprobante-dialogo';
import { PortalComprobantes } from './comprobantes';

describe('PortalComprobantes (A4 lista)', () => {
  const api = { comprobantes: vi.fn() };
  const abrir = vi.fn();
  let fixture: ComponentFixture<PortalComprobantes>;
  let snack: ReturnType<typeof vi.spyOn>;
  const el = () => fixture.nativeElement as HTMLElement;
  const texto = () => textoDe(el());

  async function montar() {
    TestBed.configureTestingModule({ imports: [PortalComprobantes], providers: [{ provide: PortalAdminService, useValue: api }] });
    TestBed.inject(MatDialog).open = abrir as never;
    snack = vi.spyOn(TestBed.inject(MatSnackBar), 'open').mockReturnValue(undefined as never);
    fixture = TestBed.createComponent(PortalComprobantes);
    fixture.detectChanges();
    await asentar(fixture);
  }
  beforeEach(() => {
    api.comprobantes.mockReset();
    abrir.mockReset();
  });

  it('lista los pendientes del más antiguo al más reciente con monto en quetzales', async () => {
    api.comprobantes.mockResolvedValue([
      comprobante({ id: 'b', creadoEn: '2027-01-10T19:00:00Z', paciente: { id: 'p2', nombres: 'Beto', apellidos: 'Nuevo' } }),
      comprobante({ id: 'a', creadoEn: '2027-01-08T19:00:00Z', paciente: { id: 'p1', nombres: 'Ana', apellidos: 'Vieja' }, monto: '1250.50' }),
    ]);
    await montar();
    expect(api.comprobantes).toHaveBeenCalledWith('PENDIENTE');
    const filas = [...el().querySelectorAll('tbody tr')].map((f) => textoDe(f));
    expect(filas[0]).toContain('Ana Vieja');
    expect(filas[0]).toContain('Q 1,250.50');
    expect(filas[1]).toContain('Beto Nuevo');
    expect(el().querySelector('caption')).not.toBeNull();
  });

  it('vacío', async () => {
    api.comprobantes.mockResolvedValue([]);
    await montar();
    expect(texto()).toContain('No hay comprobantes por validar.');
  });

  it('carga: muestra Cargando mientras espera', async () => {
    let soltar!: (v: never[]) => void;
    api.comprobantes.mockReturnValue(new Promise((r) => (soltar = r)));
    TestBed.configureTestingModule({ imports: [PortalComprobantes], providers: [{ provide: PortalAdminService, useValue: api }] });
    fixture = TestBed.createComponent(PortalComprobantes);
    fixture.detectChanges();
    expect(texto()).toContain('Cargando…');
    soltar([]);
    await asentar(fixture);
  });

  it.each([
    [500, 'No se pudo cargar. Inténtalo de nuevo.'],
    [403, 'No tienes acceso a esta sección.'],
    [0, 'Necesitas conexión a internet'],
  ])('error %s: texto y Reintentar', async (status, esperado) => {
    api.comprobantes.mockRejectedValueOnce(errorHttp(status)).mockResolvedValueOnce([comprobante()]);
    await montar();
    expect(texto()).toContain(esperado);
    boton(el(), 'Reintentar')!.click();
    await asentar(fixture);
    expect(el().querySelector('table')).not.toBeNull();
  });

  it('429: Reintentar bloqueado con cuenta atrás', async () => {
    api.comprobantes.mockRejectedValueOnce(errorHttp(429));
    await montar();
    expect(boton(el(), 'Reintentar')!.disabled).toBe(true);
    expect(texto()).toContain('(30 s)');
  });

  describe('revisar', () => {
    let cerrar: Subject<unknown>;
    beforeEach(() => {
      cerrar = new Subject<unknown>();
      abrir.mockReturnValue({ afterClosed: () => cerrar });
    });

    it('abre el diálogo con el comprobante', async () => {
      api.comprobantes.mockResolvedValue([comprobante()]);
      await montar();
      boton(el(), 'Revisar')!.click();
      expect(abrir).toHaveBeenCalledWith(ComprobanteDialogo, expect.objectContaining({ data: { comprobante: expect.objectContaining({ id: 'cmp-1' }) } }));
    });

    it.each([['validado', 'Pago registrado y cita confirmada.'], ['rechazado', 'Comprobante rechazado.']])('%s: avisa y recarga la lista', async (resultado, aviso) => {
      api.comprobantes.mockResolvedValue([comprobante()]);
      await montar();
      boton(el(), 'Revisar')!.click();
      api.comprobantes.mockResolvedValue([]);
      cerrar.next(resultado);
      await asentar(fixture);
      expect(snack).toHaveBeenCalledWith(expect.stringContaining(aviso), undefined, expect.anything());
      expect(api.comprobantes).toHaveBeenCalledTimes(2);
      expect(texto()).toContain('No hay comprobantes por validar.');
    });

    it('recargar (409/404): muestra el aviso y recarga', async () => {
      api.comprobantes.mockResolvedValue([comprobante()]);
      await montar();
      boton(el(), 'Revisar')!.click();
      cerrar.next({ recargar: 'Otra persona modificó esto mientras lo veías. Recarga para ver los cambios.' });
      await asentar(fixture);
      expect(texto()).toContain('Otra persona modificó esto mientras lo veías.');
      expect(api.comprobantes).toHaveBeenCalledTimes(2);
    });

    it('cerrar sin acción no recarga', async () => {
      api.comprobantes.mockResolvedValue([comprobante()]);
      await montar();
      boton(el(), 'Revisar')!.click();
      cerrar.next(undefined);
      await asentar(fixture);
      expect(api.comprobantes).toHaveBeenCalledTimes(1);
    });
  });
});
