import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { Subject, of } from 'rxjs';
import { AgendaConfigStore } from '../../../core/agenda/agenda-config.store';
import { AgendaService } from '../../../core/agenda/agenda.service';
import { Bloqueo } from '../../../core/agenda/agenda.models';
import { storeFalso } from '../../../../testing/agenda';
import { BloqueoDialogo, DatosBloqueoDialogo } from './bloqueo-dialogo';

const UUID4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const doctores = [{ id: 'd1', nombre: 'Dra. Ana', activo: true }];
const existente: Bloqueo = { id: 'b1', doctorId: null, inicio: '2026-12-24T06:00:00.000Z', fin: '2026-12-25T06:00:00.000Z', tipo: 'FERIADO', motivoTexto: null, origen: 'MOVIL', conflicto: false, version: 3 };

describe('BloqueoDialogo', () => {
  const servicio = { crearBloqueo: vi.fn(), editarBloqueo: vi.fn() };
  // Subjects nuevos por prueba: los componentes de pruebas anteriores no deben reaccionar.
  let backdrop = new Subject<MouseEvent>();
  let teclas = new Subject<KeyboardEvent>();
  const ref = { close: vi.fn(), disableClose: false, backdropClick: () => backdrop, keydownEvents: () => teclas };
  // MatDialogModule provee su propio MatDialog al componente: se espía el prototipo.
  const abrirConfirmar = vi.spyOn(MatDialog.prototype, 'open');

  function crear(bloqueo: Bloqueo | null = null) {
    backdrop = new Subject<MouseEvent>();
    teclas = new Subject<KeyboardEvent>();
    TestBed.configureTestingModule({
      providers: [
        { provide: AgendaService, useValue: servicio },
        { provide: AgendaConfigStore, useValue: storeFalso() },
        { provide: MatDialogRef, useValue: ref },
        { provide: MAT_DIALOG_DATA, useValue: { bloqueo, doctores } satisfies DatosBloqueoDialogo },
      ],
    });
    const f = TestBed.createComponent(BloqueoDialogo);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    return f;
  }
  afterEach(() => {
    backdrop.complete();
    teclas.complete();
    document.querySelectorAll('dentapp-bloqueo-dialogo').forEach((n) => n.remove());
    Object.values(servicio).forEach((m) => m.mockReset());
    ref.close.mockReset();
    abrirConfirmar.mockReset();
  });
  afterAll(() => abrirConfirmar.mockRestore());

  /** Llena el formulario por su API (lo que hace la persona con los controles). */
  const llenar = (f: ReturnType<typeof crear>, v: Record<string, unknown>) => {
    const c = (f.componentInstance as unknown as { f: { patchValue(v: object): void; markAsDirty(): void } }).f;
    c.patchValue(v);
    c.markAsDirty();
    f.detectChanges();
  };
  const guardar = async (f: ReturnType<typeof crear>) => {
    (f.nativeElement as HTMLElement).querySelector('form')!.dispatchEvent(new Event('submit'));
    await f.whenStable();
    f.detectChanges();
  };
  const texto = (f: ReturnType<typeof crear>) => (f.nativeElement as HTMLElement).textContent ?? '';
  const completo = { alcance: 'CLINICA', tipo: 'FERIADO', todoDia: true, desde: '2026-12-24', hasta: '2026-12-25' };

  it('convierte a UTC (hora de Guatemala): todo el día, fin = medianoche del día siguiente', async () => {
    servicio.crearBloqueo.mockResolvedValue({});
    const f = crear();
    llenar(f, completo);
    await guardar(f);
    expect(servicio.crearBloqueo).toHaveBeenCalledWith(
      { doctorId: null, inicio: '2026-12-24T06:00:00.000Z', fin: '2026-12-26T06:00:00.000Z', tipo: 'FERIADO', motivoTexto: null },
      expect.stringMatching(UUID4),
      expect.stringMatching(UUID4),
    );
    expect(ref.close).toHaveBeenCalledWith('guardado');
  });

  it('con horas: 3:00 p. m. a 5:00 p. m. del mismo día en UTC', async () => {
    servicio.crearBloqueo.mockResolvedValue({});
    const f = crear();
    llenar(f, { alcance: 'DOCTOR', doctorId: 'd1', tipo: 'CURSO', todoDia: false, desde: '2026-12-24', horaDesde: 900, hasta: '2026-12-24', horaHasta: 1020 });
    await guardar(f);
    expect(servicio.crearBloqueo.mock.calls[0][0]).toMatchObject({ doctorId: 'd1', inicio: '2026-12-24T21:00:00.000Z', fin: '2026-12-24T23:00:00.000Z', tipo: 'CURSO' });
  });

  it('no envía un formulario incompleto y muestra los textos de validación', async () => {
    const f = crear();
    await guardar(f);
    expect(servicio.crearBloqueo).not.toHaveBeenCalled();
    expect(texto(f)).toContain('Elige el alcance.');
    expect(texto(f)).toContain('Elige el motivo.');
    expect(texto(f)).toContain('Elige la fecha de inicio.');
  });

  it('409 BLOQUEO_CON_CITAS: no cierra, lista las citas con paciente y conserva lo escrito', async () => {
    servicio.crearBloqueo.mockRejectedValue(
      new HttpErrorResponse({
        status: 409,
        error: { codigo: 'BLOQUEO_CON_CITAS', detalle: { citas: [{ id: 'c1', inicio: '2026-12-24T15:00:00.000Z', fin: '2026-12-24T15:30:00.000Z', doctorId: 'd1', pacienteNombre: 'Paciente Prueba' }] } },
      }),
    );
    const f = crear();
    llenar(f, completo);
    await guardar(f);
    expect(ref.close).not.toHaveBeenCalled();
    expect(texto(f)).toContain('No se puede guardar el bloqueo: hay 1 cita en ese horario.');
    expect(texto(f)).toContain('desde la app móvil');
    expect(texto(f)).toContain('Paciente Prueba');
    expect((f.componentInstance as unknown as { f: { value: { desde: string } } }).f.value.desde).toBe('2026-12-24');
    (Array.from((f.nativeElement as HTMLElement).querySelectorAll('button')).find((b) => b.textContent?.includes('Entendido')))!.click();
    f.detectChanges();
    expect(texto(f)).not.toContain('No se puede guardar el bloqueo');
  });

  it('409 VERSION_DESACTUALIZADA al editar: ofrece cargar los datos nuevos (cierra con «recargar»)', async () => {
    servicio.editarBloqueo.mockRejectedValue(new HttpErrorResponse({ status: 409, error: { codigo: 'VERSION_DESACTUALIZADA' } }));
    const f = crear(existente);
    llenar(f, { tipo: 'CURSO' });
    await guardar(f);
    expect(servicio.editarBloqueo).toHaveBeenCalledWith('b1', expect.objectContaining({ tipo: 'CURSO' }), 3, expect.any(String));
    expect(texto(f)).toContain('Otra persona cambió este bloqueo');
    (Array.from((f.nativeElement as HTMLElement).querySelectorAll('button')).find((b) => b.textContent?.includes('Cargar los datos nuevos')))!.click();
    expect(ref.close).toHaveBeenCalledWith('recargar');
  });

  it('BLOQUEO_PASADO muestra su texto', async () => {
    servicio.crearBloqueo.mockRejectedValue(new HttpErrorResponse({ status: 422, error: { codigo: 'BLOQUEO_PASADO' } }));
    const f = crear();
    llenar(f, completo);
    await guardar(f);
    expect(texto(f)).toContain('No se puede bloquear un horario que ya pasó.');
  });

  it('I1: tras un error de red el reintento reutiliza opId e id; si se edita, se renuevan; tras éxito, también', async () => {
    servicio.crearBloqueo.mockRejectedValueOnce(new HttpErrorResponse({ status: 0 })).mockRejectedValueOnce(new HttpErrorResponse({ status: 0 })).mockResolvedValue({});
    const f = crear();
    llenar(f, completo);
    await guardar(f);
    await guardar(f);
    const [, op1, id1] = servicio.crearBloqueo.mock.calls[0];
    const [, op2, id2] = servicio.crearBloqueo.mock.calls[1];
    expect([op2, id2]).toEqual([op1, id1]);
    llenar(f, { hasta: '2026-12-26' });
    await guardar(f);
    const [, op3, id3] = servicio.crearBloqueo.mock.calls[2];
    expect(op3).not.toBe(op1);
    expect(id3).not.toBe(id1);
  });

  it('M3: con cambios, Esc y clic fuera piden confirmación; sin cambios cierran directo', async () => {
    abrirConfirmar.mockReturnValue({ afterClosed: () => of(undefined) } as never);
    const f = crear();
    expect(ref.disableClose).toBe(true);
    teclas.next(new KeyboardEvent('keydown', { key: 'Escape' }));
    await f.whenStable();
    expect(ref.close).toHaveBeenCalledTimes(1);
    ref.close.mockClear();
    llenar(f, { tipo: 'FERIADO' });
    teclas.next(new KeyboardEvent('keydown', { key: 'Escape' }));
    backdrop.next(new MouseEvent('click'));
    await vi.waitFor(() => expect(abrirConfirmar).toHaveBeenCalled());
    expect(ref.close).not.toHaveBeenCalled();
  });

  it('M4: el botón de guardar es submit del formulario (Enter envía)', () => {
    const f = crear();
    const el = f.nativeElement as HTMLElement;
    const form = el.querySelector('form')!;
    const boton = el.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(form.id).toBe('form-bloqueo');
    expect(boton.getAttribute('form')).toBe('form-bloqueo');
    expect(boton.textContent).toContain('Guardar bloqueo');
  });
});
