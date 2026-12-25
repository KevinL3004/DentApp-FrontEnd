import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { errorHttp } from '../../../../testing/expediente';
import { Tratamiento } from '../../../core/pacientes/plan.models';
import { TratamientosService } from '../../../core/pacientes/tratamientos.service';
import { TratamientoDialogo } from './tratamiento-dialogo';
import { Tratamientos } from './tratamientos';

const t = (extra: Partial<Tratamiento> = {}): Tratamiento => ({ id: 't1', nombre: 'Limpieza dental', precioSugerido: '200.00', activo: true, version: 3, creadoEn: '', actualizadoEn: '', ...extra });

describe('Tratamientos (catálogo)', () => {
  const servicio = { listar: vi.fn(), crear: vi.fn(), editar: vi.fn() };

  async function crear(resp: Tratamiento[] | object) {
    if (Array.isArray(resp)) servicio.listar.mockResolvedValue(resp);
    else servicio.listar.mockRejectedValue(resp);
    TestBed.configureTestingModule({ providers: [{ provide: TratamientosService, useValue: servicio }, { provide: MatSnackBar, useValue: { open: vi.fn() } }] });
    const f = TestBed.createComponent(Tratamientos);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return { f, el: f.nativeElement as HTMLElement };
  }
  afterEach(() => {
    document.querySelectorAll('dentapp-tratamientos').forEach((n) => n.remove());
    Object.values(servicio).forEach((m) => m.mockReset());
  });

  it('vacío: invita a agregar el primero', async () => {
    const { el } = await crear([]);
    expect(el.textContent).toContain('Todavía no hay tratamientos. Agrega el primero.');
  });

  it('error: mensaje y Reintentar', async () => {
    const { el } = await crear(errorHttp(503));
    expect(el.textContent).toContain('No se pudo cargar. Intenta de nuevo.');
    expect([...el.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Reintentar')).toBe(true);
  });

  it('403: texto del rol', async () => {
    const { el } = await crear(errorHttp(403, 'ACCESO_DENEGADO'));
    expect(el.textContent).toContain('Solo doctor o encargada administran el catálogo.');
  });

  it('lista con precio en Q, estado en texto y sin botón de eliminar', async () => {
    const { el } = await crear([t(), t({ id: 't2', nombre: 'Resina', activo: false, precioSugerido: '350.50' })]);
    const filas = [...el.querySelectorAll('tbody tr')];
    expect(filas).toHaveLength(2);
    expect(filas[0].textContent).toContain('Q\u00A0200.00');
    expect(filas[0].textContent).toContain('Activo');
    expect(filas[1].textContent).toContain('Inactivo');
    expect(el.textContent).not.toMatch(/Eliminar|Borrar/);
    expect(el.querySelector('caption')?.textContent).toBe('Tratamientos');
  });

  it('el buscador filtra sin importar mayúsculas ni tildes', async () => {
    const { f, el } = await crear([t({ nombre: 'Extracción' }), t({ id: 't2', nombre: 'Resina' })]);
    const i = el.querySelector<HTMLInputElement>('input[type=search]')!;
    i.value = 'EXTRACCION';
    i.dispatchEvent(new Event('input'));
    await f.whenStable();
    f.detectChanges();
    expect(el.querySelectorAll('tbody tr')).toHaveLength(1);
    i.value = 'zzz';
    i.dispatchEvent(new Event('input'));
    await f.whenStable();
    f.detectChanges();
    expect(el.textContent).toContain('Ningún tratamiento coincide con la búsqueda.');
  });

  it('«Nuevo tratamiento» abre el diálogo', async () => {
    const abrir = vi.spyOn(MatDialog.prototype, 'open').mockReturnValue({ afterClosed: () => ({ subscribe: () => undefined }) } as never);
    const { el } = await crear([t()]);
    [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Nuevo tratamiento'))!.click();
    expect(abrir).toHaveBeenCalledWith(TratamientoDialogo, expect.anything());
    abrir.mockRestore();
  });
});

describe('TratamientoDialogo', () => {
  const servicio = { crear: vi.fn(), editar: vi.fn() };
  const cerrar = vi.fn();

  async function abrir(tratamiento?: Tratamiento) {
    TestBed.configureTestingModule({
      providers: [{ provide: MAT_DIALOG_DATA, useValue: { tratamiento } }, { provide: MatDialogRef, useValue: { close: cerrar } }, { provide: TratamientosService, useValue: servicio }],
    });
    const f = TestBed.createComponent(TratamientoDialogo);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    const escribir = (sel: string, v: string) => {
      const i = el.querySelector<HTMLInputElement>(sel)!;
      i.value = v;
      i.dispatchEvent(new Event('input'));
    };
    const enviar = async () => {
      el.querySelector('form')!.dispatchEvent(new Event('submit'));
      await f.whenStable();
      f.detectChanges();
    };
    return { f, el, escribir, enviar };
  }
  afterEach(() => {
    document.querySelectorAll('dentapp-tratamiento-dialogo').forEach((n) => n.remove());
    Object.values(servicio).forEach((m) => m.mockReset());
    cerrar.mockReset();
  });

  it('valida nombre (mín. 2), precio y tope de Q 150,000', async () => {
    const { el, escribir, enviar } = await abrir();
    await enviar();
    expect(el.textContent).toContain('Escribe el nombre del tratamiento');
    expect(el.textContent).toContain('Escribe un monto');
    escribir('dentapp-campo input', 'Resina');
    escribir('dentapp-monto-campo input', '150000.01');
    await enviar();
    expect(el.textContent).toContain('El monto supera el máximo permitido (Q 150,000.00).');
    expect(servicio.crear).not.toHaveBeenCalled();
  });

  it('alta: envía nombre, precio con 2 decimales y activo', async () => {
    servicio.crear.mockResolvedValue(t());
    const { escribir, enviar } = await abrir();
    escribir('dentapp-campo input', '  Resina  ');
    escribir('dentapp-monto-campo input', '350');
    await enviar();
    expect(servicio.crear).toHaveBeenCalledWith({ nombre: 'Resina', precioSugerido: '350.00', activo: true });
    expect(cerrar).toHaveBeenCalledWith(t());
  });

  it('edición: envía solo lo que cambió con la versión', async () => {
    servicio.editar.mockResolvedValue(t({ precioSugerido: '250.00' }));
    const { escribir, enviar } = await abrir(t());
    escribir('dentapp-monto-campo input', '250.00');
    await enviar();
    expect(servicio.editar).toHaveBeenCalledWith('t1', 3, { precioSugerido: '250.00' });
  });

  it('409 NOMBRE_DUPLICADO se marca en el campo; 409 de versión cierra con «conflicto»', async () => {
    servicio.editar.mockRejectedValueOnce(errorHttp(409, 'NOMBRE_DUPLICADO')).mockRejectedValueOnce(errorHttp(409, 'VERSION_DESACTUALIZADA'));
    const { el, escribir, enviar } = await abrir(t());
    escribir('dentapp-campo input', 'Otro');
    await enviar();
    expect(el.textContent).toContain('Ya existe un tratamiento con ese nombre.');
    escribir('dentapp-campo input', 'Otro 2');
    await enviar();
    expect(cerrar).toHaveBeenCalledWith('conflicto');
  });
});
