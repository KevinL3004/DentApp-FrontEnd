import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter } from '@angular/router';
import { HistoriaService } from '../../core/pacientes/historia.service';
import { Historia } from '../../core/pacientes/pacientes.models';
import { authCon, errorHttp, perfilBase, storeCon } from '../../../testing/expediente';
import { HistoriaClinica } from './historia';

const historia = (extra: Partial<Historia> = {}): Historia => ({
  formularioVersion: 1,
  datos: { alergias: { penicilina: { respuesta: 'SI', detalle: 'Rash' } }, motivo: { motivoConsulta: 'Dolor' } },
  alertas: [{ clave: 'ALERGIA_ANTIBIOTICOS', origen: 'AUTO', visiblePaciente: true }],
  version: 5, actualizadoEn: '2026-12-20T10:00:00.000Z', actualizadoPor: { id: 'd1', nombre: 'Dra. Ana' }, ...extra,
});

describe('HistoriaClinica', () => {
  const servicio = { leer: vi.fn(), guardar: vi.fn(), versiones: vi.fn(), version: vi.fn() };

  async function crear(rol: Parameters<typeof authCon>[0], h: Historia | null = historia()) {
    servicio.leer.mockResolvedValue(h);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), authCon(rol), storeCon(perfilBase()).proveedor, { provide: HistoriaService, useValue: servicio }, { provide: MatSnackBar, useValue: { open: vi.fn() } }],
    });
    const f = TestBed.createComponent(HistoriaClinica);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return { f, el: f.nativeElement as HTMLElement };
  }
  const boton = (el: HTMLElement, t: string) => [...el.querySelectorAll('button, a')].find((b) => b.textContent?.trim() === t) as HTMLElement | undefined;
  afterEach(() => {
    document.querySelectorAll('dentapp-historia-clinica').forEach((n) => n.remove());
    Object.values(servicio).forEach((m) => m.mockReset());
  });

  it('ENCARGADA y ASISTENTE leen sin controles de edición ni historial', async () => {
    for (const rol of ['ASISTENTE_ENCARGADA', 'ASISTENTE'] as const) {
      TestBed.resetTestingModule();
      const { el } = await crear(rol);
      expect(el.textContent).toContain('Rash');
      expect(el.textContent).toContain('Solo el doctor edita la historia.');
      expect(boton(el, 'Editar historia')).toBeUndefined();
      expect(boton(el, 'Historial de versiones')).toBeUndefined();
      el.remove();
    }
  });

  it('DOCTOR ve Editar historia e Historial de versiones', async () => {
    const { el } = await crear('DOCTOR');
    expect(boton(el, 'Editar historia')).toBeTruthy();
    expect(boton(el, 'Historial de versiones')).toBeTruthy();
    expect(el.textContent).toContain('versión 5');
  });

  it('sin historia: vacío; solo el doctor puede crearla', async () => {
    const d = await crear('DOCTOR', null);
    expect(d.el.textContent).toContain('Todavía no hay historia clínica.');
    expect(boton(d.el, 'Crear historia')).toBeTruthy();
    d.el.remove();
    TestBed.resetTestingModule();
    const a = await crear('ASISTENTE', null);
    expect(a.el.textContent).toContain('Todavía no hay historia clínica.');
    expect(boton(a.el, 'Crear historia')).toBeUndefined();
  });

  it('crear la primera historia guarda con versionEsperada 0 y sin textos vacíos', async () => {
    servicio.guardar.mockResolvedValue({ version: 1 });
    const { f, el } = await crear('DOCTOR', null);
    boton(el, 'Crear historia')!.click();
    f.detectChanges();
    boton(el, 'Guardar historia')!.click();
    await f.whenStable();
    expect(servicio.guardar).toHaveBeenCalledWith(expect.any(String), { versionEsperada: 0, formularioVersion: 1, datos: {}, alertasManuales: { agregar: [], quitar: [] } });
  });

  it('409 conserva el borrador; «Recargar» trae la versión nueva y el siguiente guardado la usa', async () => {
    servicio.guardar.mockRejectedValueOnce(errorHttp(409, 'VERSION_DESACTUALIZADA')).mockResolvedValue({ version: 7 });
    const { f, el } = await crear('DOCTOR');
    boton(el, 'Editar historia')!.click();
    f.detectChanges();
    const motivo = el.querySelector('textarea') as HTMLTextAreaElement;
    motivo.value = 'Dolor fuerte';
    motivo.dispatchEvent(new Event('input'));
    boton(el, 'Guardar historia')!.click();
    await f.whenStable();
    f.detectChanges();
    expect(servicio.guardar.mock.calls[0][1].versionEsperada).toBe(5);
    expect(el.textContent).toContain('Recarga para ver los cambios');
    servicio.leer.mockResolvedValue(historia({ version: 6 }));
    boton(el, 'Recargar')!.click();
    await f.whenStable();
    f.detectChanges();
    expect((el.querySelector('textarea') as HTMLTextAreaElement).value).toBe('Dolor fuerte');
    boton(el, 'Guardar historia')!.click();
    await f.whenStable();
    expect(servicio.guardar.mock.calls[1][1].versionEsperada).toBe(6);
    expect(servicio.guardar.mock.calls[1][1].datos.motivo.motivoConsulta).toBe('Dolor fuerte');
  });

  it('403 muestra «Solo el doctor puede editar la historia.»', async () => {
    servicio.guardar.mockRejectedValue(errorHttp(403, 'ACCESO_DENEGADO'));
    const { f, el } = await crear('DOCTOR');
    boton(el, 'Editar historia')!.click();
    f.detectChanges();
    boton(el, 'Guardar historia')!.click();
    await f.whenStable();
    f.detectChanges();
    expect(el.textContent).toContain('Solo el doctor puede editar la historia.');
  });

  it('las alertas se muestran con etiqueta en español y origen en texto', async () => {
    const { el } = await crear('ASISTENTE');
    expect(el.textContent).toContain('Alergia a penicilina o antibióticos');
    expect(el.textContent).toContain('Automática');
  });
});
