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
import { AccionPlanDialogo, CrearPlanDialogo } from './plan-dialogos';
import { LineaListaParaEnviar } from './linea-dialogo';

describe('PlanPaciente', () => {
  const servicio = { listar: vi.fn(), pdf: vi.fn(), opciones: vi.fn(), reactivar: vi.fn(), editarLinea: vi.fn(), agregarLinea: vi.fn() };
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

  it('vacío: los tres roles (también la ASISTENTE) ven «Crear plan»', async () => {
    for (const rol of ['DOCTOR', 'ASISTENTE_ENCARGADA', 'ASISTENTE'] as const) {
      const { el } = await crear(rol, []);
      expect(texto(el)).toContain('Este paciente no tiene plan de tratamiento.');
      expect(boton(el, 'Crear plan')).toBeTruthy();
      expect(texto(el)).not.toContain('Pide al doctor o a la encargada');
      document.querySelectorAll('dentapp-plan-paciente').forEach((n) => n.remove());
      TestBed.resetTestingModule();
    }
  });

  it('la ASISTENTE crea un plan con los doctores de GET /planes/opciones (no de la configuración de la agenda)', async () => {
    abrir.mockReturnValue({ afterClosed: () => of(undefined) } as never);
    servicio.opciones.mockResolvedValue({ doctores: [{ id: 'd1', nombre: 'Dr. Ruiz' }, { id: 'd2', nombre: 'Dra. Paz' }], motivosRechazo: [] });
    catalogo.listar.mockResolvedValue([]);
    const { f, el } = await crear('ASISTENTE', []);
    boton(el, 'Crear plan')!.click();
    await f.whenStable();
    expect(servicio.opciones).toHaveBeenCalledTimes(1);
    expect(abrir).toHaveBeenCalledWith(CrearPlanDialogo, expect.objectContaining({ data: expect.objectContaining({ doctores: [{ id: 'd1', nombre: 'Dr. Ruiz' }, { id: 'd2', nombre: 'Dra. Paz' }], doctorPorDefecto: null }) }));
  });

  it('crear plan sin doctores activos avisa y no abre el diálogo', async () => {
    servicio.opciones.mockResolvedValue({ doctores: [], motivosRechazo: [] });
    catalogo.listar.mockResolvedValue([]);
    const { f, el } = await crear('ASISTENTE', []);
    boton(el, 'Crear plan')!.click();
    await f.whenStable();
    f.detectChanges();
    expect(abrir).not.toHaveBeenCalled();
    expect(texto(el)).toContain('No hay doctores activos para asignar el plan.');
  });

  it('la ASISTENTE rechaza un plan con los motivos de GET /planes/opciones (incluido «Otro» con pideTexto)', async () => {
    abrir.mockReturnValue({ afterClosed: () => of(undefined) } as never);
    const motivosRechazo = [{ id: 'm1', nombre: 'Precio', pideTexto: false }, { id: 'm2', nombre: 'Otro', pideTexto: true }];
    servicio.opciones.mockResolvedValue({ doctores: [], motivosRechazo });
    const { f, el } = await crear('ASISTENTE', [plan()]);
    boton(el, 'Rechazar plan')!.click();
    await f.whenStable();
    expect(abrir).toHaveBeenCalledWith(AccionPlanDialogo, expect.objectContaining({ data: expect.objectContaining({ tipo: 'rechazar', motivos: motivosRechazo }) }));
  });

  it('realizar: la ASISTENTE también recibe la lista de doctores', async () => {
    abrir.mockReturnValue({ afterClosed: () => of(undefined) } as never);
    servicio.opciones.mockResolvedValue({ doctores: [{ id: 'd1', nombre: 'Dr. Ruiz' }], motivosRechazo: [] });
    const { f, el } = await crear('ASISTENTE', [plan({ estado: 'ACEPTADO' })]);
    boton(el, 'Realizar')!.click();
    await f.whenStable();
    expect(abrir).toHaveBeenCalledWith(AccionPlanDialogo, expect.objectContaining({ data: expect.objectContaining({ tipo: 'realizar', doctores: [{ id: 'd1', nombre: 'Dr. Ruiz' }] }) }));
  });

  it('si GET /planes/opciones falla, muestra el error y no abre el diálogo de rechazo', async () => {
    servicio.opciones.mockRejectedValue(errorHttp(500));
    const { f, el } = await crear('ASISTENTE', [plan()]);
    boton(el, 'Rechazar plan')!.click();
    await f.whenStable();
    f.detectChanges();
    expect(abrir).not.toHaveBeenCalled();
    expect(texto(el)).toContain('No se pudo cargar. Intenta de nuevo.');
  });

  it('PROPUESTO: Aceptar plan, Agregar tratamiento, Rechazar y PDF para todo el personal', async () => {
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
    expect(boton(a.el, 'Rechazar plan')).toBeTruthy();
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

  describe('idempotencia: el opId no depende de la versión del plan', () => {
    const abrirConfirmar = () => abrir.mockReturnValue({ afterClosed: () => of(undefined) } as never);

    it('reactivar: reintentar la misma acción tras recargar (versión nueva) reutiliza el opId', async () => {
      abrirConfirmar();
      servicio.reactivar.mockRejectedValueOnce(errorHttp(0)).mockResolvedValue(plan());
      const { f } = await crear('DOCTOR', [plan({ estado: 'VENCIDO' })]);
      const c = f.componentInstance as unknown as { reactivar(p: Plan): void };
      const ejecutar = () => (abrir.mock.calls.at(-1)![1] as { data: { ejecutar: () => Promise<unknown> } }).data.ejecutar();
      c.reactivar(plan({ estado: 'VENCIDO', version: 5 }));
      await expect(ejecutar()).rejects.toBeTruthy();
      c.reactivar(plan({ estado: 'VENCIDO', version: 6 })); // la lista se recargó: otra versión, misma intención
      await ejecutar();
      const [[, op1, v1], [, op2, v2]] = servicio.reactivar.mock.calls;
      expect(op1).toMatch(/^[0-9a-f-]{36}$/);
      expect(op2).toBe(op1);
      expect([v1, v2]).toEqual([5, 6]);
    });

    it('reactivar con éxito dos veces seguidas en la misma pantalla usa opId distintos', async () => {
      abrirConfirmar();
      servicio.reactivar.mockResolvedValue(plan());
      const { f } = await crear('DOCTOR', [plan({ estado: 'VENCIDO' })]);
      const c = f.componentInstance as unknown as { reactivar(p: Plan): void };
      const ejecutar = () => (abrir.mock.calls.at(-1)![1] as { data: { ejecutar: () => Promise<unknown> } }).data.ejecutar();
      c.reactivar(plan({ estado: 'VENCIDO', version: 5 }));
      await ejecutar();
      c.reactivar(plan({ estado: 'VENCIDO', version: 5 })); // el plan volvió a vencer con la misma versión visible
      await ejecutar();
      const [[, op1], [, op2]] = servicio.reactivar.mock.calls;
      expect(op1).toMatch(/^[0-9a-f-]{36}$/);
      expect(op2).not.toBe(op1);
    });

    it('guardar la misma línea con éxito dos veces usa opId distintos', async () => {
      servicio.agregarLinea.mockResolvedValue(plan());
      const { f } = await crear('DOCTOR', [plan()]);
      const c = f.componentInstance as unknown as { guardarLinea(p: Plan, l: undefined, e: LineaListaParaEnviar): Promise<void> };
      const entrada = { nombre: 'Resina', entrada: { catalogoId: 'c1', piezas: [16] } } as LineaListaParaEnviar;
      await c.guardarLinea(plan({ version: 2 }), undefined, entrada);
      await c.guardarLinea(plan({ version: 2 }), undefined, entrada);
      const [op1, op2] = servicio.agregarLinea.mock.calls.map((x) => x[1]);
      expect(op2).not.toBe(op1);
    });

    it('guardar una línea: reintentar con otra versión del plan reutiliza el opId; otro contenido lo renueva', async () => {
      servicio.agregarLinea.mockRejectedValueOnce(errorHttp(0)).mockResolvedValue(plan());
      const { f } = await crear('DOCTOR', [plan()]);
      const c = f.componentInstance as unknown as { guardarLinea(p: Plan, l: undefined, e: LineaListaParaEnviar): Promise<void> };
      const entrada = (piezas: number[]) => ({ nombre: 'Resina', entrada: { catalogoId: 'c1', piezas } }) as LineaListaParaEnviar;
      await c.guardarLinea(plan({ version: 2 }), undefined, entrada([16]));
      await c.guardarLinea(plan({ version: 3 }), undefined, entrada([16]));
      await c.guardarLinea(plan({ version: 4 }), undefined, entrada([26]));
      const [op1, op2, op3] = servicio.agregarLinea.mock.calls.map((x) => x[1]);
      expect(op2).toBe(op1);
      expect(op3).not.toBe(op1);
    });
  });

  /** Pide el PDF y devuelve el temporizador de 10 s que programó la pantalla (sin esperar 10 s reales). */
  async function descargarConEspia() {
    servicio.pdf.mockResolvedValue(new Blob(['%PDF'], { type: 'application/pdf' }));
    (URL as unknown as { createObjectURL: unknown }).createObjectURL = vi.fn().mockReturnValue('blob:z');
    const liberar = vi.fn();
    (URL as unknown as { revokeObjectURL: unknown }).revokeObjectURL = liberar;
    const programar = vi.spyOn(globalThis, 'setTimeout');
    const cancelar = vi.spyOn(globalThis, 'clearTimeout');
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const { f, el } = await crear('DOCTOR', [plan()]);
    boton(el, 'Descargar PDF')!.click();
    await f.whenStable();
    const llamada = programar.mock.calls.findIndex((c) => c[1] === 10_000);
    const temporizador = programar.mock.results[llamada].value;
    const restaurar = () => [programar, cancelar, click].forEach((e) => e.mockRestore());
    return { f, liberar, cancelar, temporizador, alarma: programar.mock.calls[llamada][0] as () => void, restaurar };
  }

  it('al destruir la pantalla se cancela el temporizador de la URL del PDF y se libera de inmediato', async () => {
    const { f, liberar, cancelar, temporizador, restaurar } = await descargarConEspia();
    try {
      expect(liberar).not.toHaveBeenCalled();
      f.destroy();
      expect(cancelar).toHaveBeenCalledWith(temporizador);
      expect(liberar).toHaveBeenCalledTimes(1);
      expect(liberar).toHaveBeenCalledWith('blob:z');
    } finally {
      restaurar();
    }
  });

  it('el PDF se libera a los 10 s; si ya se liberó, destruir la pantalla no lo libera otra vez', async () => {
    const { f, liberar, alarma, restaurar } = await descargarConEspia();
    try {
      alarma();
      expect(liberar).toHaveBeenCalledWith('blob:z');
      f.destroy();
      expect(liberar).toHaveBeenCalledTimes(1);
    } finally {
      restaurar();
    }
  });
});
