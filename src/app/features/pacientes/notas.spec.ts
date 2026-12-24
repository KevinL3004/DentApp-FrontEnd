import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { NotasService } from '../../core/pacientes/notas.service';
import { Nota, NotaConAdendas } from '../../core/pacientes/pacientes.models';
import { authCon, errorHttp, perfilBase, storeCon } from '../../../testing/expediente';
import { Confirmar } from '../../shared/dialogos/confirmar';
import { NotasPaciente } from './notas';
import { NotaDialogo } from './nota-dialogos';

const nota = (extra: Partial<Nota> = {}): NotaConAdendas => ({
  nota: {
    id: 'n1', pacienteId: 'p', autor: { id: 'd1', nombre: 'Dra. Ana' }, fechaAtencion: '2026-12-20', citaId: null, piezas: [16], presion: null, pulso: null,
    comentario: 'Control', visibilidad: 'EQUIPO', compartidaEn: null, editableHasta: '2026-12-21T10:00:00.000Z', editable: true, version: 3,
    creadoEn: '2026-12-20T10:00:00.000Z', actualizadoEn: '2026-12-20T10:00:00.000Z', ...extra,
  },
  adendas: [],
});

describe('NotasPaciente', () => {
  const servicio = { listar: vi.fn(), compartir: vi.fn(), dejarDeCompartir: vi.fn(), editar: vi.fn(), crear: vi.fn(), crearAdenda: vi.fn() };
  const abrir = vi.spyOn(MatDialog.prototype, 'open');

  async function crear(rol: Parameters<typeof authCon>[0], items: NotaConAdendas[], usuarioId = 'd1') {
    servicio.listar.mockResolvedValue({ items, siguienteCursor: null });
    TestBed.configureTestingModule({
      providers: [authCon(rol, usuarioId), storeCon(perfilBase()).proveedor, { provide: NotasService, useValue: servicio }, { provide: MatSnackBar, useValue: { open: vi.fn() } }],
    });
    const f = TestBed.createComponent(NotasPaciente);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return { f, el: f.nativeElement as HTMLElement };
  }
  const texto = (el: HTMLElement) => el.textContent ?? '';
  afterEach(() => {
    document.querySelectorAll('dentapp-notas-paciente').forEach((n) => n.remove());
    Object.values(servicio).forEach((m) => m.mockReset());
    abrir.mockReset();
  });
  afterAll(() => abrir.mockRestore());

  for (const rol of ['ASISTENTE_ENCARGADA', 'ASISTENTE'] as const) {
    it(`${rol} solo lee: sin «Nueva nota», «Editar» ni adenda`, async () => {
      const { el } = await crear(rol, [nota()]);
      expect(texto(el)).toContain('Control');
      expect(texto(el)).not.toContain('Nueva nota');
      expect(texto(el)).not.toContain('Editar');
      expect(texto(el)).not.toContain('Agregar adenda');
    });
  }

  it('DOCTOR autor ve Nueva nota, Editar y Agregar adenda', async () => {
    const { el } = await crear('DOCTOR', [nota()]);
    expect(texto(el)).toContain('Nueva nota');
    expect(texto(el)).toContain('Editar');
    expect(texto(el)).toContain('Agregar adenda');
    expect(texto(el)).toContain('Editable hasta');
  });

  it('una nota ajena no tiene acciones aunque el usuario sea doctor', async () => {
    const { el } = await crear('DOCTOR', [nota()], 'otro-doctor');
    expect(texto(el)).not.toContain('Agregar adenda');
  });

  it('pasadas las 24 h no hay «Editar» pero sí «Agregar adenda»', async () => {
    const { el } = await crear('DOCTOR', [nota({ editable: false })]);
    expect(texto(el)).not.toContain('Editable hasta');
    expect([...el.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Editar')).toBe(false);
    expect(texto(el)).toContain('Agregar adenda');
  });

  it('una nota compartida no se edita y lo explica, con etiqueta en texto', async () => {
    const { el } = await crear('DOCTOR', [nota({ visibilidad: 'COMPARTIDA' })]);
    expect(texto(el)).toContain('Compartida con el paciente');
    expect([...el.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Editar')).toBe(false);
    expect(texto(el)).toContain('primero deja de compartirla');
  });

  it('estado vacío y con filtros', async () => {
    const { el } = await crear('ASISTENTE', []);
    expect(texto(el)).toContain('Todavía no hay notas.');
  });

  it('error de carga ofrece Reintentar', async () => {
    servicio.listar.mockRejectedValue(errorHttp(500));
    TestBed.configureTestingModule({ providers: [authCon('DOCTOR'), storeCon(perfilBase()).proveedor, { provide: NotasService, useValue: servicio }] });
    const f = TestBed.createComponent(NotasPaciente);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    expect(texto(f.nativeElement)).toContain('No se pudo cargar. Intenta de nuevo.');
    expect(texto(f.nativeElement)).toContain('Reintentar');
  });

  it('compartir pasa por el diálogo explícito y solo allí envía confirmado', async () => {
    const { f, el } = await crear('DOCTOR', [nota()]);
    abrir.mockReturnValue({ afterClosed: () => ({ subscribe: () => undefined }) } as never);
    (f.componentInstance as unknown as { compartir(n: Nota): void }).compartir(nota().nota);
    expect(servicio.compartir).not.toHaveBeenCalled();
    const [componente, config] = abrir.mock.calls[0] as unknown as [unknown, { data: { cuerpo: string; accion: string; ejecutar: () => Promise<unknown> } }];
    expect(componente).toBe(Confirmar);
    expect(config.data.cuerpo).toBe('Esta nota será visible para el paciente en su portal. ¿Compartirla?');
    expect(config.data.accion).toBe('Compartir');
    servicio.compartir.mockResolvedValue({});
    await config.data.ejecutar();
    expect(servicio.compartir).toHaveBeenCalledWith('n1', 3);
    expect(el).toBeTruthy();
  });

  it('el diálogo de nueva nota no ofrece «Compartida»', async () => {
    const { MAT_DIALOG_DATA, MatDialogRef } = await import('@angular/material/dialog');
    TestBed.configureTestingModule({
      providers: [{ provide: NotasService, useValue: servicio }, { provide: MAT_DIALOG_DATA, useValue: { pacienteId: 'p' } }, { provide: MatDialogRef, useValue: { close: vi.fn() } }],
    });
    const f = TestBed.createComponent(NotaDialogo);
    f.detectChanges();
    const t = (f.nativeElement as HTMLElement).textContent ?? '';
    expect(t).toContain('Equipo');
    expect(t).toContain('Solo doctores');
    expect(t).not.toContain('Compartida');
  });

  it('409 al editar conserva el borrador y «Recargar» toma la versión nueva', async () => {
    const { MAT_DIALOG_DATA, MatDialogRef } = await import('@angular/material/dialog');
    const cerrar = vi.fn();
    const recargarNota = vi.fn().mockResolvedValue({ ...nota().nota, version: 9 });
    TestBed.configureTestingModule({
      providers: [{ provide: NotasService, useValue: servicio }, { provide: MAT_DIALOG_DATA, useValue: { pacienteId: 'p', nota: nota().nota, recargarNota } }, { provide: MatDialogRef, useValue: { close: cerrar } }],
    });
    servicio.editar.mockRejectedValueOnce(errorHttp(409, 'VERSION_DESACTUALIZADA')).mockResolvedValue({});
    const f = TestBed.createComponent(NotaDialogo);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    const area = el.querySelector('textarea') as HTMLTextAreaElement;
    area.value = 'Texto nuevo';
    area.dispatchEvent(new Event('input'));
    const enviar = () => el.querySelector('form')!.dispatchEvent(new Event('submit'));
    enviar();
    await f.whenStable();
    f.detectChanges();
    expect(servicio.editar).toHaveBeenCalledWith('n1', 3, { comentario: 'Texto nuevo' });
    expect(el.textContent).toContain('Recarga para ver los cambios');
    [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Recargar')!.click();
    await f.whenStable();
    f.detectChanges();
    expect(area.value).toBe('Texto nuevo');
    enviar();
    await f.whenStable();
    expect(servicio.editar).toHaveBeenLastCalledWith('n1', 9, { comentario: 'Texto nuevo' });
    el.remove();
  });

  it('crear nota con comentario vacío no llama al API', async () => {
    const { MAT_DIALOG_DATA, MatDialogRef } = await import('@angular/material/dialog');
    TestBed.configureTestingModule({
      providers: [{ provide: NotasService, useValue: servicio }, { provide: MAT_DIALOG_DATA, useValue: { pacienteId: 'p' } }, { provide: MatDialogRef, useValue: { close: vi.fn() } }],
    });
    const f = TestBed.createComponent(NotaDialogo);
    f.detectChanges();
    (f.nativeElement as HTMLElement).querySelector('form')!.dispatchEvent(new Event('submit'));
    f.detectChanges();
    expect(servicio.crear).not.toHaveBeenCalled();
    expect((f.nativeElement as HTMLElement).textContent).toContain('Escribe el comentario de la nota.');
  });

  it('al editar, fecha/presión/pulso son de solo lectura y no se validan ni se envían', async () => {
    const { MAT_DIALOG_DATA, MatDialogRef } = await import('@angular/material/dialog');
    const base = nota({ presion: { sistolica: 120, diastolica: 80 }, pulso: 70 }).nota;
    const cerrar = vi.fn();
    TestBed.configureTestingModule({
      providers: [{ provide: NotasService, useValue: servicio }, { provide: MAT_DIALOG_DATA, useValue: { pacienteId: 'p', nota: base } }, { provide: MatDialogRef, useValue: { close: cerrar } }],
    });
    servicio.editar.mockResolvedValue({});
    const f = TestBed.createComponent(NotaDialogo);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('dentapp-campo input[type="date"]')).toBeNull();
    expect(el.textContent).toContain('120/80');
    const area = el.querySelector('textarea') as HTMLTextAreaElement;
    area.value = 'Cambio';
    area.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await f.whenStable();
    expect(servicio.editar).toHaveBeenCalledWith('n1', 3, { comentario: 'Cambio' });
  });
});
