import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { HorarioClinica } from './horario-clinica';
import { dias, proveedores, storeFalso } from '../../../../testing/agenda';

describe('HorarioClinica', () => {
  const servicio = { guardarHorarioClinica: vi.fn() };
  let store = storeFalso();

  async function crear() {
    TestBed.configureTestingModule({ providers: [...proveedores(store, servicio), { provide: MatSnackBar, useValue: { open: vi.fn() } }] });
    const f = TestBed.createComponent(HorarioClinica);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return f;
  }
  beforeEach(() => (store = storeFalso()));
  afterEach(() => {
    document.querySelectorAll('dentapp-horario-clinica').forEach((n) => n.remove());
    servicio.guardarHorarioClinica.mockReset();
  });
  const texto = (f: { nativeElement: HTMLElement }) => f.nativeElement.textContent ?? '';
  const guardar = (f: { nativeElement: HTMLElement }) =>
    Array.from(f.nativeElement.querySelectorAll('button')).find((b) => b.textContent?.includes('Guardar horario'))!.click();

  it('muestra siete días, el aviso de horario provisional y la nota de sincronización', async () => {
    const f = await crear();
    expect(f.nativeElement.querySelectorAll('tbody tr')).toHaveLength(7);
    expect(f.nativeElement.querySelector('caption')?.textContent).toBe('Horario semanal de la clínica');
    expect(texto(f)).toContain('Este horario es provisional');
    expect(texto(f)).toContain('Los cambios llegan a los teléfonos la próxima vez que se conecten.');
    expect(f.nativeElement.querySelectorAll('mat-slide-toggle')).toHaveLength(7);
  });

  it('sin provisional no muestra el aviso', async () => {
    store.config.update((c) => ({ ...c!, clinica: { ...c!.clinica, horarioProvisional: false } }));
    const f = await crear();
    expect(texto(f)).not.toContain('Este horario es provisional');
  });

  it('guarda con la versión del horario y lista las citas que quedaron fuera', async () => {
    servicio.guardarHorarioClinica.mockResolvedValue({ citasFueraDeHorario: [{ id: 'c1', inicio: '2026-12-12T15:00:00.000Z', fin: '2026-12-12T15:30:00.000Z', doctorId: 'd1' }] });
    const f = await crear();
    guardar(f);
    await f.whenStable();
    f.detectChanges();
    expect(servicio.guardarHorarioClinica).toHaveBeenCalledWith(dias(), 7, expect.any(String));
    expect(store.recargar).toHaveBeenCalled();
    expect(texto(f)).toContain('Hay 1 cita que quedó fuera del nuevo horario');
    expect(texto(f)).toContain('Dra. Ana');
    expect(texto(f)).toContain('sábado 12/12/2026');
  });

  it('no guarda un horario inválido y resume cuántos días revisar', async () => {
    store.config.update((c) => ({ ...c!, horarioClinica: { ...c!.horarioClinica, dias: dias({ apertura: 1100 }) } }));
    const f = await crear();
    guardar(f);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    f.detectChanges();
    await new Promise((r) => setTimeout(r));
    f.detectChanges();
    expect(servicio.guardarHorarioClinica).not.toHaveBeenCalled();
    expect(texto(f)).toContain('Revisa 5 días.');
    expect(f.nativeElement.querySelectorAll('mat-form-field.invalido').length).toBe(5);
    expect(texto(f)).toContain('La hora de apertura debe ser antes de la hora de cierre.');
  });

  it('avisa si todos los días están cerrados, sin bloquear', async () => {
    store.config.update((c) => ({ ...c!, horarioClinica: { ...c!.horarioClinica, dias: [] } }));
    const f = await crear();
    expect(texto(f)).toContain('Todos los días están cerrados.');
  });

  it('detecta cambios sin guardar para el aviso de salida', async () => {
    const f = await crear();
    expect(f.componentInstance.hayCambios()).toBe(false);
    (f.nativeElement as HTMLElement).querySelector<HTMLElement>('mat-slide-toggle button')!.click();
    f.detectChanges();
    expect(f.componentInstance.hayCambios()).toBe(true);
  });

  it('I1: reintento tras timeout reutiliza el opId; si se edita el horario, usa otro', async () => {
    servicio.guardarHorarioClinica.mockRejectedValueOnce(new HttpErrorResponse({ status: 0 })).mockRejectedValueOnce(new HttpErrorResponse({ status: 0 })).mockResolvedValue({ citasFueraDeHorario: [] });
    const f = await crear();
    guardar(f);
    await f.whenStable();
    guardar(f);
    await f.whenStable();
    expect(servicio.guardarHorarioClinica.mock.calls[1][2]).toBe(servicio.guardarHorarioClinica.mock.calls[0][2]);
    (f.nativeElement as HTMLElement).querySelector<HTMLElement>('mat-slide-toggle button')!.click();
    f.detectChanges();
    guardar(f);
    await f.whenStable();
    expect(servicio.guardarHorarioClinica.mock.calls[2][2]).not.toBe(servicio.guardarHorarioClinica.mock.calls[0][2]);
  });

  it('M1: si recargar falla tras guardar, avisa y no repinta el editor con datos viejos', async () => {
    servicio.guardarHorarioClinica.mockResolvedValue({ citasFueraDeHorario: [] });
    store.recargar.mockResolvedValue(false);
    const f = await crear();
    (f.nativeElement as HTMLElement).querySelector<HTMLElement>('mat-slide-toggle button')!.click();
    f.detectChanges();
    guardar(f);
    await f.whenStable();
    f.detectChanges();
    expect(texto(f)).toContain('Guardado, pero no se pudo actualizar la lista.');
    expect(f.componentInstance.hayCambios()).toBe(false);
    expect(f.nativeElement.querySelectorAll('mat-slide-toggle')[0].classList.contains('mat-mdc-slide-toggle-checked')).toBe(false);
  });

  it('M4: «Pausa desde» y «Pausa hasta» apuntan al mismo mensaje de error con aria-describedby', async () => {
    store.config.update((c) => ({ ...c!, horarioClinica: { ...c!.horarioClinica, dias: dias({ pausaInicio: 780, pausaFin: 720 }) } }));
    const f = await crear();
    guardar(f);
    f.detectChanges();
    await new Promise((r) => setTimeout(r));
    f.detectChanges();
    const fila = (f.nativeElement as HTMLElement).querySelector('tbody tr')!;
    const selects = Array.from(fila.querySelectorAll('mat-select'));
    expect(selects).toHaveLength(4);
    const id = fila.querySelector('.error-campo')!.id;
    expect(id).toBe('err-1-pausa');
    expect(selects[2].getAttribute('aria-describedby')).toContain(id);
    expect(selects[3].getAttribute('aria-describedby')).toContain(id);
  });
});
