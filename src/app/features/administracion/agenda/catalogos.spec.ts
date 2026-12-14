import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Catalogos } from './catalogos';
import { proveedores, storeFalso } from '../../../../testing/agenda';

describe('Catalogos', () => {
  const servicio = { ordenarCatalogo: vi.fn(), crearEntrada: vi.fn(), editarEntrada: vi.fn() };
  const snack = { open: vi.fn() };
  const abrir = vi.spyOn(MatDialog.prototype, 'open');
  const store = storeFalso();

  async function crear() {
    TestBed.configureTestingModule({ providers: [...proveedores(store, servicio), { provide: MatSnackBar, useValue: snack }] });
    const f = TestBed.createComponent(Catalogos);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return f;
  }
  afterEach(() => {
    document.querySelectorAll('dentapp-catalogos').forEach((n) => n.remove());
    servicio.ordenarCatalogo.mockReset();
    servicio.crearEntrada.mockReset();
    servicio.editarEntrada.mockReset();
    snack.open.mockReset();
    abrir.mockReset();
    store.recargar.mockReset();
    store.recargar.mockResolvedValue(true);
  });
  afterAll(() => abrir.mockRestore());
  const filas = (f: { nativeElement: HTMLElement }) => Array.from(f.nativeElement.querySelectorAll('tbody tr'));

  it('ordena por `orden`, deja «Otro» fijo al final sin botones y nunca muestra el código', async () => {
    const f = await crear();
    const r = filas(f);
    expect(r.map((x) => x.querySelector('td')?.textContent?.trim())).toEqual(['Facebook', 'TikTok', 'Otro']);
    expect(r[2].querySelector('button')).toBeNull();
    expect(r[2].textContent).toContain('Fijo');
    expect(f.nativeElement.textContent).not.toContain('FACEBOOK');
    expect(r[1].textContent).toContain('Desactivada');
    expect(r[1].textContent).toContain('Activar');
  });

  it('el primero no puede subir ni el último movible bajar', async () => {
    const f = await crear();
    const r = filas(f);
    expect((r[0].querySelector('[aria-label^="Subir"]') as HTMLButtonElement).disabled).toBe(true);
    expect((r[0].querySelector('[aria-label^="Bajar"]') as HTMLButtonElement).disabled).toBe(false);
    expect((r[1].querySelector('[aria-label="Bajar «TikTok»"]') as HTMLButtonElement).disabled).toBe(true);
  });

  it('al bajar manda TODAS las entradas (incluida la inactiva) con su versión y «Otro» al final', async () => {
    servicio.ordenarCatalogo.mockResolvedValue({});
    const f = await crear();
    (f.nativeElement.querySelector('[aria-label="Bajar «Facebook»"]') as HTMLButtonElement).click();
    await f.whenStable();
    expect(servicio.ordenarCatalogo).toHaveBeenCalledWith('ORIGEN_PACIENTE', [
      { id: 'o2', versionEsperada: 1 },
      { id: 'o1', versionEsperada: 3 },
      { id: 'o3', versionEsperada: 1 },
    ]);
  });

  it('rechaza un nombre repetido (sin mayúsculas ni tildes) sin llamar al API', async () => {
    const f = await crear();
    const input = f.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = ' tiktók ';
    input.dispatchEvent(new Event('input'));
    f.nativeElement.querySelector('form')!.dispatchEvent(new Event('submit'));
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    f.detectChanges();
    expect(servicio.crearEntrada).not.toHaveBeenCalled();
    expect(f.nativeElement.textContent).toContain('Ya existe una opción con ese nombre.');
  });

  interface Interno { elegir(t: string): Promise<void>; tipo(): string; nuevo: { setValue(v: string): void } }

  it('I2: activar con 409 de versión recarga y avisa con el texto de conflicto', async () => {
    servicio.editarEntrada.mockRejectedValue(new HttpErrorResponse({ status: 409, error: { codigo: 'VERSION_DESACTUALIZADA' } }));
    const f = await crear();
    (f.nativeElement.querySelector('[aria-label="Activar «TikTok»"]') as HTMLButtonElement).click();
    await f.whenStable();
    expect(store.recargar).toHaveBeenCalled();
    expect(snack.open).toHaveBeenCalledWith(expect.stringContaining('Cargamos la versión nueva'), 'Cerrar');
  });

  it('I2: desactivar con 409 de versión cierra el diálogo, recarga y avisa', async () => {
    servicio.editarEntrada.mockRejectedValue(new HttpErrorResponse({ status: 409, error: { codigo: 'VERSION_DESACTUALIZADA' } }));
    abrir.mockImplementation(((_c: unknown, cfg: { data: { ejecutar: () => Promise<unknown> } }) => ({
      afterClosed: () => ({ subscribe: (fn: (r: unknown) => void) => cfg.data.ejecutar().then(fn) }),
    })) as never);
    const f = await crear();
    (f.nativeElement.querySelector('[aria-label="Desactivar «Facebook»"]') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(snack.open).toHaveBeenCalled());
    expect(store.recargar).toHaveBeenCalled();
    expect(snack.open.mock.calls[0][0]).toContain('Otra persona cambió esto');
  });

  it('mover con 409 de versión recarga y avisa (la lista cambió)', async () => {
    servicio.ordenarCatalogo.mockRejectedValue(new HttpErrorResponse({ status: 409, error: { codigo: 'VERSION_DESACTUALIZADA' } }));
    const f = await crear();
    (f.nativeElement.querySelector('[aria-label="Bajar «Facebook»"]') as HTMLButtonElement).click();
    await f.whenStable();
    expect(store.recargar).toHaveBeenCalled();
    expect(snack.open).toHaveBeenCalledWith(expect.stringContaining('Cargamos la versión nueva'), 'Cerrar');
  });

  it('M1: si recargar falla tras agregar, avisa que lo guardado no se ve todavía', async () => {
    servicio.crearEntrada.mockResolvedValue({});
    store.recargar.mockResolvedValue(false);
    const f = await crear();
    const input = f.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = 'Radio';
    input.dispatchEvent(new Event('input'));
    f.nativeElement.querySelector('form')!.dispatchEvent(new Event('submit'));
    await f.whenStable();
    expect(snack.open).toHaveBeenCalledWith(expect.stringContaining('Guardado, pero no se pudo actualizar la lista'), 'Cerrar');
  });

  it('M3: cambiar de lista con «Nueva opción» escrita pregunta; si se queda, no cambia', async () => {
    abrir.mockReturnValue({ afterClosed: () => of(undefined) } as never);
    const f = await crear();
    const c = f.componentInstance as unknown as Interno;
    c.nuevo.setValue('Radio');
    await c.elegir('MOTIVO_CANCELACION');
    expect(abrir).toHaveBeenCalled();
    expect(c.tipo()).toBe('ORIGEN_PACIENTE');
    abrir.mockReturnValue({ afterClosed: () => of(true) } as never);
    await c.elegir('MOTIVO_CANCELACION');
    expect(c.tipo()).toBe('MOTIVO_CANCELACION');
  });

  it('cambiar de lista sin texto escrito no pregunta', async () => {
    const f = await crear();
    await (f.componentInstance as unknown as Interno).elegir('MOTIVO_CANCELACION');
    expect(abrir).not.toHaveBeenCalled();
  });

  it('tras agregar con éxito el campo queda limpio, sin «Escribe un nombre.» y con el contador en 0/60', async () => {
    servicio.crearEntrada.mockResolvedValue({});
    const f = await crear();
    const form = f.nativeElement.querySelector('form')!;
    form.dispatchEvent(new Event('submit'));
    f.detectChanges();
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Escribe un nombre.');
    const input = f.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = 'Radio';
    input.dispatchEvent(new Event('input'));
    form.dispatchEvent(new Event('submit'));
    await f.whenStable();
    f.detectChanges();
    f.detectChanges();
    expect(input.value).toBe('');
    expect(f.nativeElement.textContent).not.toContain('Escribe un nombre.');
    expect(f.nativeElement.textContent).toContain('0/60');
  });
});
