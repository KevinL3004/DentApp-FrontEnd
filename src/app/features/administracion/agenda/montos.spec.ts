import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Montos } from './montos';
import { proveedores, storeFalso } from '../../../../testing/agenda';

describe('Montos', () => {
  const servicio = { guardarMontos: vi.fn() };
  const store = storeFalso();

  async function crear() {
    TestBed.configureTestingModule({ providers: proveedores(store, servicio) });
    const f = TestBed.createComponent(Montos);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    await f.whenStable();
    return f;
  }
  afterEach(() => {
    document.querySelectorAll('dentapp-montos').forEach((n) => n.remove());
    servicio.guardarMontos.mockReset();
    store.recargar.mockClear();
  });
  const inputs = (f: { nativeElement: HTMLElement }) => f.nativeElement.querySelectorAll('input');
  const escribir = (i: HTMLInputElement, v: string) => {
    i.value = v;
    i.dispatchEvent(new Event('input'));
  };

  it('muestra los montos vigentes con 2 decimales y prefijo Q', async () => {
    const f = await crear();
    const [a, c] = Array.from(inputs(f));
    expect(a.value).toBe('200.00');
    expect(c.value).toBe('100.00');
    expect(f.nativeElement.textContent).toContain('Q');
    expect(f.nativeElement.textContent).toContain('Los cambios aplican solo a los cobros que se generen desde ahora');
  });

  it('da formato al salir del campo y guarda como texto con la versión de la clínica', async () => {
    servicio.guardarMontos.mockResolvedValue({});
    const f = await crear();
    const [a, c] = Array.from(inputs(f));
    escribir(a, '250');
    a.dispatchEvent(new Event('blur'));
    expect(a.value).toBe('250.00');
    escribir(c, '0');
    f.nativeElement.querySelector('form')!.dispatchEvent(new Event('submit'));
    await f.whenStable();
    expect(servicio.guardarMontos).toHaveBeenCalledWith('250.00', '0.00', 4, expect.any(String));
    expect(store.recargar).toHaveBeenCalled();
  });

  it('no envía si el monto es inválido y muestra el texto del error', async () => {
    const f = await crear();
    const [a] = Array.from(inputs(f));
    escribir(a, '-5');
    f.nativeElement.querySelector('form')!.dispatchEvent(new Event('submit'));
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    expect(servicio.guardarMontos).not.toHaveBeenCalled();
    expect(f.nativeElement.textContent).toContain('El monto no puede ser negativo.');
  });

  it('un conflicto de versión muestra el banner para cargar los datos nuevos', async () => {
    servicio.guardarMontos.mockRejectedValue(new HttpErrorResponse({ status: 409, error: { codigo: 'VERSION_DESACTUALIZADA' } }));
    const f = await crear();
    f.nativeElement.querySelector('form')!.dispatchEvent(new Event('submit'));
    await f.whenStable();
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Otra persona cambió esto mientras lo editabas');
    expect(f.nativeElement.textContent).toContain('Cargar los datos nuevos');
  });

  it('I1: un reintento tras error de red reutiliza el opId', async () => {
    servicio.guardarMontos.mockRejectedValueOnce(new HttpErrorResponse({ status: 0 })).mockResolvedValue({});
    const f = await crear();
    const enviar = async () => {
      f.nativeElement.querySelector('form')!.dispatchEvent(new Event('submit'));
      await f.whenStable();
    };
    await enviar();
    await enviar();
    expect(servicio.guardarMontos.mock.calls[1][3]).toBe(servicio.guardarMontos.mock.calls[0][3]);
  });

  it('M1: si recargar falla tras guardar, avisa y conserva lo escrito', async () => {
    servicio.guardarMontos.mockResolvedValue({});
    store.recargar.mockResolvedValue(false);
    const f = await crear();
    const [a] = Array.from(inputs(f));
    escribir(a, '300');
    f.nativeElement.querySelector('form')!.dispatchEvent(new Event('submit'));
    await f.whenStable();
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Guardado, pero no se pudo actualizar la lista.');
    expect(a.value).toBe('300.00');
    store.recargar.mockResolvedValue(true);
  });
});
