import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { proveedores, storeFalso } from './pruebas-util';
import { Sillones } from './sillones';

describe('Sillones', () => {
  const servicio = { crearSillon: vi.fn(), cambiarEstadoSillon: vi.fn() };
  let store = storeFalso();

  async function crear() {
    TestBed.configureTestingModule({ providers: [...proveedores(store, servicio), { provide: MatSnackBar, useValue: { open: vi.fn() } }] });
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
  });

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
});
