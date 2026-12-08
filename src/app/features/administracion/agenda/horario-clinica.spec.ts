import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { HorarioClinica } from './horario-clinica';
import { dias, proveedores, storeFalso } from './pruebas-util';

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
    expect(servicio.guardarHorarioClinica).toHaveBeenCalledWith(dias(), 7);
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
});
