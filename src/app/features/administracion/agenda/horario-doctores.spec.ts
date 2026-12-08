import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AgendaConfigStore } from '../../../core/agenda/agenda-config.store';
import { AgendaService } from '../../../core/agenda/agenda.service';
import { configBase, dias, storeFalso } from '../../../../testing/agenda';
import { HorarioDoctores } from './horario-doctores';

describe('HorarioDoctores', () => {
  const servicio = { guardarHorarioDoctor: vi.fn(), quitarHorarioDoctor: vi.fn() };
  const snack = { open: vi.fn() };
  const abrir = vi.spyOn(MatDialog.prototype, 'open');
  let store = storeFalso();

  async function crear() {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AgendaService, useValue: servicio }, { provide: AgendaConfigStore, useValue: store }, { provide: MatSnackBar, useValue: snack }],
    });
    const f = TestBed.createComponent(HorarioDoctores);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return f;
  }
  interface Interno { alElegir(ev: unknown): Promise<void>; definir(): void; guardar(): Promise<void>; usarClinica(): void; dias: { update(fn: (d: unknown[]) => unknown[]): void }; hayCambios(): boolean }
  const interno = (f: { componentInstance: unknown }) => f.componentInstance as Interno;
  const elegir = async (f: { componentInstance: unknown; detectChanges(): void }, id: string) => {
    const source = { value: null as unknown };
    await interno(f).alElegir({ value: id, source });
    f.detectChanges();
    return source;
  };
  const texto = (f: { nativeElement: HTMLElement }) => f.nativeElement.textContent ?? '';
  const boton = (f: { nativeElement: HTMLElement }, t: string) => Array.from(f.nativeElement.querySelectorAll('button')).find((b) => b.textContent?.includes(t))!;

  beforeEach(() => (store = storeFalso(configBase())));
  afterEach(() => {
    document.querySelectorAll('dentapp-horario-doctores').forEach((n) => n.remove());
    Object.values(servicio).forEach((m) => m.mockReset());
    snack.open.mockReset();
    abrir.mockReset();
  });
  afterAll(() => abrir.mockRestore());

  it('solo ofrece doctores activos y pide elegir uno', async () => {
    const f = await crear();
    expect(texto(f)).toContain('Elige un doctor para ver su horario.');
    expect(texto(f)).not.toContain('Dr. Baja');
  });

  it('sin doctores activos explica cómo crear uno', async () => {
    store.config.update((c) => ({ ...c!, doctores: [{ id: 'x', nombre: 'Dr. Baja', activo: false }] }));
    const f = await crear();
    expect(texto(f)).toContain('No hay doctores activos.');
    expect(f.nativeElement.querySelector('a[href="/administracion/usuarios"]')).not.toBeNull();
  });

  it('sin horario propio: «usa el horario de la clínica» y definir abre el editor con una copia', async () => {
    const f = await crear();
    await elegir(f, 'd1');
    expect(texto(f)).toContain('Dra. Ana usa el horario de la clínica.');
    expect(f.nativeElement.querySelector('dentapp-editor-horario')).toBeNull();
    boton(f, 'Definir horario propio').click();
    f.detectChanges();
    expect(f.nativeElement.querySelectorAll('tbody tr')).toHaveLength(7);
    expect(boton(f, 'Guardar horario de Dra. Ana')).toBeTruthy();
    expect(interno(f).hayCambios()).toBe(false);
    expect(texto(f)).not.toContain('Usar el horario de la clínica');
  });

  it('guardar un horario nuevo no manda versión; con propio manda su versión', async () => {
    servicio.guardarHorarioDoctor.mockResolvedValue({ citasFueraDeHorario: [] });
    const f = await crear();
    await elegir(f, 'd1');
    interno(f).definir();
    f.detectChanges();
    await interno(f).guardar();
    expect(servicio.guardarHorarioDoctor).toHaveBeenCalledWith('d1', dias(), undefined, expect.any(String));
    expect(snack.open).toHaveBeenCalledWith('Horario de Dra. Ana guardado.', undefined, { duration: 5000 });

    store.config.update((c) => ({ ...c!, horariosDoctor: [{ doctorId: 'd1', dias: dias(), version: 6 }] }));
    f.detectChanges();
    await elegir(f, 'd1');
    await interno(f).guardar();
    expect(servicio.guardarHorarioDoctor).toHaveBeenLastCalledWith('d1', dias(), 6, expect.any(String));
  });

  it('muestra las citas que quedaron fuera de horario tras guardar', async () => {
    servicio.guardarHorarioDoctor.mockResolvedValue({ citasFueraDeHorario: [{ id: 'c1', inicio: '2026-12-12T15:00:00.000Z', fin: '2026-12-12T15:30:00.000Z', doctorId: 'd1' }] });
    const f = await crear();
    await elegir(f, 'd1');
    interno(f).definir();
    await interno(f).guardar();
    f.detectChanges();
    expect(texto(f)).toContain('Hay 1 cita que quedó fuera del horario');
  });

  it('M1: si recargar falla tras guardar, avisa y no reinicia el editor con datos viejos', async () => {
    servicio.guardarHorarioDoctor.mockResolvedValue({ citasFueraDeHorario: [] });
    store.recargar.mockResolvedValue(false);
    const f = await crear();
    await elegir(f, 'd1');
    interno(f).definir();
    await interno(f).guardar();
    f.detectChanges();
    expect(texto(f)).toContain('Guardado, pero no se pudo actualizar la lista.');
    expect(f.nativeElement.querySelector('dentapp-editor-horario')).not.toBeNull();
    expect(interno(f).hayCambios()).toBe(false);
  });

  it('con horario propio: «Usar el horario de la clínica» confirma, quita con la versión y vuelve a la tarjeta', async () => {
    store.config.update((c) => ({ ...c!, horariosDoctor: [{ doctorId: 'd1', dias: dias(), version: 6 }] }));
    servicio.quitarHorarioDoctor.mockResolvedValue({ citasFueraDeHorario: [] });
    let datos: { titulo: string; cuerpo: string; ejecutar: () => Promise<unknown> } | undefined;
    abrir.mockImplementation(((_c: unknown, cfg: { data: typeof datos }) => {
      datos = cfg.data;
      return { afterClosed: () => ({ subscribe: (fn: (r: unknown) => void) => cfg.data!.ejecutar().then(fn) }) };
    }) as never);
    const f = await crear();
    await elegir(f, 'd1');
    boton(f, 'Usar el horario de la clínica').click();
    await vi.waitFor(() => expect(snack.open).toHaveBeenCalledWith('Ahora Dra. Ana usa el horario de la clínica.', undefined, { duration: 5000 }));
    expect(datos?.titulo).toBe('¿Usar el horario de la clínica?');
    expect(datos?.cuerpo).toContain('Las citas que ya tiene no se mueven.');
    expect(servicio.quitarHorarioDoctor).toHaveBeenCalledWith('d1', 6, expect.any(String));
    expect(store.recargar).toHaveBeenCalled();
  });

  it('I2: usar el de la clínica con 409 de versión recarga y avisa', async () => {
    store.config.update((c) => ({ ...c!, horariosDoctor: [{ doctorId: 'd1', dias: dias(), version: 6 }] }));
    servicio.quitarHorarioDoctor.mockRejectedValue(new HttpErrorResponse({ status: 409, error: { codigo: 'VERSION_DESACTUALIZADA' } }));
    abrir.mockImplementation(((_c: unknown, cfg: { data: { ejecutar: () => Promise<unknown> } }) => ({
      afterClosed: () => ({ subscribe: (fn: (r: unknown) => void) => cfg.data.ejecutar().then(fn) }),
    })) as never);
    const f = await crear();
    await elegir(f, 'd1');
    interno(f).usarClinica();
    await vi.waitFor(() => expect(snack.open).toHaveBeenCalled());
    expect(snack.open.mock.calls[0][0]).toContain('Cargamos la versión nueva');
    expect(store.recargar).toHaveBeenCalled();
  });

  it('cambiar de doctor con cambios sin guardar pregunta; si se queda, vuelve a mostrar el doctor anterior', async () => {
    abrir.mockReturnValue({ afterClosed: () => of(undefined) } as never);
    const f = await crear();
    await elegir(f, 'd1');
    interno(f).definir();
    interno(f).dias.update((d) => d.map((x, i) => (i === 0 ? { ...(x as object), abierto: false } : x)));
    expect(interno(f).hayCambios()).toBe(true);
    const source = { value: null as unknown };
    await interno(f).alElegir({ value: 'd2', source });
    expect(abrir).toHaveBeenCalled();
    expect(source.value).toBe('d1');
    expect(interno(f).hayCambios()).toBe(true);
  });

  it('si confirma salir, cambia de doctor y descarta lo editado', async () => {
    store.config.update((c) => ({ ...c!, doctores: [...c!.doctores, { id: 'd3', nombre: 'Dr. Luis', activo: true }] }));
    abrir.mockReturnValue({ afterClosed: () => of(true) } as never);
    const f = await crear();
    await elegir(f, 'd1');
    interno(f).definir();
    interno(f).dias.update((d) => d.map((x, i) => (i === 0 ? { ...(x as object), abierto: false } : x)));
    await elegir(f, 'd3');
    expect(texto(f)).toContain('Dr. Luis usa el horario de la clínica.');
    expect(interno(f).hayCambios()).toBe(false);
  });
});
