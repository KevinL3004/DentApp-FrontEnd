import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { proveedores, storeFalso } from '../../../../testing/agenda';
import { Sillones } from './sillones';

describe('Sillones', () => {
  const servicio = { crearSillon: vi.fn(), cambiarEstadoSillon: vi.fn(), renombrarSillon: vi.fn() };
  const snack = { open: vi.fn() };
  const abrir = vi.spyOn(MatDialog.prototype, 'open');
  let store = storeFalso();

  async function crear() {
    TestBed.configureTestingModule({ providers: [...proveedores(store, servicio), { provide: MatSnackBar, useValue: snack }] });
    const f = TestBed.createComponent(Sillones);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return f;
  }
  beforeEach(() => (store = storeFalso()));
  afterEach(() => {
    document.querySelectorAll('dentapp-sillones').forEach((n) => n.remove());
    servicio.crearSillon.mockReset();
    servicio.cambiarEstadoSillon.mockReset();
    servicio.renombrarSillon.mockReset();
    snack.open.mockReset();
    abrir.mockReset();
  });
  afterAll(() => abrir.mockRestore());

  it('lista con estado en texto e icono, y nunca ofrece «Eliminar»', async () => {
    const f = await crear();
    const t = f.nativeElement.textContent ?? '';
    expect(t).toContain('Sillón 1');
    expect(t).toContain('Activo');
    expect(t).toContain('Desactivar');
    expect(t).toContain('Renombrar');
    expect(t).not.toMatch(/Eliminar|Borrar/);
  });

  it('vacío: explica que la agenda funciona solo por doctor', async () => {
    store.config.update((c) => ({ ...c!, sillones: [] }));
    const f = await crear();
    expect(f.nativeElement.textContent).toContain('Todavía no hay sillones. La agenda funciona solo por doctor.');
  });

  it('valida duplicado en el cliente y crea con el nombre limpio', async () => {
    servicio.crearSillon.mockResolvedValue({});
    const f = await crear();
    const input = f.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = 'SILLÓN 1';
    input.dispatchEvent(new Event('input'));
    f.nativeElement.querySelector('form')!.dispatchEvent(new Event('submit'));
    f.detectChanges();
    f.detectChanges();
    expect(servicio.crearSillon).not.toHaveBeenCalled();
    expect(f.nativeElement.textContent).toContain('Ya existe un sillón con ese nombre. Usa otro nombre.');
    input.value = '  Sillón 2 ';
    input.dispatchEvent(new Event('input'));
    f.nativeElement.querySelector('form')!.dispatchEvent(new Event('submit'));
    await f.whenStable();
    expect(servicio.crearSillon).toHaveBeenCalledWith('Sillón 2');
  });

  it('reactivar no pide confirmación y manda activo=true con la versión', async () => {
    servicio.cambiarEstadoSillon.mockResolvedValue([]);
    store.config.update((c) => ({ ...c!, sillones: [{ id: 's9', nombre: 'Viejo', activo: false, version: 5 }] }));
    const f = await crear();
    (f.nativeElement.querySelector('[aria-label="Reactivar Viejo"]') as HTMLButtonElement).click();
    await f.whenStable();
    expect(servicio.cambiarEstadoSillon).toHaveBeenCalledWith('s9', true, 5);
  });

  const escribirYEnviar = async (f: { nativeElement: HTMLElement; whenStable(): Promise<unknown>; detectChanges(): void }, v: string) => {
    const input = f.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = v;
    input.dispatchEvent(new Event('input'));
    f.nativeElement.querySelector('form')!.dispatchEvent(new Event('submit'));
    await f.whenStable();
    f.detectChanges();
  };

  it('I2: reactivar con 409 de versión recarga la lista y avisa con el texto de conflicto', async () => {
    servicio.cambiarEstadoSillon.mockRejectedValue(new HttpErrorResponse({ status: 409, error: { codigo: 'VERSION_DESACTUALIZADA' } }));
    store.config.update((c) => ({ ...c!, sillones: [{ id: 's9', nombre: 'Viejo', activo: false, version: 5 }] }));
    const f = await crear();
    (f.nativeElement.querySelector('[aria-label="Reactivar Viejo"]') as HTMLButtonElement).click();
    await f.whenStable();
    expect(store.recargar).toHaveBeenCalled();
    expect(snack.open).toHaveBeenCalledWith(expect.stringContaining('Cargamos la versión nueva'), 'Cerrar');
  });

  it('I2: desactivar con 409 de versión cierra el diálogo con «conflicto», recarga y avisa', async () => {
    servicio.cambiarEstadoSillon.mockRejectedValue(new HttpErrorResponse({ status: 409, error: { codigo: 'VERSION_DESACTUALIZADA' } }));
    abrir.mockImplementation(((_c: unknown, cfg: { data: { ejecutar: () => Promise<unknown> } }) => ({
      afterClosed: () => ({ subscribe: (fn: (r: unknown) => void) => cfg.data.ejecutar().then(fn) }),
    })) as never);
    const f = await crear();
    (f.nativeElement.querySelector('[aria-label="Desactivar Sillón 1"]') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(snack.open).toHaveBeenCalled());
    expect(store.recargar).toHaveBeenCalled();
    expect(snack.open.mock.calls[0][0]).toContain('Otra persona cambió esto');
  });

  it('desactivar con citas futuras las lista (sin nombres de paciente) y no borra el sillón', async () => {
    servicio.cambiarEstadoSillon.mockResolvedValue([{ id: 'c1', inicio: '2026-12-12T15:00:00.000Z', fin: '2026-12-12T15:30:00.000Z', doctorId: 'd1' }]);
    abrir.mockImplementation(((_c: unknown, cfg: { data: { ejecutar: () => Promise<unknown> } }) => ({
      afterClosed: () => ({ subscribe: (fn: (r: unknown) => void) => cfg.data.ejecutar().then(fn) }),
    })) as never);
    const f = await crear();
    (f.nativeElement.querySelector('[aria-label="Desactivar Sillón 1"]') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(store.recargar).toHaveBeenCalled());
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Hay 1 cita futura con este sillón');
    expect(f.nativeElement.textContent).toContain('Dra. Ana');
  });

  it('M1: si recargar falla tras agregar, avisa que lo guardado no se ve todavía', async () => {
    servicio.crearSillon.mockResolvedValue({});
    store.recargar.mockResolvedValue(false);
    const f = await crear();
    await escribirYEnviar(f, 'Sillón 4');
    expect(snack.open).toHaveBeenCalledWith(expect.stringContaining('Guardado, pero no se pudo actualizar la lista'), 'Cerrar');
  });

  it('muestra el contador n/40 (visual) y, al llegar al tope, el aviso «Máximo 40 caracteres.» para lectores de pantalla', async () => {
    const f = await crear();
    const hints = () => Array.from(f.nativeElement.querySelectorAll('mat-hint')) as HTMLElement[];
    expect(hints().map((h) => h.textContent?.trim())).toEqual(['0/40']);
    expect(hints()[0].getAttribute('aria-hidden')).toBe('true');
    const input = f.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = 'x'.repeat(40);
    input.dispatchEvent(new Event('input'));
    f.detectChanges();
    expect(hints().map((h) => h.textContent?.trim()).sort()).toEqual(['40/40', 'Máximo 40 caracteres.']);
  });

  it('tras agregar con éxito el campo queda limpio, sin «Escribe un nombre.» (el formulario ya no está «enviado»)', async () => {
    servicio.crearSillon.mockResolvedValue({});
    const f = await crear();
    const form = f.nativeElement.querySelector('form')!;
    form.dispatchEvent(new Event('submit'));
    f.detectChanges();
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Escribe un nombre.');
    await escribirYEnviar(f, 'Sillón 9');
    f.detectChanges();
    f.detectChanges();
    expect((f.nativeElement.querySelector('input') as HTMLInputElement).value).toBe('');
    expect(f.nativeElement.textContent).not.toContain('Escribe un nombre.');
  });
});
