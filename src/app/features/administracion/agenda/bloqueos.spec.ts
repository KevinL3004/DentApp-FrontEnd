import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AgendaConfigStore } from '../../../core/agenda/agenda-config.store';
import { AgendaService } from '../../../core/agenda/agenda.service';
import { Bloqueo } from '../../../core/agenda/agenda.models';
import { configBase, storeFalso } from '../../../../testing/agenda';
import { Bloqueos } from './bloqueos';

const futuro = (extra: Partial<Bloqueo> = {}): Bloqueo => ({
  id: 'b1', doctorId: null, inicio: '2099-12-24T06:00:00.000Z', fin: '2099-12-25T06:00:00.000Z', tipo: 'FERIADO', motivoTexto: null,
  origen: 'MOVIL', conflicto: false, version: 4, ...extra,
});
const pasado = (): Bloqueo => futuro({ id: 'b0', inicio: '2020-01-02T21:00:00.000Z', fin: '2020-01-02T23:00:00.000Z', tipo: 'OTRO', motivoTexto: 'Curso', doctorId: 'd1', origen: 'WEB' });

describe('Bloqueos', () => {
  const servicio = { listarBloqueos: vi.fn(), revalidarBloqueo: vi.fn(), eliminarBloqueo: vi.fn() };
  const snack = { open: vi.fn() };
  const abrir = vi.spyOn(MatDialog.prototype, 'open');

  async function crear(lista: Bloqueo[]) {
    servicio.listarBloqueos.mockResolvedValue(lista);
    TestBed.configureTestingModule({
      providers: [
        { provide: AgendaService, useValue: servicio },
        { provide: AgendaConfigStore, useValue: storeFalso(configBase()) },
        { provide: MatSnackBar, useValue: snack },
      ],
    });
    const f = TestBed.createComponent(Bloqueos);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return f;
  }
  afterEach(() => {
    document.querySelectorAll('dentapp-bloqueos').forEach((n) => n.remove());
    Object.values(servicio).forEach((m) => m.mockReset());
    snack.open.mockReset();
    abrir.mockReset();
  });
  afterAll(() => abrir.mockRestore());
  const texto = (f: { nativeElement: HTMLElement }) => f.nativeElement.textContent ?? '';
  interface Acciones { revalidar(b: Bloqueo): Promise<void>; eliminar(b: Bloqueo): void }
  const acciones = (f: { componentInstance: unknown }) => f.componentInstance as Acciones;

  it('consulta el rango por defecto como instantes UTC y lista con origen, motivo y «Todo el día»', async () => {
    const f = await crear([futuro(), pasado()]);
    const [desde, hasta, doctor] = servicio.listarBloqueos.mock.calls[0];
    expect(desde).toMatch(/T06:00:00\.000Z$/);
    expect(hasta).toMatch(/T06:00:00\.000Z$/);
    expect(doctor).toBeUndefined();
    const t = texto(f);
    expect(t).toContain('2 bloqueos');
    expect(t).toContain('Todo el día, 24/12/2099');
    expect(t).toContain('Toda la clínica');
    expect(t).toContain('Móvil');
    expect(t).toContain('Otro: Curso');
    expect(t).toContain('Dra. Ana');
    expect(t).toContain('Ya pasó');
    expect(f.nativeElement.querySelectorAll('button[aria-label^="Acciones del bloqueo"]')).toHaveLength(1);
  });

  it('muestra «Conflicto» como chip con icono y texto', async () => {
    const f = await crear([futuro({ conflicto: true })]);
    expect(texto(f)).toContain('Conflicto');
  });

  it('sin conflicto la columna Estado dice «Sin conflictos» (no queda la etiqueta «Estado:» vacía en la tarjeta de 360 px)', async () => {
    const f = await crear([futuro()]);
    const td = f.nativeElement.querySelector('td[data-etiqueta="Estado"]') as HTMLElement;
    expect(td.textContent?.trim()).toBe('Sin conflictos');
  });

  it('vacío: «No hay bloqueos en estas fechas.»', async () => {
    const f = await crear([]);
    expect(texto(f)).toContain('No hay bloqueos en estas fechas.');
  });

  it('un rango mayor a 400 días no consulta y avisa', async () => {
    const f = await crear([]);
    servicio.listarBloqueos.mockClear();
    const c = f.componentInstance as unknown as { hasta: { setValue(v: string): void }; cargar(): Promise<void> };
    c.hasta.setValue('2099-12-31');
    await c.cargar();
    f.detectChanges();
    expect(servicio.listarBloqueos).not.toHaveBeenCalled();
    expect(texto(f)).toContain('El rango no puede ser mayor a 400 días.');
  });

  it('revalidar con 409 BLOQUEO_CON_CITAS muestra el panel con las citas y pide resolver en el móvil', async () => {
    const f = await crear([futuro({ conflicto: true })]);
    servicio.revalidarBloqueo.mockRejectedValue(
      new HttpErrorResponse({ status: 409, error: { codigo: 'BLOQUEO_CON_CITAS', detalle: { citas: [{ id: 'c', inicio: '2099-12-24T15:00:00.000Z', fin: '2099-12-24T15:30:00.000Z', doctorId: 'd1', pacienteNombre: 'Paciente Prueba' }] } } }),
    );
    await acciones(f).revalidar(futuro());
    f.detectChanges();
    expect(texto(f)).toContain('hay 1 cita en ese horario');
    expect(texto(f)).toContain('Paciente Prueba');
    expect(servicio.revalidarBloqueo).toHaveBeenCalledWith('b1', 4, expect.any(String));
  });

  it('I2: revalidar con 409 de versión recarga la lista y avisa con el texto de conflicto', async () => {
    const f = await crear([futuro({ conflicto: true })]);
    servicio.revalidarBloqueo.mockRejectedValue(new HttpErrorResponse({ status: 409, error: { codigo: 'VERSION_DESACTUALIZADA' } }));
    servicio.listarBloqueos.mockClear();
    await acciones(f).revalidar(futuro());
    expect(servicio.listarBloqueos).toHaveBeenCalledTimes(1);
    expect(snack.open).toHaveBeenCalledWith(expect.stringContaining('Otra persona cambió esto mientras lo editabas'), 'Cerrar');
  });

  it('I2: eliminar con 409 de versión cierra el diálogo, recarga y avisa', async () => {
    const f = await crear([futuro()]);
    servicio.eliminarBloqueo.mockRejectedValue(new HttpErrorResponse({ status: 409, error: { codigo: 'VERSION_DESACTUALIZADA' } }));
    let resultado: unknown;
    abrir.mockImplementation(((_c: unknown, cfg: { data: { ejecutar: () => Promise<unknown> } }) => ({
      afterClosed: () => ({ subscribe: (fn: (r: unknown) => void) => cfg.data.ejecutar().then((r) => ((resultado = r), fn(r))) }),
    })) as never);
    servicio.listarBloqueos.mockClear();
    acciones(f).eliminar(futuro());
    await vi.waitFor(() => expect(snack.open).toHaveBeenCalled());
    expect(resultado).toBe('CONFLICTO_VERSION');
    expect(servicio.listarBloqueos).toHaveBeenCalledTimes(1);
    expect(snack.open.mock.calls[0][0]).toContain('Cargamos la versión nueva');
    expect(servicio.eliminarBloqueo).toHaveBeenCalledWith('b1', 4, expect.any(String));
  });

  it('eliminar con éxito avisa «Bloqueo eliminado.»', async () => {
    const f = await crear([futuro()]);
    servicio.eliminarBloqueo.mockResolvedValue({});
    abrir.mockImplementation(((_c: unknown, cfg: { data: { ejecutar: () => Promise<unknown> } }) => ({
      afterClosed: () => ({ subscribe: (fn: (r: unknown) => void) => cfg.data.ejecutar().then(fn) }),
    })) as never);
    acciones(f).eliminar(futuro());
    await vi.waitFor(() => expect(snack.open).toHaveBeenCalledWith('Bloqueo eliminado.', undefined, { duration: 5000 }));
  });
});

