import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of } from 'rxjs';
import { DispositivoConfianza } from '../../core/auth/auth.models';
import { AuthService } from '../../core/auth/auth.service';
import { DispositivosConfianza, TEXTO_QUITADO, TEXTO_YA_QUITADO } from './dispositivos-confianza';

const web: DispositivoConfianza = { id: 'd1', cliente: 'WEB', descripcion: 'Chrome en macOS', creadoEn: '2026-12-01T10:00:00Z', ultimoUsoEn: '2026-12-29T10:00:00Z', expiraEn: '2027-03-01T10:00:00Z', actual: true };
const movil: DispositivoConfianza = { id: 'd2', cliente: 'MOVIL', descripcion: null, creadoEn: '2026-12-02T10:00:00Z', ultimoUsoEn: null, expiraEn: '2027-03-02T10:00:00Z', actual: false };

describe('DispositivosConfianza', () => {
  const auth = { listarDispositivos: vi.fn(), quitarDispositivo: vi.fn() };
  const dialogo = { open: vi.fn() };
  const snack = { open: vi.fn() };

  async function crear(lista: DispositivoConfianza[] | HttpErrorResponse) {
    if (Array.isArray(lista)) auth.listarDispositivos.mockResolvedValueOnce(lista);
    else auth.listarDispositivos.mockRejectedValueOnce(lista);
    TestBed.configureTestingModule({
      providers: [{ provide: AuthService, useValue: auth }, { provide: MatDialog, useValue: dialogo }, { provide: MatSnackBar, useValue: snack }],
    });
    const f = TestBed.createComponent(DispositivosConfianza);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return f;
  }
  afterEach(() => {
    document.querySelectorAll('dentapp-dispositivos-confianza').forEach((n) => n.remove());
    auth.listarDispositivos.mockReset();
    auth.quitarDispositivo.mockReset();
    dialogo.open.mockReset();
    snack.open.mockReset();
  });
  const el = (f: { nativeElement: HTMLElement }) => f.nativeElement;
  const botones = (f: { nativeElement: HTMLElement }) => Array.from(el(f).querySelectorAll('button')).filter((b) => b.textContent?.trim() === 'Quitar');

  it('lista los dispositivos, marca «Este dispositivo» y nombra el que no tiene descripción', async () => {
    const f = await crear([web, movil]);
    expect(el(f).querySelector('h2')?.textContent).toContain('Dispositivos de confianza');
    expect(el(f).querySelectorAll('li')).toHaveLength(2);
    expect(el(f).textContent).toContain('Chrome en macOS');
    expect(el(f).textContent).toContain('Dispositivo sin nombre');
    expect(el(f).textContent?.match(/Este dispositivo/g)).toHaveLength(1);
    expect(botones(f)[0].getAttribute('aria-label')).toBe('Quitar dispositivo Chrome en macOS');
  });

  it('sin dispositivos muestra el estado vacío', async () => {
    const f = await crear([]);
    expect(el(f).textContent).toContain('No tienes dispositivos de confianza.');
    expect(el(f).querySelector('li')).toBeNull();
  });

  it('error al cargar: muestra el error y «Reintentar» vuelve a pedir la lista', async () => {
    const f = await crear(new HttpErrorResponse({ status: 500 }));
    const reintentar = Array.from(el(f).querySelectorAll('button')).find((b) => b.textContent?.includes('Reintentar'))!;
    expect(reintentar).toBeDefined();
    auth.listarDispositivos.mockResolvedValueOnce([web]);
    reintentar.click();
    await f.whenStable();
    f.detectChanges();
    expect(el(f).querySelectorAll('li')).toHaveLength(1);
  });

  it('Quitar abre el diálogo de confirmación; al confirmar elimina, avisa y recarga la lista', async () => {
    const f = await crear([web, movil]);
    let datos: { ejecutar: () => Promise<string> } | undefined;
    dialogo.open.mockImplementation((_c: unknown, cfg: { data: { ejecutar: () => Promise<string> } }) => {
      datos = cfg.data;
      return { afterClosed: () => of('quitado') };
    });
    auth.quitarDispositivo.mockResolvedValue(undefined);
    auth.listarDispositivos.mockResolvedValueOnce([web]);
    botones(f)[1].click();
    expect(dialogo.open).toHaveBeenCalledTimes(1);
    expect(auth.quitarDispositivo).not.toHaveBeenCalled();
    await expect(datos!.ejecutar()).resolves.toBe('quitado');
    expect(auth.quitarDispositivo).toHaveBeenCalledWith('d2');
    await f.whenStable();
    f.detectChanges();
    expect(snack.open).toHaveBeenCalledWith(TEXTO_QUITADO, undefined, expect.anything());
    expect(el(f).querySelectorAll('li')).toHaveLength(1);
  });

  it('un 404 al quitar se trata como ya quitado: avisa y recarga', async () => {
    const f = await crear([web]);
    let datos: { ejecutar: () => Promise<string> } | undefined;
    dialogo.open.mockImplementation((_c: unknown, cfg: { data: { ejecutar: () => Promise<string> } }) => {
      datos = cfg.data;
      return { afterClosed: () => of('ya-quitado') };
    });
    auth.quitarDispositivo.mockRejectedValue(new HttpErrorResponse({ status: 404 }));
    auth.listarDispositivos.mockResolvedValueOnce([]);
    botones(f)[0].click();
    await expect(datos!.ejecutar()).resolves.toBe('ya-quitado');
    await f.whenStable();
    f.detectChanges();
    expect(el(f).textContent).toContain(TEXTO_YA_QUITADO);
    expect(snack.open).not.toHaveBeenCalled();
    expect(el(f).textContent).toContain('No tienes dispositivos de confianza.');
  });

  it('cancelar el diálogo no cambia nada', async () => {
    const f = await crear([web]);
    dialogo.open.mockReturnValue({ afterClosed: () => of(undefined) });
    botones(f)[0].click();
    await f.whenStable();
    expect(auth.quitarDispositivo).not.toHaveBeenCalled();
    expect(auth.listarDispositivos).toHaveBeenCalledTimes(1);
  });
});
