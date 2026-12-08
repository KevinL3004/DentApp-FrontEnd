import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Catalogos } from './catalogos';
import { proveedores, storeFalso } from './pruebas-util';

describe('Catalogos', () => {
  const servicio = { ordenarCatalogo: vi.fn(), crearEntrada: vi.fn() };
  const store = storeFalso();

  async function crear() {
    TestBed.configureTestingModule({ providers: [...proveedores(store, servicio), { provide: MatSnackBar, useValue: { open: vi.fn() } }] });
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
  });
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
});
