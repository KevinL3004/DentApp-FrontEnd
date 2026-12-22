import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, provideRouter } from '@angular/router';
import { AgendaConfigStore } from '../../../core/agenda/agenda-config.store';
import { EstadoGoogle } from '../../../core/agenda/google.models';
import { GoogleService } from '../../../core/agenda/google.service';
import { Navegador } from '../../../core/navegador';
import { configBase, storeFalso } from '../../../../testing/agenda';
import { Google } from './google';

const nunca = (extra: Partial<EstadoGoogle> = {}): EstadoGoogle => ({ conectado: false, conexion: null, importacion: { estado: 'NUNCA', importados: 0, enConflicto: 0 }, ...extra });
const conectado = (extra: Partial<EstadoGoogle> = {}): EstadoGoogle => nunca({ conectado: true, conexion: { estado: 'ACTIVA', version: 3, cuentaCorreo: 'clinica@example.test' }, ...extra });
const conImportacion = (estado: EstadoGoogle['importacion']['estado'], extra: object = {}, base = conectado()): EstadoGoogle => ({
  ...base,
  importacion: { estado, importados: 0, enConflicto: 0, ...extra },
});

describe('Google (importación única)', () => {
  const servicio = { estado: vi.fn(), calendarios: vi.fn(), guardarCalendarios: vi.fn(), reintentarImportacion: vi.fn(), desconectar: vi.fn(), iniciarConexion: vi.fn() };
  const navegador = { ir: vi.fn() };
  const snack = { open: vi.fn() };
  const abrir = vi.spyOn(MatDialog.prototype, 'open');
  let store = storeFalso(configBase());
  let query = '';
  let navegar: ReturnType<typeof vi.spyOn>;

  async function crear(estado: EstadoGoogle | Error | HttpErrorResponse) {
    if (estado instanceof Error || estado instanceof HttpErrorResponse) servicio.estado.mockRejectedValue(estado);
    else servicio.estado.mockResolvedValue(estado);
    servicio.calendarios.mockResolvedValue([{ id: 'cal1', nombre: 'Agenda Dra. Ana' }, { id: 'cal2', nombre: 'Clínica' }]);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: GoogleService, useValue: servicio },
        { provide: AgendaConfigStore, useValue: store },
        { provide: Navegador, useValue: navegador },
        { provide: MatSnackBar, useValue: snack },
      ],
    });
    // El regreso de Google llega como query de la URL real (la ruta no se carga: solo se lee).
    await TestBed.inject(Router).navigateByUrl('/' + query);
    navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const f = TestBed.createComponent(Google);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return f;
  }
  beforeEach(() => {
    store = storeFalso(configBase());
    query = '';
  });
  afterEach(() => {
    document.querySelectorAll('dentapp-google').forEach((n) => n.remove());
    Object.values(servicio).forEach((m) => m.mockReset());
    navegador.ir.mockReset();
    snack.open.mockReset();
    abrir.mockReset();
    vi.useRealTimers();
  });
  afterAll(() => abrir.mockRestore());
  // Las horas llevan espacios duros (a. m./p. m.): se normalizan para comparar.
  const texto = (f: { nativeElement: HTMLElement }) => (f.nativeElement.textContent ?? '').replace(/\u00A0/g, ' ');
  const boton = (f: { nativeElement: HTMLElement }, t: string) =>
    Array.from(f.nativeElement.querySelectorAll('button, a')).find((b) => b.textContent?.trim().includes(t)) as HTMLElement | undefined;
  /** Simula el diálogo de confirmación: ejecuta su acción y entrega el resultado al `subscribe` de la pantalla. */
  const confirmarSiempre = () =>
    abrir.mockImplementation(((_c: unknown, cfg: { data: { ejecutar: () => Promise<unknown> } }) => ({
      afterClosed: () => ({ subscribe: (fn: (r: unknown) => void) => cfg.data.ejecutar().then(fn) }),
    })) as never);

  it('sin conectar: un solo botón «Conectar con Google» y qué hace DentApp (sin envío a Google)', async () => {
    const f = await crear(nunca());
    expect(texto(f)).toContain('Conectar con Google');
    expect(texto(f)).toContain('No escribe ni cambia nada en Google');
    expect(texto(f)).not.toMatch(/sincroniza|7 días|Reconectar|caduca/i);
    expect(f.nativeElement.querySelector('details')?.hasAttribute('open')).toBe(true);
  });

  it('conectar navega a la URL que devuelve el API', async () => {
    servicio.iniciarConexion.mockResolvedValueOnce('https://accounts.google.com/o/oauth2/v2/auth?x=1');
    const f = await crear(nunca());
    boton(f, 'Conectar con Google')!.click();
    await f.whenStable();
    expect(navegador.ir).toHaveBeenCalledWith('https://accounts.google.com/o/oauth2/v2/auth?x=1');
  });

  it('si el API no puede iniciar la conexión, avisa con su texto y no navega', async () => {
    servicio.iniciarConexion.mockRejectedValueOnce(new HttpErrorResponse({ status: 503, error: { codigo: 'GOOGLE_NO_CONFIGURADO' } }));
    const f = await crear(nunca());
    boton(f, 'Conectar con Google')!.click();
    await f.whenStable();
    f.detectChanges();
    expect(texto(f)).toContain('Google todavía no está configurado');
    expect(navegador.ir).not.toHaveBeenCalled();
    expect(boton(f, 'Conectar con Google')).toBeTruthy(); // el botón vuelve a estar disponible
  });

  it('regreso de Google: muestra el aviso, limpia la URL con replaceUrl y no deja pasar valores raros', async () => {
    query = '?resultado=cancelado';
    const f = await crear(nunca());
    expect(texto(f)).toContain('Cancelaste el permiso en Google');
    expect(navegar).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: {}, replaceUrl: true }));
    f.nativeElement.querySelectorAll('dentapp-aviso').forEach((a: Element) => expect(a.getAttribute('role')).toBeTruthy());
  });

  it('regreso con resultado desconocido: no muestra nada pero limpia la URL', async () => {
    query = '?resultado=%3Cscript%3E&token=abc';
    const f = await crear(nunca());
    expect(texto(f)).not.toContain('script');
    expect(navegar).toHaveBeenCalled();
  });

  it('403 al cargar: «No tienes acceso a esta sección.» sin botón de reintento', async () => {
    const f = await crear(new HttpErrorResponse({ status: 403, error: { codigo: 'ACCESO_DENEGADO' } }));
    expect(texto(f)).toContain('No tienes acceso a esta sección.');
    expect(boton(f, 'Reintentar')).toBeUndefined();
  });

  it('error de red al cargar: ofrece reintentar', async () => {
    const f = await crear(new HttpErrorResponse({ status: 0 }));
    expect(texto(f)).toContain('No hay conexión con el servidor');
    expect(boton(f, 'Reintentar')).toBeTruthy();
  });

  describe('elegir calendarios', () => {
    it('lista los calendarios y un select por doctor activo (no los inactivos)', async () => {
      const f = await crear(conectado());
      expect(servicio.calendarios).toHaveBeenCalledTimes(1);
      expect(texto(f)).toContain('Cuenta: clinica@example.test');
      expect(texto(f)).toContain('Dra. Ana');
      expect(texto(f)).not.toContain('Dr. Baja');
      expect(f.nativeElement.querySelectorAll('tbody mat-select')).toHaveLength(1);
      expect(f.nativeElement.querySelector('caption')?.textContent).toBe('Calendario de cada doctor');
    });

    it('sin elegir ningún calendario no importa y avisa', async () => {
      const f = await crear(conectado());
      boton(f, 'Importar eventos')!.click();
      f.detectChanges();
      expect(texto(f)).toContain('Elige al menos un calendario para importar.');
      expect(abrir).not.toHaveBeenCalled();
      expect(servicio.guardarCalendarios).not.toHaveBeenCalled();
    });

    it('importar pide confirmar (una sola vez), manda modo, doctores y versión, y pasa a «Importando…»', async () => {
      servicio.guardarCalendarios.mockResolvedValue(conImportacion('PENDIENTE'));
      confirmarSiempre();
      const f = await crear(conectado());
      servicio.estado.mockResolvedValue(conImportacion('PENDIENTE')); // lo que el API informa después de guardar
      (f.componentInstance as unknown as { asignar(d: string, c: string): void }).asignar('d1', 'cal1');
      boton(f, 'Importar eventos')!.click();
      await vi.waitFor(() => expect(servicio.guardarCalendarios).toHaveBeenCalled());
      const cfg = abrir.mock.calls[0][1] as { data: { titulo: string; cuerpo: string } };
      expect(cfg.data.titulo).toBe('¿Importar los eventos de Google?');
      expect(cfg.data.cuerpo).toContain('Solo se importa una vez');
      expect(servicio.guardarCalendarios).toHaveBeenCalledWith({ versionEsperada: 3, modo: 'POR_DOCTOR', calendarioClinicaId: null, doctores: [{ doctorId: 'd1', calendarioId: 'cal1' }] });
      await vi.waitFor(() => {
        f.detectChanges();
        expect(texto(f)).toContain('Importando tus eventos de Google');
      });
    });

    it('modo clínica: manda un solo calendario y ninguna fila de doctores', async () => {
      servicio.guardarCalendarios.mockResolvedValue(conImportacion('PENDIENTE'));
      confirmarSiempre();
      const f = await crear(conectado());
      const c = f.componentInstance as unknown as { modo: { set(v: string): void }; calendarioClinica: { set(v: string): void } };
      c.modo.set('CLINICA');
      c.calendarioClinica.set('cal2');
      f.detectChanges();
      boton(f, 'Importar eventos')!.click();
      await vi.waitFor(() => expect(servicio.guardarCalendarios).toHaveBeenCalled());
      expect(servicio.guardarCalendarios).toHaveBeenCalledWith({ versionEsperada: 3, modo: 'CLINICA', calendarioClinicaId: 'cal2', doctores: [] });
    });

    it('cuenta sin calendarios y error de Google al listar', async () => {
      servicio.calendarios.mockReset();
      const f = await crear(conectado());
      servicio.calendarios.mockRejectedValueOnce(new HttpErrorResponse({ status: 409, error: { codigo: 'GOOGLE_PERMISO_CADUCADO' } }));
      boton(f, 'Actualizar lista')!.click();
      await f.whenStable();
      f.detectChanges();
      expect(texto(f)).toContain('Google dejó de dar permiso a DentApp');
    });

    it('409 de versión al importar: cierra, recarga el estado y avisa', async () => {
      servicio.guardarCalendarios.mockRejectedValue(new HttpErrorResponse({ status: 409, error: { codigo: 'VERSION_DESACTUALIZADA' } }));
      confirmarSiempre();
      const f = await crear(conectado());
      (f.componentInstance as unknown as { asignar(d: string, c: string): void }).asignar('d1', 'cal1');
      servicio.estado.mockClear();
      boton(f, 'Importar eventos')!.click();
      await vi.waitFor(() => expect(snack.open).toHaveBeenCalled());
      expect(snack.open.mock.calls[0][0]).toContain('Cargamos la versión nueva');
      expect(servicio.estado).toHaveBeenCalled();
    });
  });

  describe('importación', () => {
    it('en curso: barra de progreso con nombre accesible, sin botones para importar, y sondea cada 5 s hasta terminar', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout'] });
      const f = await crear(conImportacion('EN_CURSO', { importados: 12 }));
      expect(f.nativeElement.querySelector('mat-progress-bar')?.getAttribute('aria-label')).toBe('Importando eventos de Google');
      expect(texto(f)).toContain('Hasta ahora: 12 eventos importados.');
      expect(boton(f, 'Importar eventos')).toBeUndefined();
      expect(servicio.estado).toHaveBeenCalledTimes(1);
      servicio.estado.mockResolvedValue(conImportacion('TERMINADA', { importados: 40, terminadaEn: '2026-12-17T21:00:00.000Z' }, nunca()));
      await vi.advanceTimersByTimeAsync(5000);
      f.detectChanges();
      expect(servicio.estado).toHaveBeenCalledTimes(2);
      expect(texto(f)).toContain('Importación completada el 17/12/2026 a las 3:00 p. m.');
      await vi.advanceTimersByTimeAsync(20000);
      expect(servicio.estado).toHaveBeenCalledTimes(2); // dejó de sondear
    });

    it('si el sondeo falla conserva lo último que se sabía y lo avisa', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout'] });
      const f = await crear(conImportacion('EN_CURSO'));
      servicio.estado.mockRejectedValue(new HttpErrorResponse({ status: 0 }));
      await vi.advanceTimersByTimeAsync(5000);
      f.detectChanges();
      expect(texto(f)).toContain('Mostramos el último que teníamos.');
      expect(texto(f)).toContain('Importando tus eventos de Google');
    });

    it('terminada: «Importación completada el …» con cifras, sin volver a importar ni conectar', async () => {
      const f = await crear(conImportacion('TERMINADA', { importados: 42, enConflicto: 2, terminadaEn: '2026-12-17T21:30:00.000Z' }, nunca()));
      const t = texto(f);
      expect(t).toContain('Importación completada el 17/12/2026 a las 3:30 p. m.');
      expect(t).toContain('42');
      expect(t).toContain('eventos importados');
      expect(t).toContain('2 eventos chocan con citas de DentApp');
      expect(t).toContain('Google ya no tiene permiso');
      expect(boton(f, 'Importar eventos')).toBeUndefined();
      expect(boton(f, 'Conectar con Google')).toBeUndefined();
      expect(boton(f, 'Reintentar importación')).toBeUndefined();
      expect(f.nativeElement.querySelector('a[href="/administracion/agenda/bloqueos"]')).not.toBeNull();
      expect(servicio.calendarios).not.toHaveBeenCalled();
    });

    it('terminada con 0 eventos', async () => {
      const f = await crear(conImportacion('TERMINADA', { terminadaEn: '2026-12-17T21:00:00.000Z' }, nunca()));
      expect(texto(f)).toContain('No había eventos futuros para importar.');
    });

    it('terminada y truncada: avisa que solo se importó una parte', async () => {
      const f = await crear(conImportacion('TERMINADA', { importados: 5000, truncada: true, terminadaEn: '2026-12-17T21:00:00.000Z' }, nunca()));
      expect(texto(f)).toContain('solo se importó una parte');
    });

    it('fallida: ofrece reintentar (conserva lo importado) y vuelve a «Importando…»', async () => {
      servicio.reintentarImportacion.mockResolvedValue(conImportacion('PENDIENTE'));
      const f = await crear(conImportacion('FALLIDA'));
      servicio.estado.mockResolvedValue(conImportacion('PENDIENTE'));
      expect(texto(f)).toContain('No pudimos importar tus eventos de Google');
      boton(f, 'Reintentar importación')!.click();
      await f.whenStable();
      f.detectChanges();
      expect(servicio.reintentarImportacion).toHaveBeenCalledTimes(1);
      expect(texto(f)).toContain('Importando tus eventos de Google');
    });

    it('reintento que el servidor rechaza muestra el texto, no el mensaje crudo', async () => {
      servicio.reintentarImportacion.mockRejectedValue(new HttpErrorResponse({ status: 409, error: { codigo: 'GOOGLE_IMPORTACION_NO_FALLIDA', mensaje: 'texto interno' } }));
      const f = await crear(conImportacion('FALLIDA'));
      boton(f, 'Reintentar importación')!.click();
      await f.whenStable();
      f.detectChanges();
      expect(texto(f)).toContain('La importación no necesita reintento');
      expect(texto(f)).not.toContain('texto interno');
    });

    it('permiso revocado antes de terminar: pide conectar de nuevo', async () => {
      const f = await crear(conImportacion('EN_CURSO', {}, conectado({ conexion: { estado: 'REVOCADA', version: 3 } })));
      expect(texto(f)).toContain('Google dejó de dar permiso a DentApp antes de terminar');
      expect(boton(f, 'Conectar con Google')).toBeTruthy();
      expect(f.nativeElement.querySelector('mat-progress-bar')).toBeNull();
    });
  });

  describe('contrato §15', () => {
    it('habilitado=false: avisa que Google no está configurado y no ofrece conectar', async () => {
      const f = await crear(nunca({ habilitado: false }));
      expect(texto(f)).toContain('Google todavía no está configurado en este servidor');
      expect(boton(f, 'Conectar con Google')).toBeUndefined();
    });

    it('importación a medias sin conexión (desconectada): explica y permite conectar de nuevo', async () => {
      const f = await crear(nunca({ importacion: { estado: 'FALLIDA', importados: 8, enConflicto: 0, error: 'DESCONECTADA' } }));
      expect(texto(f)).toContain('La importación quedó a medias porque se desconectó Google');
      expect(boton(f, 'Conectar con Google')).toBeTruthy();
      expect(boton(f, 'Reintentar importación')).toBeUndefined();
    });

    it('a medias y ya reconectado: se eligen los calendarios otra vez (PUT reanuda), no «Reintentar»', async () => {
      const f = await crear(conImportacion('FALLIDA', { error: 'DESCONECTADA' }));
      expect(texto(f)).toContain('Al importar de nuevo continúa donde se quedó');
      expect(boton(f, 'Importar eventos')).toBeTruthy();
      expect(boton(f, 'Reintentar importación')).toBeUndefined();
      expect(servicio.calendarios).toHaveBeenCalled();
    });

    it('fallida por NO_AUTORIZADO muestra su causa; por otra causa, el texto de reintento', async () => {
      const f = await crear(conImportacion('FALLIDA', { error: 'NO_AUTORIZADO' }));
      expect(texto(f)).toContain('Google no dio permiso para leer ese calendario');
      expect(boton(f, 'Reintentar importación')).toBeTruthy();
    });

    it('terminada muestra los omitidos', async () => {
      const f = await crear(conImportacion('TERMINADA', { importados: 4, omitidos: 3, terminadaEn: '2026-12-17T21:00:00.000Z' }, nunca()));
      expect(texto(f)).toContain('3 omitidos');
    });

    it('regreso con aviso OTRA_CUENTA lo explica', async () => {
      query = '?resultado=ok&aviso=OTRA_CUENTA';
      const f = await crear(conectado());
      expect(texto(f)).toContain('cuenta de Google distinta');
    });

    it('«Cancelar importación» en curso abre la confirmación de desconectar', async () => {
      servicio.desconectar.mockResolvedValue({ revocadoEnGoogle: true });
      confirmarSiempre();
      const f = await crear(conImportacion('EN_CURSO'));
      boton(f, 'Cancelar importación')!.click();
      await vi.waitFor(() => expect(servicio.desconectar).toHaveBeenCalled());
    });

    it('desconectar cuando ya no había conexión (404) se toma como hecho', async () => {
      servicio.desconectar.mockRejectedValue(new HttpErrorResponse({ status: 404, error: { codigo: 'NO_ENCONTRADO' } }));
      confirmarSiempre();
      const f = await crear(conectado());
      servicio.estado.mockResolvedValue(nunca());
      boton(f, 'Desconectar')!.click();
      await vi.waitFor(() => expect(snack.open).toHaveBeenCalledWith('Google desconectado.', undefined, { duration: 5000 }));
    });

    it('estilo v2: sin conectar, «Conectar con Google» es la única acción rellena', async () => {
      const f = await crear(nunca());
      const rellenos = Array.from(f.nativeElement.querySelectorAll('.mat-mdc-unelevated-button')) as HTMLElement[];
      expect(rellenos.map((b) => b.textContent?.trim())).toEqual(['Conectar con Google']);
    });

    it('estilo v2: al elegir calendarios la acción rellena es «Importar eventos»; el resto, de contorno', async () => {
      const f = await crear(conectado());
      const rellenos = Array.from(f.nativeElement.querySelectorAll('.mat-mdc-unelevated-button')) as HTMLElement[];
      expect(rellenos.map((b) => b.textContent?.trim().replace(/\s+/g, ' '))).toEqual(['Importar eventos']);
    });

    it('estilo v2: fallida, «Reintentar importación» rellena; en curso, «Cancelar importación» es de peligro (contorno)', async () => {
      const f = await crear(conImportacion('FALLIDA'));
      expect((Array.from(f.nativeElement.querySelectorAll('.mat-mdc-unelevated-button')) as HTMLElement[]).map((b) => b.textContent?.trim())).toEqual(['Reintentar importación']);
    });

    it('«Cancelar importación» lleva la clase btn-peligro', async () => {
      const f = await crear(conImportacion('EN_CURSO'));
      expect(boton(f, 'Cancelar importación')!.classList.contains('btn-peligro')).toBe(true);
    });

    it('bfcache: al volver con la página restaurada, «Abriendo Google…» se reinicia', async () => {
      servicio.iniciarConexion.mockResolvedValue('https://accounts.google.com/o/oauth2/v2/auth?x=1');
      const f = await crear(nunca());
      boton(f, 'Conectar con Google')!.click();
      await f.whenStable();
      f.detectChanges();
      expect(texto(f)).toContain('Abriendo Google…');
      const ev = new Event('pageshow') as Event & { persisted: boolean };
      Object.defineProperty(ev, 'persisted', { value: true });
      window.dispatchEvent(ev);
      f.detectChanges();
      expect(texto(f)).not.toContain('Abriendo Google…');
      expect(boton(f, 'Conectar con Google')).toBeTruthy();
    });
  });

  describe('desconectar', () => {
    it('confirma, desconecta y vuelve a «sin conectar»', async () => {
      servicio.desconectar.mockResolvedValue({ revocadoEnGoogle: true });
      confirmarSiempre();
      const f = await crear(conectado());
      servicio.estado.mockResolvedValue(nunca());
      boton(f, 'Desconectar')!.click();
      await vi.waitFor(() => expect(snack.open).toHaveBeenCalledWith('Google desconectado.', undefined, { duration: 5000 }));
      const cfg = abrir.mock.calls[0][1] as { data: { titulo: string; destructiva: boolean } };
      expect(cfg.data).toMatchObject({ titulo: '¿Desconectar Google?', destructiva: true });
      await vi.waitFor(() => {
        f.detectChanges();
        expect(texto(f)).toContain('Conectar con Google');
      });
    });

    it('desconexión parcial: avisa que quite el permiso desde su cuenta de Google', async () => {
      servicio.desconectar.mockResolvedValue({ revocadoEnGoogle: false });
      confirmarSiempre();
      const f = await crear(conectado());
      servicio.estado.mockResolvedValue(nunca());
      boton(f, 'Desconectar')!.click();
      await vi.waitFor(() => expect(snack.open).toHaveBeenCalled());
      expect(snack.open.mock.calls[0][0]).toContain('quita también el permiso de DentApp desde tu cuenta de Google');
    });
  });
});
