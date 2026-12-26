import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { of } from 'rxjs';
import { errorHttp } from '../../../testing/expediente';
import { linea, plan } from '../../../testing/plan';
import { EntradaCatalogo } from '../../core/agenda/agenda.models';
import { PlanService } from '../../core/pacientes/plan.service';
import { Tratamiento } from '../../core/pacientes/plan.models';
import { permisosPlan } from '../../core/pacientes/plan.util';
import { DatosLineaDialogo, LineaDialogo } from './linea-dialogo';
import { AccionPlanDialogo, CrearPlanDialogo, DatosAccionPlan, DatosCrearPlan } from './plan-dialogos';

const servicio = { aceptar: vi.fn(), rechazar: vi.fn(), realizar: vi.fn(), corregir: vi.fn(), quitarLinea: vi.fn(), crear: vi.fn() };
const cerrar = vi.fn();

function montar<T>(componente: new () => T, datos: object, sel: string) {
  TestBed.configureTestingModule({
    providers: [{ provide: MAT_DIALOG_DATA, useValue: datos }, { provide: MatDialogRef, useValue: { close: cerrar, disableClose: false } }, { provide: PlanService, useValue: servicio }],
  });
  const f = TestBed.createComponent(componente);
  document.body.appendChild(f.nativeElement);
  f.detectChanges();
  const el = f.nativeElement as HTMLElement;
  const escribir = (s: string, v: string, i = 0) => {
    const x = el.querySelectorAll<HTMLInputElement>(s)[i];
    x.value = v;
    x.dispatchEvent(new Event('input'));
  };
  const enviar = async () => {
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await f.whenStable();
    f.detectChanges();
  };
  void sel;
  return { f, el, escribir, enviar };
}
afterEach(() => {
  document.querySelectorAll('dentapp-accion-plan-dialogo, dentapp-linea-dialogo, dentapp-crear-plan-dialogo').forEach((n) => n.remove());
  Object.values(servicio).forEach((m) => m.mockReset());
  cerrar.mockReset();
});

const trat: Tratamiento = { id: 'c1', nombre: 'Resina', precioSugerido: '350.00', activo: true, version: 1, creadoEn: '', actualizadoEn: '' };

describe('AccionPlanDialogo', () => {
  const datos = (extra: Partial<DatosAccionPlan>): DatosAccionPlan => ({ tipo: 'aceptar', plan: plan(), ...extra });

  it('aceptar: envía el medio elegido con opId y versión', async () => {
    servicio.aceptar.mockResolvedValue(plan({ estado: 'ACEPTADO' }));
    const { enviar } = montar(AccionPlanDialogo, datos({}), '');
    await enviar();
    expect(servicio.aceptar).toHaveBeenCalledWith('p1', expect.stringMatching(/^[0-9a-f-]{36}$/), 2, 'EN_PERSONA');
    expect(cerrar).toHaveBeenCalledWith(expect.objectContaining({ estado: 'ACEPTADO' }));
  });

  it('realizar: reintentar tras un fallo de red reutiliza el opId (el diálogo se cierra al tener éxito, la acción siguiente abre otro)', async () => {
    servicio.realizar.mockRejectedValueOnce(errorHttp(0)).mockResolvedValue(plan({ estado: 'ACEPTADO' }));
    const { enviar } = montar(AccionPlanDialogo, datos({ tipo: 'realizar', plan: plan({ estado: 'ACEPTADO' }), linea: linea() }), '');
    await enviar();
    await enviar();
    const [op1, op2] = servicio.realizar.mock.calls.map((c) => c[2]);
    expect(servicio.realizar).toHaveBeenCalledTimes(2);
    expect(op2).toBe(op1);
    expect(cerrar).toHaveBeenCalledTimes(1);
  });

  it('rechazar: exige motivo; «Otro» exige detalle', async () => {
    const motivos = [{ id: 'm1', nombre: 'Precio', pideTexto: false, activo: true }, { id: 'm2', nombre: 'Otro', pideTexto: true, activo: true }] as EntradaCatalogo[];
    servicio.rechazar.mockResolvedValue(plan({ estado: 'RECHAZADO' }));
    const { f, el, enviar } = montar(AccionPlanDialogo, datos({ tipo: 'rechazar', motivos }), '');
    await enviar();
    expect(servicio.rechazar).not.toHaveBeenCalled();
    expect(el.textContent).toContain('Elige un motivo.');
    f.componentInstance['motivoId'].setValue('m2');
    f.detectChanges();
    await enviar();
    expect(servicio.rechazar).not.toHaveBeenCalled();
    expect(el.textContent).toContain('Escribe el detalle');
    f.componentInstance['motivoId'].setValue('m1');
    f.detectChanges();
    await enviar();
    expect(servicio.rechazar).toHaveBeenCalledWith('p1', expect.any(String), 2, 'm1', undefined);
  });

  it('rechazar sin motivos en el catálogo: avisa y no envía', async () => {
    const { el, enviar } = montar(AccionPlanDialogo, datos({ tipo: 'rechazar', motivos: [] }), '');
    expect(el.textContent).toContain('No hay motivos de rechazo disponibles');
    await enviar();
    expect(servicio.rechazar).not.toHaveBeenCalled();
  });

  it('quitar: motivo obligatorio de 3+ caracteres', async () => {
    servicio.quitarLinea.mockResolvedValue(plan());
    const { el, escribir, enviar } = montar(AccionPlanDialogo, datos({ tipo: 'quitar', linea: linea() }), '');
    await enviar();
    expect(servicio.quitarLinea).not.toHaveBeenCalled();
    expect(el.textContent).toContain('mínimo 3 caracteres');
    escribir('dentapp-campo input', 'Duplicada');
    await enviar();
    expect(servicio.quitarLinea).toHaveBeenCalledWith('p1', 'l1', expect.any(String), 2, 'Duplicada');
  });

  it('realizar: la fecha no puede ser futura y muestra el cargo que se generará', async () => {
    servicio.realizar.mockResolvedValue(plan());
    const { el, escribir, enviar } = montar(AccionPlanDialogo, datos({ tipo: 'realizar', plan: plan({ estado: 'ACEPTADO' }), linea: linea() }), '');
    expect(el.textContent).toContain('Se generará un cargo de Q\u00A0300.00');
    escribir('dentapp-campo input', '2999-01-01');
    await enviar();
    expect(servicio.realizar).not.toHaveBeenCalled();
    expect(el.textContent).toContain('no puede ser futura');
  });

  it('corregir: motivo obligatorio y monto con tope de Q 150,000', async () => {
    servicio.corregir.mockResolvedValue(plan());
    const { el, escribir, enviar } = montar(AccionPlanDialogo, datos({ tipo: 'corregir', plan: plan({ estado: 'ACEPTADO' }), linea: linea({ estado: 'REALIZADA' }) }), '');
    expect(el.textContent).toContain('Se anulará el cargo anterior y se creará otro.');
    await enviar();
    expect(servicio.corregir).not.toHaveBeenCalled();
    escribir('dentapp-campo input', 'Error de monto');
    escribir('dentapp-monto-campo input', '150000.01');
    await enviar();
    expect(servicio.corregir).not.toHaveBeenCalled();
    escribir('dentapp-monto-campo input', '250');
    await enviar();
    expect(servicio.corregir).toHaveBeenCalledWith('p1', 'l1', expect.any(String), 2, { motivo: 'Error de monto', realizadaEn: undefined, montoCobrar: '250.00' });
  });

  it('409 CARGO_CON_PAGOS se muestra en el diálogo; un 409 de versión cierra pidiendo recargar; el reintento conserva opId', async () => {
    servicio.corregir.mockRejectedValueOnce(errorHttp(409, 'CARGO_CON_PAGOS')).mockRejectedValueOnce(errorHttp(409, 'VERSION_DESACTUALIZADA'));
    const { el, escribir, enviar } = montar(AccionPlanDialogo, datos({ tipo: 'corregir', plan: plan({ estado: 'ACEPTADO' }), linea: linea({ estado: 'REALIZADA' }) }), '');
    escribir('dentapp-campo input', 'Error');
    await enviar();
    expect(el.textContent).toContain('El cargo ya tiene pagos. Anula el pago primero');
    await enviar();
    expect(servicio.corregir.mock.calls[1][2]).toBe(servicio.corregir.mock.calls[0][2]);
    expect(cerrar).toHaveBeenCalledWith({ desactualizado: expect.stringContaining('Actualizamos los datos') });
  });
});

describe('LineaDialogo', () => {
  const d = (rol: 'DOCTOR' | 'ASISTENTE', extra: Partial<DatosLineaDialogo> = {}): DatosLineaDialogo => ({ tratamientos: [trat], permisos: permisosPlan(rol), ...extra });

  it('la asistente ve precio, descuento y a cobrar en solo lectura con la ayuda', () => {
    const { el } = montar(LineaDialogo, d('ASISTENTE'), '');
    const campos = [...el.querySelectorAll<HTMLInputElement>('dentapp-monto-campo input')];
    expect(campos).toHaveLength(3);
    expect(campos.every((c) => c.readOnly)).toBe(true);
    expect(el.textContent).toContain('Solo doctor o encargada cambian precios.');
  });

  it('la asistente guarda con precios de catálogo: no envía precio ni descuento', () => {
    const { f, el } = montar(LineaDialogo, d('ASISTENTE'), '');
    f.componentInstance['elegir'](trat);
    f.detectChanges();
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    expect(cerrar).toHaveBeenCalledWith({ nombre: 'Resina', entrada: { catalogoId: 'c1' } });
  });

  it('el doctor: editar el descuento recalcula a cobrar y pide motivo; sin motivo no guarda', async () => {
    const { f, el, escribir, enviar } = montar(LineaDialogo, d('DOCTOR'), '');
    f.componentInstance['elegir'](trat);
    f.detectChanges();
    escribir('dentapp-monto-campo input', '50', 1);
    f.detectChanges();
    const montos = [...el.querySelectorAll<HTMLInputElement>('dentapp-monto-campo input')].map((i) => i.value);
    expect(montos).toEqual(['350.00', '50', '300.00']);
    expect(el.textContent).toContain('Motivo del precio o descuento');
    await enviar();
    expect(cerrar).not.toHaveBeenCalled();
    expect(el.textContent).toContain('mínimo 3 caracteres');
    escribir('dentapp-campo input', 'Convenio', 2);
    await enviar();
    expect(cerrar).toHaveBeenCalledWith({
      nombre: 'Resina',
      entrada: { catalogoId: 'c1', precio: '350.00', descuento: '50.00', montoCobrar: '300.00', precioMotivo: 'Convenio' },
    });
  });

  it('editar «a cobrar» recalcula el descuento', () => {
    const { f, el, escribir } = montar(LineaDialogo, d('DOCTOR'), '');
    f.componentInstance['elegir'](trat);
    escribir('dentapp-monto-campo input', '320', 2);
    f.detectChanges();
    expect([...el.querySelectorAll<HTMLInputElement>('dentapp-monto-campo input')].map((i) => i.value)).toEqual(['350.00', '30.00', '320']);
  });

  it('sin tratamiento elegido no guarda', async () => {
    const { el, enviar } = montar(LineaDialogo, d('DOCTOR'), '');
    await enviar();
    expect(cerrar).not.toHaveBeenCalled();
    expect(el.textContent).toContain('Elige un tratamiento de la lista.');
  });

  it('en edición solo envía lo que cambió y no pide motivo si el precio no cambió', async () => {
    const { escribir, enviar } = montar(LineaDialogo, d('DOCTOR', { linea: linea() }), '');
    escribir('dentapp-campo input', '16, 26', 0);
    await enviar();
    expect(cerrar).toHaveBeenCalledWith({ nombre: 'Resina oclusal', entrada: { catalogoId: 'c1', piezas: [16, 26] } });
  });
});

describe('CrearPlanDialogo', () => {
  const datos: DatosCrearPlan = { pacienteId: 'pac', tratamientos: [trat], doctores: [{ id: 'd1', nombre: 'Dr. Ruiz' }], doctorPorDefecto: 'd1', permisos: permisosPlan('DOCTOR') };

  it('sin líneas no guarda', async () => {
    const { el, enviar } = montar(CrearPlanDialogo, datos, '');
    await enviar();
    expect(servicio.crear).not.toHaveBeenCalled();
    expect(el.textContent).toContain('Agrega al menos un tratamiento.');
  });

  it('con una línea crea el plan con opId e id de cliente', async () => {
    servicio.crear.mockResolvedValue(plan());
    const abrir = vi.spyOn(MatDialog.prototype, 'open').mockReturnValue({ afterClosed: () => of({ nombre: 'Resina', entrada: { catalogoId: 'c1' } }) } as never);
    const { f, el, enviar } = montar(CrearPlanDialogo, datos, '');
    [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Agregar tratamiento')!.click();
    f.detectChanges();
    await enviar();
    abrir.mockRestore();
    expect(servicio.crear).toHaveBeenCalledWith('pac', expect.objectContaining({ doctorTratanteId: 'd1', lineas: [{ catalogoId: 'c1' }], opId: expect.any(String), id: expect.any(String) }));
  });

  it('409 PLAN_ACTIVO_EXISTE ofrece «Abrir ese plan»', async () => {
    const id = '0b8f3c52-1c5e-4c1d-8a3e-5d9a7f2b6c44';
    servicio.crear.mockRejectedValue(errorHttp(409, 'PLAN_ACTIVO_EXISTE', { planId: id }));
    const abrir = vi.spyOn(MatDialog.prototype, 'open').mockReturnValue({ afterClosed: () => of({ nombre: 'Resina', entrada: { catalogoId: 'c1' } }) } as never);
    const { f, el, enviar } = montar(CrearPlanDialogo, datos, '');
    [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Agregar tratamiento')!.click();
    f.detectChanges();
    await enviar();
    abrir.mockRestore();
    expect(el.textContent).toContain('ya tiene un plan propuesto o aceptado');
    [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Abrir ese plan')!.click();
    expect(cerrar).toHaveBeenCalledWith({ abrirPlanId: id });
  });
});
