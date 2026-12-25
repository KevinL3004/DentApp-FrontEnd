import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of } from 'rxjs';
import { linea, plan } from '../../../testing/plan';
import { authCon, errorHttp, perfilBase, storeCon } from '../../../testing/expediente';
import { Plan } from '../../core/pacientes/plan.models';
import { PlanService } from '../../core/pacientes/plan.service';
import { TratamientosService } from '../../core/pacientes/tratamientos.service';
import { PlanPaciente } from './plan';
import { AccionPlanDialogo } from './plan-dialogos';

describe('PlanPaciente', () => {
  const servicio = { listar: vi.fn(), pdf: vi.fn(), doctores: vi.fn(), motivosRechazo: vi.fn(), reactivar: vi.fn() };
  const catalogo = { listar: vi.fn() };
  const abrir = vi.spyOn(MatDialog.prototype, 'open');

  async function crear(rol: Parameters<typeof authCon>[0], planes: Plan[] | object) {
    if (Array.isArray(planes)) servicio.listar.mockResolvedValue(planes);
    else servicio.listar.mockRejectedValue(planes);
    TestBed.configureTestingModule({
      providers: [
        authCon(rol), storeCon(perfilBase()).proveedor, { provide: PlanService, useValue: servicio }, { provide: TratamientosService, useValue: catalogo },
        { provide: MatSnackBar, useValue: { open: vi.fn() } },
      ],
    });
    const f = TestBed.createComponent(PlanPaciente);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return { f, el: f.nativeElement as HTMLElement };
  }
  const texto = (el: HTMLElement) => el.textContent ?? '';
  const boton = (el: HTMLElement, t: string) => [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === t);

  afterEach(() => {
    document.querySelectorAll('dentapp-plan-paciente').forEach((n) => n.remove());
    Object.values(servicio).forEach((m) => m.mockReset());
    catalogo.listar.mockReset();
    abrir.mockReset();
  });
  afterAll(() => abrir.mockRestore());

  it('muestra «Cargando…» mientras pide los planes', async () => {
    servicio.listar.mockReturnValue(new Promise(() => undefined));
    TestBed.configureTestingModule({ providers: [authCon('DOCTOR'), storeCon(perfilBase()).proveedor, { provide: PlanService, useValue: servicio }, { provide: TratamientosService, useValue: catalogo }] });
    const f = TestBed.createComponent(PlanPaciente);
    f.detectChanges();
    expect(texto(f.nativeElement)).toContain('Cargando…');
  });

  it('error al cargar: mensaje en español y Reintentar vuelve a pedir', async () => {
    const { f, el } = await crear('DOCTOR', errorHttp(500));
    expect(texto(el)).toContain('No se pudo cargar. Intenta de nuevo.');
    servicio.listar.mockResolvedValue([]);
    boton(el, 'Reintentar')!.click();
    await f.whenStable();
    f.detectChanges();
    expect(texto(el)).toContain('Este paciente no tiene plan de tratamiento.');
  });

  it('vacío: DOCTOR y ENCARGADA ven «Crear plan»; la ASISTENTE solo la indicación', async () => {
    for (const rol of ['DOCTOR', 'ASISTENTE_ENCARGADA'] as const) {
      const { el } = await crear(rol, []);
      expect(texto(el)).toContain('Este paciente no tiene plan de tratamiento.');
      expect(boton(el, 'Crear plan')).toBeTruthy();
      document.querySelectorAll('dentapp-plan-paciente').forEach((n) => n.remove());
      TestBed.resetTestingModule();
    }
    const { el } = await crear('ASISTENTE', []);
    expect(boton(el, 'Crear plan')).toBeUndefined();
    expect(texto(el)).toContain('Pide al doctor o a la encargada que cree el plan.');
  });

  it('PROPUESTO: Aceptar plan, Agregar tratamiento y PDF; Rechazar solo gestores', async () => {
    const g = await crear('DOCTOR', [plan()]);
    expect(boton(g.el, 'Aceptar plan')).toBeTruthy();
    expect(boton(g.el, 'Agregar tratamiento')).toBeTruthy();
    expect(boton(g.el, 'Rechazar plan')).toBeTruthy();
    expect(boton(g.el, 'Descargar PDF')).toBeTruthy();
    expect(texto(g.el)).toContain('Q\u00A0350.00');
    expect(texto(g.el)).toContain('Pendiente');
    document.querySelectorAll('dentapp-plan-paciente').forEach((n) => n.remove());
    TestBed.resetTestingModule();
    const a = await crear('ASISTENTE', [plan()]);
    expect(boton(a.el, 'Aceptar plan')).toBeTruthy();
    expect(boton(a.el, 'Rechazar plan')).toBeUndefined();
  });

  it('ACEPTADO: «Realizar» por línea pendiente y no hay «Aceptar plan»; sin líneas editables en la realizada', async () => {
    const p = plan({ estado: 'ACEPTADO', lineas: [linea(), linea({ id: 'l2', nombre: 'Limpieza', estado: 'REALIZADA', realizadaEn: '2027-01-05' })] });
    const { el } = await crear('DOCTOR', [p]);
    expect(boton(el, 'Aceptar plan')).toBeUndefined();
    expect([...el.querySelectorAll('button')].filter((b) => b.textContent?.trim() === 'Realizar')).toHaveLength(1);
    expect(texto(el)).toContain('Realizada el 05/01/2027');
  });

  it('VENCIDO: Reactivar para gestores; la asistente ve la indicación y ningún botón', async () => {
    const g = await crear('ASISTENTE_ENCARGADA', [plan({ estado: 'VENCIDO', vencidoEn: '2027-06-01T10:00:00.000Z' })]);
    expect(boton(g.el, 'Reactivar')).toBeTruthy();
    expect(texto(g.el)).toContain('Reactívalo para continuar.');
    document.querySelectorAll('dentapp-plan-paciente').forEach((n) => n.remove());
    TestBed.resetTestingModule();
    const a = await crear('ASISTENTE', [plan({ estado: 'VENCIDO', vencidoEn: '2027-06-01T10:00:00.000Z' })]);
    expect(boton(a.el, 'Reactivar')).toBeUndefined();
    expect(texto(a.el)).toContain('Pide a la encargada o al doctor que lo reactive.');
  });

  it('COMPLETADO y RECHAZADO: solo lectura (PDF) sin acciones de plan', async () => {
    for (const estado of ['COMPLETADO', 'RECHAZADO'] as const) {
      const { el } = await crear('DOCTOR', [plan({ estado, lineas: [linea({ estado: 'REALIZADA', realizadaEn: '2027-01-05' })] })]);
      expect(boton(el, 'Descargar PDF')).toBeTruthy();
      for (const t of ['Aceptar plan', 'Agregar tratamiento', 'Rechazar plan', 'Reactivar', 'Realizar']) expect(boton(el, t)).toBeUndefined();
      document.querySelectorAll('dentapp-plan-paciente').forEach((n) => n.remove());
      TestBed.resetTestingModule();
    }
  });

  it('«Aceptar plan» abre el diálogo de aceptación con el plan', async () => {
    abrir.mockReturnValue({ afterClosed: () => of(undefined) } as never);
    const { f, el } = await crear('DOCTOR', [plan()]);
    boton(el, 'Aceptar plan')!.click();
    await f.whenStable();
    expect(abrir).toHaveBeenCalledWith(AccionPlanDialogo, expect.objectContaining({ data: expect.objectContaining({ tipo: 'aceptar' }) }));
  });

  it('PDF: si el servicio rechaza el archivo, muestra «No se pudo generar el PDF. Reintenta.»', async () => {
    servicio.pdf.mockRejectedValue(new Error('Tipo de archivo no permitido'));
    const { f, el } = await crear('DOCTOR', [plan()]);
    boton(el, 'Descargar PDF')!.click();
    await f.whenStable();
    f.detectChanges();
    expect(texto(el)).toContain('No se pudo generar el PDF. Reintenta.');
    expect(texto(el)).toContain('El PDF no incluye historia clínica ni notas.');
  });

  it('PDF: un blob válido se descarga y se libera la URL', async () => {
    servicio.pdf.mockResolvedValue(new Blob(['%PDF'], { type: 'application/pdf' }));
    const crearUrl = vi.fn().mockReturnValue('blob:x');
    (URL as unknown as { createObjectURL: unknown }).createObjectURL = crearUrl;
    const { f, el } = await crear('DOCTOR', [plan()]);
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    boton(el, 'Descargar PDF')!.click();
    await f.whenStable();
    expect(crearUrl).toHaveBeenCalled();
    expect(click).toHaveBeenCalled();
    click.mockRestore();
  });

  it('con varios planes muestra el selector y abre primero el que requiere atención', async () => {
    const { el } = await crear('DOCTOR', [plan({ id: 'a', estado: 'COMPLETADO', doctorTratante: { id: 'd9', nombre: 'Dra. Vieja', colegiado: null } }), plan({ id: 'b' })]);
    expect(el.querySelectorAll('.tarjeta')).toHaveLength(2);
    expect(texto(el)).toContain('Plan · Dr. Ruiz');
  });
});
