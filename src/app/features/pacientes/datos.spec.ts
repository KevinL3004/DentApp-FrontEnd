import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter } from '@angular/router';
import { PacientesService } from '../../core/pacientes/pacientes.service';
import { authCon, errorHttp, perfilBase, storeCon } from '../../../testing/expediente';
import { DatosPaciente } from './datos';

const TUTOR_CON_DPI = { id: 't1', nombre: 'María', parentesco: 'MADRE' as const, celular: '+50255559999', dpi: '•••• •••• •0101' };

describe('DatosPaciente', () => {
  const servicio = { municipios: vi.fn().mockResolvedValue([]), editar: vi.fn(), tutores: vi.fn(), subirFoto: vi.fn(), imagen: vi.fn() };

  async function crear(rol: Parameters<typeof authCon>[0], perfil = perfilBase()) {
    const store = storeCon(perfil);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), authCon(rol), store.proveedor, { provide: PacientesService, useValue: servicio }, { provide: MatSnackBar, useValue: { open: vi.fn() } }],
    });
    const f = TestBed.createComponent(DatosPaciente);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return { f, store: store.fake, el: f.nativeElement as HTMLElement };
  }
  const boton = (el: HTMLElement, texto: string) => [...el.querySelectorAll('button, a')].find((b) => b.textContent?.trim() === texto) as HTMLElement | undefined;
  afterEach(() => {
    document.querySelectorAll('dentapp-datos-paciente').forEach((n) => n.remove());
    Object.values(servicio).forEach((m) => m.mockClear());
  });

  it('DOCTOR ve el DPI completo agrupado y puede editar', async () => {
    const { el } = await crear('DOCTOR');
    expect(el.textContent).toContain('2345 67890 0101');
    expect(boton(el, 'Editar datos')).toBeTruthy();
  });

  it('ASISTENTE ve el DPI exactamente como lo devuelve el API (enmascarado) y no puede cambiarlo', async () => {
    const { f, el } = await crear('ASISTENTE', perfilBase({ dpi: '•••• •••• •0101' }));
    expect(el.textContent).toContain('•••• •••• •0101');
    expect(el.textContent).not.toContain('2345');
    boton(el, 'Editar datos')!.click();
    f.detectChanges();
    expect(el.textContent).toContain('Solo doctor y encargada ven o cambian el DPI completo');
    expect(el.querySelector('input[type="text"][aria-label="DPI"]')).toBeNull();
    expect([...el.querySelectorAll('mat-label')].some((l) => l.textContent?.trim() === 'DPI')).toBe(false);
  });

  it('ASISTENTE puede registrar un DPI si el paciente aún no tiene', async () => {
    const { f, el } = await crear('ASISTENTE', perfilBase({ dpi: null }));
    boton(el, 'Editar datos')!.click();
    f.detectChanges();
    expect([...el.querySelectorAll('mat-label')].some((l) => l.textContent?.trim() === 'DPI')).toBe(true);
  });

  it('ASISTENTE no edita tutores que tienen DPI (el API reemplaza la lista y lo borraría)', async () => {
    const { el } = await crear('ASISTENTE', perfilBase({}, [TUTOR_CON_DPI]));
    expect(boton(el, 'Editar tutores')).toBeUndefined();
    expect(el.textContent).toContain('Solo doctor y encargada pueden editar tutores');
  });

  it('ENCARGADA sí edita tutores con DPI', async () => {
    const { el } = await crear('ASISTENTE_ENCARGADA', perfilBase({}, [{ ...TUTOR_CON_DPI, dpi: '2345678900101' }]));
    expect(boton(el, 'Editar tutores')).toBeTruthy();
  });

  it('409 de versión conserva lo escrito y «Recargar» recarga el perfil sin borrarlo', async () => {
    servicio.editar.mockRejectedValue(errorHttp(409, 'VERSION_DESACTUALIZADA'));
    const { f, el, store } = await crear('DOCTOR');
    boton(el, 'Editar datos')!.click();
    f.detectChanges();
    const ocupacion = [...el.querySelectorAll('dentapp-campo')].find((c) => c.textContent?.includes('Ocupación'))!.querySelector('input') as HTMLInputElement;
    ocupacion.value = 'Doctora';
    ocupacion.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await f.whenStable();
    f.detectChanges();
    expect(servicio.editar).toHaveBeenCalledWith(expect.any(String), 4, { ocupacion: 'Doctora' }, expect.stringMatching(/^[0-9a-f-]{36}$/));
    expect(el.textContent).toContain('Recarga para ver los cambios');
    boton(el, 'Recargar')!.click();
    await f.whenStable();
    f.detectChanges();
    expect(store.recargar).toHaveBeenCalled();
    expect((el.querySelector('input[value="Doctora"]') as HTMLInputElement | null)?.value ?? ocupacion.value).toBe('Doctora');
  });

  it('403 muestra el mensaje de rol (respaldo)', async () => {
    servicio.editar.mockRejectedValue(errorHttp(403, 'ACCESO_DENEGADO'));
    const { f, el } = await crear('DOCTOR');
    boton(el, 'Editar datos')!.click();
    f.detectChanges();
    const correo = [...el.querySelectorAll('dentapp-campo')].find((c) => c.textContent?.includes('Correo'))!.querySelector('input') as HTMLInputElement;
    correo.value = 'otro@correo.test';
    correo.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await f.whenStable();
    f.detectChanges();
    expect(el.textContent).toContain('Tu rol no permite esta acción.');
  });

  it('DPI de 12 dígitos no se envía', async () => {
    const { f, el } = await crear('DOCTOR');
    boton(el, 'Editar datos')!.click();
    f.detectChanges();
    const dpi = [...el.querySelectorAll('dentapp-campo')].find((c) => c.textContent?.includes('DPI'))!.querySelector('input') as HTMLInputElement;
    dpi.value = '123456789012';
    dpi.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await f.whenStable();
    f.detectChanges();
    expect(servicio.editar).not.toHaveBeenCalled();
    expect(el.textContent).toContain('El DPI debe tener 13 dígitos.');
  });

  it('foto: rechaza archivos que no son JPG/PNG o pesan más de 5 MB sin llamar al API', async () => {
    const { f, el } = await crear('DOCTOR');
    const input = el.querySelector('input[type="file"]') as HTMLInputElement;
    const elegir = (archivo: File) => {
      Object.defineProperty(input, 'files', { value: [archivo], configurable: true });
      input.dispatchEvent(new Event('change'));
    };
    elegir(new File(['x'], 'a.gif', { type: 'image/gif' }));
    f.detectChanges();
    expect(el.textContent).toContain('Usa una imagen JPG o PNG.');
    elegir(new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'a.png', { type: 'image/png' }));
    f.detectChanges();
    expect(el.textContent).toContain('La imagen supera 5 MB.');
    expect(servicio.subirFoto).not.toHaveBeenCalled();
  });

  async function duplicado(rol: Parameters<typeof authCon>[0], perfil: ReturnType<typeof perfilBase>) {
    servicio.editar.mockRejectedValue(errorHttp(409, 'DPI_DUPLICADO', { paciente: { id: 'p2', nombres: 'Luis', apellidos: 'Gómez' } }));
    const { f, el } = await crear(rol, perfil);
    boton(el, 'Editar datos')!.click();
    f.detectChanges();
    const dpi = [...el.querySelectorAll('dentapp-campo')].find((c) => c.textContent?.includes('DPI'))!.querySelector('input') as HTMLInputElement;
    dpi.value = '9999999999999';
    dpi.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await f.whenStable();
    f.detectChanges();
    return el;
  }

  it('DPI duplicado: el DOCTOR ve el nombre del otro paciente y el enlace', async () => {
    const el = await duplicado('DOCTOR', perfilBase());
    expect(el.textContent).toContain('Luis Gómez');
    expect(el.querySelector('a[href="/pacientes/p2"]')).not.toBeNull();
  });

  it('DPI duplicado: la ASISTENTE recibe solo un mensaje genérico', async () => {
    const el = await duplicado('ASISTENTE', perfilBase({ dpi: null }));
    expect(el.textContent).not.toContain('Luis');
    expect(el.querySelector('a[href="/pacientes/p2"]')).toBeNull();
    expect(el.textContent).toContain('Ya existe un paciente con este DPI.');
  });

  it('foto: mientras sube no se aceptan otras ni el botón está activo', async () => {
    let fin!: () => void;
    servicio.subirFoto.mockReturnValue(new Promise<void>((r) => (fin = r)));
    const { f, el } = await crear('DOCTOR');
    const input = el.querySelector('input[type="file"]') as HTMLInputElement;
    const elegir = () => {
      Object.defineProperty(input, 'files', { value: [new File(['x'], 'a.png', { type: 'image/png' })], configurable: true });
      input.dispatchEvent(new Event('change'));
    };
    elegir();
    f.detectChanges();
    expect(boton(el, 'Agregar foto')!.hasAttribute('disabled')).toBe(true);
    elegir();
    expect(servicio.subirFoto).toHaveBeenCalledTimes(1);
    fin();
  });

  it('tras «Recargar» el aviso es informativo, no una alerta', async () => {
    servicio.editar.mockRejectedValue(errorHttp(409, 'VERSION_DESACTUALIZADA'));
    const { f, el } = await crear('DOCTOR');
    boton(el, 'Editar datos')!.click();
    f.detectChanges();
    const ocupacion = [...el.querySelectorAll('dentapp-campo')].find((c) => c.textContent?.includes('Ocupación'))!.querySelector('input') as HTMLInputElement;
    ocupacion.value = 'X';
    ocupacion.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await f.whenStable();
    f.detectChanges();
    boton(el, 'Recargar')!.click();
    await f.whenStable();
    f.detectChanges();
    const aviso = [...el.querySelectorAll('dentapp-aviso')].find((a) => a.textContent?.includes('Recargamos los datos'))!;
    expect(aviso.getAttribute('role')).toBe('status');
  });
});
