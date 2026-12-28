import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { of } from 'rxjs';
import type { MockInstance } from 'vitest';
import { MatSnackBar } from '@angular/material/snack-bar';
import { authCon, errorHttp, perfilBase, storeCon } from '../../../testing/expediente';
import { CuentaService } from '../../core/pacientes/cuenta.service';
import { EstadoCuenta, Movimiento } from '../../core/pacientes/plan.models';
import { hoyGuatemala } from '../../core/pacientes/cuenta.util';
import { AbonoDialogo } from './abono-dialogo';
import { AnularPagoDialogo } from './anular-pago-dialogo';
import { CuentaPaciente, ENLACE_MS, textoSaldoCuenta } from './cuenta';

const cuenta = (extra: Partial<EstadoCuenta> = {}): EstadoCuenta => ({
  saldo: '50.00',
  retenido: '200.00',
  movimientos: [
    { fecha: '2027-01-05T15:00:00.000Z', tipo: 'CARGO', cargoTipo: 'TRATAMIENTO', estado: 'PENDIENTE', monto: '200.00', saldoAcumulado: '200.00', motivos: { ajuste: 'Convenio' } },
    { fecha: '2027-01-06T15:00:00.000Z', tipo: 'ABONO', estado: 'VIGENTE', monto: '150.00', saldoAcumulado: '50.00' },
    { fecha: '2027-01-07T15:00:00.000Z', tipo: 'PAGO', cargoTipo: 'RESERVA', estado: 'ANULADO', monto: '20.00', saldoAcumulado: '50.00' },
  ],
  ...extra,
});

describe('textoSaldoCuenta', () => {
  it('Debe, A favor y sin saldo', () => {
    expect(textoSaldoCuenta('450.00')).toBe('Debe Q\u00A0450.00');
    expect(textoSaldoCuenta('-20.00')).toBe('A favor Q\u00A020.00');
    expect(textoSaldoCuenta('0.00')).toBe('Sin saldo pendiente');
    expect(textoSaldoCuenta('x')).toBe('Saldo no disponible');
  });
});

describe('CuentaPaciente', () => {
  const servicio = { estadoCuenta: vi.fn() };

  async function crear(rol: Parameters<typeof authCon>[0], resp: EstadoCuenta | object) {
    if ('movimientos' in resp) servicio.estadoCuenta.mockResolvedValue(resp);
    else servicio.estadoCuenta.mockRejectedValue(resp);
    TestBed.configureTestingModule({
      providers: [authCon(rol), storeCon(perfilBase()).proveedor, { provide: CuentaService, useValue: servicio }, { provide: MatSnackBar, useValue: { open: vi.fn() } }],
    });
    const f = TestBed.createComponent(CuentaPaciente);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return { f, el: f.nativeElement as HTMLElement };
  }
  const texto = (el: HTMLElement) => el.textContent ?? '';
  afterEach(() => {
    document.querySelectorAll('dentapp-cuenta-paciente').forEach((n) => n.remove());
    servicio.estadoCuenta.mockReset();
  });

  it('DOCTOR y ENCARGADA ven motivos y retenido', async () => {
    for (const rol of ['DOCTOR', 'ASISTENTE_ENCARGADA'] as const) {
      const { el } = await crear(rol, cuenta());
      expect(texto(el)).toContain('Debe Q\u00A050.00');
      expect(texto(el)).toContain('Retenido por reservas y anticipos: Q\u00A0200.00');
      expect(texto(el)).toContain('Convenio');
      document.querySelectorAll('dentapp-cuenta-paciente').forEach((n) => n.remove());
      TestBed.resetTestingModule();
    }
  });

  it('la ASISTENTE no ve retenido ni motivos (el API tampoco los envía) pero sí registra abonos', async () => {
    const c = cuenta({ retenido: undefined });
    c.movimientos[0].motivos = undefined;
    const { el } = await crear('ASISTENTE', c);
    expect(texto(el)).not.toContain('Retenido');
    expect(texto(el)).not.toContain('Motivo');
    expect([...el.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Registrar abono')).toBe(true);
  });

  it('abonos y pagos con signo menos y anulados con texto', async () => {
    const { el } = await crear('DOCTOR', cuenta());
    const filas = [...el.querySelectorAll('tbody tr')];
    expect(filas).toHaveLength(3);
    expect(filas[0].textContent).toContain('Cargo · Tratamiento');
    expect(filas[0].textContent).toContain('Pendiente');
    expect(filas[1].textContent).toContain('Abono a cuenta');
    expect(filas[1].textContent).toContain('−Q\u00A0150.00');
    expect(filas[2].textContent).toContain('Anulado');
    expect(filas[2].classList).toContain('anulado');
    expect(el.querySelector('caption')?.textContent).toContain('Movimientos de cuenta');
  });

  it('un cargo cubierto por completo con abono dice «Cubierto» y no «Pendiente»; si la cobertura es parcial sigue «Pendiente»', async () => {
    const c = cuenta();
    c.movimientos[0].cubiertoPorAbono = '200.00';
    const { el } = await crear('DOCTOR', c);
    const cargo = el.querySelector('tbody tr')!;
    expect(cargo.textContent).toContain('Cubierto con abono');
    expect(cargo.querySelector('[data-etiqueta="Estado"]')?.textContent?.trim()).toBe('Cubierto');
    document.querySelectorAll('dentapp-cuenta-paciente').forEach((n) => n.remove());
    TestBed.resetTestingModule();
    const p = cuenta();
    p.movimientos[0].cubiertoPorAbono = '50.00';
    const parcial = await crear('DOCTOR', p);
    expect(parcial.el.querySelector('tbody tr [data-etiqueta="Estado"]')?.textContent?.trim()).toBe('Pendiente');
  });

  it('vacío, error con reintento y a favor', async () => {
    const v = await crear('DOCTOR', cuenta({ movimientos: [], saldo: '0.00', retenido: undefined }));
    expect(texto(v.el)).toContain('Todavía no hay movimientos.');
    expect(texto(v.el)).toContain('Sin saldo pendiente');
    document.querySelectorAll('dentapp-cuenta-paciente').forEach((n) => n.remove());
    TestBed.resetTestingModule();
    const e = await crear('DOCTOR', errorHttp(500));
    expect(texto(e.el)).toContain('No se pudo cargar. Intenta de nuevo.');
    expect([...e.el.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Reintentar')).toBe(true);
  });

  it('«Registrar abono» abre el diálogo', async () => {
    const abrir = vi.spyOn(MatDialog.prototype, 'open').mockReturnValue({ afterClosed: () => ({ subscribe: () => undefined }) } as never);
    const { el } = await crear('ASISTENTE', cuenta({ retenido: undefined }));
    [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Registrar abono')!.click();
    expect(abrir).toHaveBeenCalledWith(AbonoDialogo, expect.objectContaining({ data: { pacienteId: expect.any(String) } }));
    abrir.mockRestore();
  });
});

describe('CuentaPaciente: acciones por fila', () => {
  const servicio = { estadoCuenta: vi.fn(), urlArchivo: vi.fn(), adjuntarComprobante: vi.fn() };
  const snack = { open: vi.fn() };
  const cargo: Movimiento = { fecha: '2027-01-05T15:00:00.000Z', tipo: 'CARGO', cargoTipo: 'TRATAMIENTO', estado: 'PENDIENTE', monto: '200.00', saldoAcumulado: '200.00' };
  const sinComp: Movimiento = { fecha: '2027-01-06T15:00:00.000Z', tipo: 'ABONO', estado: 'VIGENTE', monto: '150.00', saldoAcumulado: '50.00', pagoId: 'pg1', pagoVersion: 3, tieneComprobante: false };
  const conComp: Movimiento = { fecha: '2027-01-07T15:00:00.000Z', tipo: 'PAGO', cargoTipo: 'RESERVA', estado: 'VIGENTE', monto: '20.00', saldoAcumulado: '30.00', pagoId: 'pg2', pagoVersion: 5, tieneComprobante: true, comprobanteArchivoId: 'arch2' };
  const anulado: Movimiento = { ...conComp, fecha: '2027-01-08T15:00:00.000Z', estado: 'ANULADO', pagoId: 'pg3', comprobanteArchivoId: 'arch3' };
  const base = (): EstadoCuenta => ({ saldo: '30.00', movimientos: [cargo, sinComp, conComp, anulado] });

  async function crear(rol: Parameters<typeof authCon>[0], c: EstadoCuenta = base()) {
    servicio.estadoCuenta.mockResolvedValue(c);
    TestBed.configureTestingModule({
      providers: [authCon(rol), storeCon(perfilBase()).proveedor, { provide: CuentaService, useValue: servicio }, { provide: MatSnackBar, useValue: snack }],
    });
    const f = TestBed.createComponent(CuentaPaciente);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return { f, el: f.nativeElement as HTMLElement };
  }
  const filas = (el: HTMLElement) => [...el.querySelectorAll('tbody tr')];
  const botones = (fila: Element) => [...fila.querySelectorAll('button')].map((b) => b.textContent?.trim());
  let abrir: MockInstance<MatDialog['open']>;
  let abrirVentana: MockInstance<Window['open']>;
  const ventana = { opener: 'x' as unknown, location: { replace: vi.fn() }, close: vi.fn() };
  const asentar = async (f: { whenStable(): Promise<unknown>; detectChanges(): void }) => {
    await f.whenStable();
    f.detectChanges();
  };

  beforeEach(() => {
    abrir = vi.spyOn(MatDialog.prototype, 'open');
    abrirVentana = vi.spyOn(window, 'open').mockReturnValue(ventana as unknown as Window);
  });
  afterEach(() => {
    document.querySelectorAll('dentapp-cuenta-paciente').forEach((n) => n.remove());
    Object.values(servicio).forEach((m) => m.mockReset());
    snack.open.mockReset();
    abrir.mockRestore();
    abrirVentana.mockRestore();
    ventana.location.replace.mockReset();
    ventana.close.mockReset();
    ventana.opener = 'x';
  });
  it('ASISTENTE: adjunta donde falta, ve donde hay comprobante; no reemplaza ni anula', async () => {
    const { el } = await crear('ASISTENTE');
    const f = filas(el);
    expect(botones(f[0])).toEqual([]); // cargo: sin acciones
    expect(botones(f[1])).toEqual(['Adjuntar comprobante']);
    expect(botones(f[2])).toEqual(['Ver comprobante']);
    expect(botones(f[3])).toEqual(['Ver comprobante']); // anulado: solo evidencia
  });

  it('DOCTOR y ENCARGADA: además reemplazan y anulan (solo pagos vigentes)', async () => {
    for (const rol of ['DOCTOR', 'ASISTENTE_ENCARGADA'] as const) {
      const { el } = await crear(rol);
      const f = filas(el);
      expect(botones(f[0])).toEqual([]);
      expect(botones(f[1])).toEqual(['Adjuntar comprobante', 'Anular pago']);
      expect(botones(f[2])).toEqual(['Ver comprobante', 'Reemplazar comprobante', 'Anular pago']);
      expect(botones(f[3])).toEqual(['Ver comprobante']);
      document.querySelectorAll('dentapp-cuenta-paciente').forEach((n) => n.remove());
      TestBed.resetTestingModule();
    }
  });

  it('sin ningún pago accionable no aparece la columna «Acciones»', async () => {
    const { el } = await crear('ASISTENTE', { saldo: '200.00', movimientos: [cargo] });
    expect(el.textContent).not.toContain('Acciones');
  });

  it('los botones se nombran con el pago para lectores de pantalla', async () => {
    const { el } = await crear('DOCTOR');
    const b = filas(el)[1].querySelector('button')!;
    expect(b.getAttribute('aria-label')).toContain('Adjuntar comprobante: Abono a cuenta');
    expect(b.getAttribute('aria-label')).toContain('Q\u00A0150.00');
  });

  it('Ver comprobante: pide la URL del archivo y la abre en una ventana nueva sin opener', async () => {
    servicio.urlArchivo.mockResolvedValue({ url: 'https://almacen.test/c?firma=1', expiraEn: '2027-01-07T15:05:00Z' });
    const { f, el } = await crear('ASISTENTE');
    [...filas(el)[2].querySelectorAll('button')][0].click();
    await asentar(f);
    expect(servicio.urlArchivo).toHaveBeenCalledWith('arch2');
    expect(abrirVentana).toHaveBeenCalledWith('about:blank', '_blank');
    expect(ventana.opener).toBeNull();
    expect(ventana.location.replace).toHaveBeenCalledWith('https://almacen.test/c?firma=1');
    expect(el.textContent).not.toContain('Comprobante no disponible.');
  });

  it('Ver comprobante: un 404 muestra «Comprobante no disponible.» y cierra la ventana en blanco', async () => {
    servicio.urlArchivo.mockRejectedValue(errorHttp(404));
    const { f, el } = await crear('ASISTENTE');
    [...filas(el)[2].querySelectorAll('button')][0].click();
    await asentar(f);
    expect(el.textContent).toContain('Comprobante no disponible.');
    expect(ventana.close).toHaveBeenCalled();
    expect(ventana.location.replace).not.toHaveBeenCalled();
  });

  it('Ver comprobante: una URL que no es https no se abre', async () => {
    servicio.urlArchivo.mockResolvedValue({ url: 'javascript:alert(1)', expiraEn: '' });
    const { f, el } = await crear('ASISTENTE');
    [...filas(el)[2].querySelectorAll('button')][0].click();
    await asentar(f);
    expect(ventana.location.replace).not.toHaveBeenCalled();
    expect(ventana.close).toHaveBeenCalled();
    expect(el.textContent).toContain('Comprobante no disponible.');
  });

  it('Ver comprobante: si el navegador bloquea la ventana, ofrece el enlace con noopener', async () => {
    abrirVentana.mockReturnValue(null);
    servicio.urlArchivo.mockResolvedValue({ url: 'https://almacen.test/c', expiraEn: '' });
    const { f, el } = await crear('ASISTENTE');
    [...filas(el)[2].querySelectorAll('button')][0].click();
    await asentar(f);
    const a = el.querySelector<HTMLAnchorElement>('a.enlace')!;
    expect(a.href).toBe('https://almacen.test/c');
    expect(a.rel).toContain('noopener');
    expect(a.target).toBe('_blank');
  });

  it('Adjuntar: valida el tipo, sube al pago de la fila y recarga la cuenta', async () => {
    servicio.adjuntarComprobante.mockResolvedValue({});
    const { f, el } = await crear('ASISTENTE');
    const entrada = el.querySelector<HTMLInputElement>('input[type=file]')!;
    const clic = vi.spyOn(entrada, 'click').mockImplementation(() => undefined);
    const elegir = async (archivo: File) => {
      filas(el)[1].querySelector<HTMLButtonElement>('button')!.click();
      Object.defineProperty(entrada, 'files', { value: [archivo], configurable: true });
      entrada.dispatchEvent(new Event('change'));
      await asentar(f);
    };
    await elegir(new File(['x'], 'a.pdf', { type: 'application/pdf' }));
    expect(clic).toHaveBeenCalledTimes(1);
    expect(servicio.adjuntarComprobante).not.toHaveBeenCalled();
    expect(el.textContent).toContain('Usa una imagen JPG o PNG.');
    const cargas = servicio.estadoCuenta.mock.calls.length;
    const png = new File(['x'], 'a.png', { type: 'image/png' });
    await elegir(png);
    expect(servicio.adjuntarComprobante).toHaveBeenCalledWith('pg1', png);
    expect(servicio.estadoCuenta.mock.calls.length).toBe(cargas + 1);
    expect(snack.open).toHaveBeenCalledWith('Comprobante adjuntado.', undefined, expect.anything());
  });

  it('Reemplazar sin permiso (403 del API) muestra el texto de rol y no rompe la pantalla', async () => {
    servicio.adjuntarComprobante.mockRejectedValue(errorHttp(403, 'ACCION_NO_PERMITIDA'));
    const { f, el } = await crear('DOCTOR');
    const entrada = el.querySelector<HTMLInputElement>('input[type=file]')!;
    vi.spyOn(entrada, 'click').mockImplementation(() => undefined);
    [...filas(el)[2].querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Reemplazar comprobante')!.click();
    Object.defineProperty(entrada, 'files', { value: [new File(['x'], 'a.jpg', { type: 'image/jpeg' })], configurable: true });
    entrada.dispatchEvent(new Event('change'));
    await asentar(f);
    expect(servicio.adjuntarComprobante).toHaveBeenCalledWith('pg2', expect.any(File));
    expect(el.textContent).toContain('Solo el doctor o la encargada pueden reemplazar un comprobante.');
  });

  it('Anular pago: abre el diálogo con el id y la versión de la fila; al anular recarga la cuenta y el perfil', async () => {
    abrir.mockReturnValue({ afterClosed: () => of(true) } as never);
    const { f, el } = await crear('DOCTOR');
    const cargas = servicio.estadoCuenta.mock.calls.length;
    [...filas(el)[2].querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Anular pago')!.click();
    await asentar(f);
    expect(abrir).toHaveBeenCalledWith(AnularPagoDialogo, expect.objectContaining({ data: expect.objectContaining({ pagoId: 'pg2', version: 5 }) }));
    expect(servicio.estadoCuenta.mock.calls.length).toBe(cargas + 1);
    expect(snack.open).toHaveBeenCalledWith(expect.stringContaining('Pago anulado.'), undefined, expect.anything());
  });

  it('Anular pago: si el pago cambió (409), recarga y muestra el aviso del diálogo', async () => {
    abrir.mockReturnValue({ afterClosed: () => of({ desactualizado: 'Otra persona modificó esto.' }) } as never);
    const { f, el } = await crear('DOCTOR');
    const cargas = servicio.estadoCuenta.mock.calls.length;
    [...filas(el)[1].querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Anular pago')!.click();
    await asentar(f);
    await asentar(f);
    expect(servicio.estadoCuenta.mock.calls.length).toBe(cargas + 1);
    expect(el.textContent).toContain('Otra persona modificó esto.');
  });

  it('Ver comprobante: 403 y 429 muestran su texto, cierran la ventana en blanco y no rompen la fila', async () => {
    for (const [error, texto] of [[errorHttp(403), 'Tu rol no permite ver este comprobante.'], [errorHttp(429), 'Demasiados intentos. Espera un momento.']] as const) {
      servicio.urlArchivo.mockReset();
      servicio.urlArchivo.mockRejectedValue(error);
      ventana.close.mockReset();
      const { f, el } = await crear('ASISTENTE');
      [...filas(el)[2].querySelectorAll('button')][0].click();
      await asentar(f);
      expect(el.textContent).toContain(texto);
      expect(ventana.close).toHaveBeenCalled();
      expect(botones(filas(el)[2])).toEqual(['Ver comprobante']);
      document.querySelectorAll('dentapp-cuenta-paciente').forEach((n) => n.remove());
      TestBed.resetTestingModule();
    }
  });

  it('Adjuntar y Reemplazar: el 403 y el 429 dicen lo que corresponde a cada acción', async () => {
    const casos: [Parameters<typeof authCon>[0], number, string, unknown, string][] = [
      ['ASISTENTE', 1, 'Adjuntar comprobante', errorHttp(403, 'ACCION_NO_PERMITIDA'), 'Tu rol no permite adjuntar comprobantes.'],
      ['DOCTOR', 2, 'Reemplazar comprobante', errorHttp(403, 'ACCION_NO_PERMITIDA'), 'Solo el doctor o la encargada pueden reemplazar un comprobante.'],
      ['ASISTENTE', 1, 'Adjuntar comprobante', errorHttp(429), 'Demasiados intentos. Espera un momento.'],
    ];
    for (const [rol, fila, etiqueta, error, esperado] of casos) {
      servicio.adjuntarComprobante.mockReset();
      servicio.adjuntarComprobante.mockRejectedValue(error);
      const { f, el } = await crear(rol);
      const entrada = el.querySelector<HTMLInputElement>('input[type=file]')!;
      vi.spyOn(entrada, 'click').mockImplementation(() => undefined);
      [...filas(el)[fila].querySelectorAll('button')].find((b) => b.textContent?.trim() === etiqueta)!.click();
      Object.defineProperty(entrada, 'files', { value: [new File(['x'], 'a.png', { type: 'image/png' })], configurable: true });
      entrada.dispatchEvent(new Event('change'));
      await asentar(f);
      expect(el.textContent).toContain(esperado);
      document.querySelectorAll('dentapp-cuenta-paciente').forEach((n) => n.remove());
      TestBed.resetTestingModule();
    }
  });

  it('`ocupado` bloquea el doble clic: mientras se pide la URL, otro clic no repite la petición ni abre otra ventana', async () => {
    let resolver!: (v: unknown) => void;
    servicio.urlArchivo.mockReturnValue(new Promise((r) => (resolver = r)));
    const { f, el } = await crear('ASISTENTE');
    const ver = [...filas(el)[2].querySelectorAll('button')][0];
    ver.click();
    ver.click();
    await asentar(f);
    expect(servicio.urlArchivo).toHaveBeenCalledTimes(1);
    expect(abrirVentana).toHaveBeenCalledTimes(1);
    expect(ver.getAttribute('aria-disabled')).toBe('true');
    resolver({ url: 'https://almacen.test/c', expiraEn: '' });
    await asentar(f);
    expect(ver.getAttribute('aria-disabled')).toBe('false');
  });

  it('Anular pago: tras un cambio de versión el aviso sobrevive a la recarga, incluso si la recarga falla', async () => {
    abrir.mockReturnValue({ afterClosed: () => of({ desactualizado: 'Otra persona modificó esto.' }) } as never);
    const { f, el } = await crear('DOCTOR');
    servicio.estadoCuenta.mockRejectedValue(errorHttp(500)); // la recarga silenciosa falla
    [...filas(el)[1].querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Anular pago')!.click();
    await asentar(f);
    await asentar(f);
    expect(el.textContent).toContain('Otra persona modificó esto.');
    expect(filas(el)).toHaveLength(4); // la tabla anterior sigue visible
  });

  it('el enlace de «ventana bloqueada» desaparece a los 5 minutos y al salir de la pantalla', async () => {
    abrirVentana.mockReturnValue(null);
    servicio.urlArchivo.mockResolvedValue({ url: 'https://almacen.test/c', expiraEn: '' });
    const programar = vi.spyOn(globalThis, 'setTimeout');
    const cancelar = vi.spyOn(globalThis, 'clearTimeout');
    try {
      const { f, el } = await crear('ASISTENTE');
      [...filas(el)[2].querySelectorAll('button')][0].click();
      await asentar(f);
      expect(el.querySelector('a.enlace')).toBeTruthy();
      const i = programar.mock.calls.findIndex((c) => c[1] === ENLACE_MS);
      expect(i).toBeGreaterThanOrEqual(0);
      (programar.mock.calls[i][0] as () => void)();
      f.detectChanges();
      expect(el.querySelector('a.enlace')).toBeNull();
      [...filas(el)[2].querySelectorAll('button')][0].click();
      await asentar(f);
      const id = programar.mock.results[programar.mock.calls.map((c) => c[1]).lastIndexOf(ENLACE_MS)].value;
      f.destroy();
      expect(cancelar).toHaveBeenCalledWith(id);
    } finally {
      programar.mockRestore();
      cancelar.mockRestore();
    }
  });

  it('track por id estable: al llegar una fila nueva antes, las filas de pago conservan su elemento', async () => {
    const { f, el } = await crear('DOCTOR');
    const antes = filas(el)[1];
    const nuevo: Movimiento = { ...cargo, fecha: '2027-01-01T15:00:00.000Z', cargoTipo: 'ANTICIPO' };
    servicio.estadoCuenta.mockResolvedValue({ saldo: '30.00', movimientos: [nuevo, cargo, sinComp, conComp, anulado] });
    await (f.componentInstance as unknown as { cargar(s: boolean): Promise<boolean> }).cargar(true);
    f.detectChanges();
    expect(filas(el)).toHaveLength(5);
    expect(filas(el)[2]).toBe(antes);
  });
});

describe('AbonoDialogo', () => {
  const servicio = { abonar: vi.fn(), adjuntarComprobante: vi.fn() };
  const cerrar = vi.fn();

  async function abrir() {
    TestBed.configureTestingModule({
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: { pacienteId: 'pac' } }, { provide: MatDialogRef, useValue: { close: cerrar, disableClose: false } },
        { provide: CuentaService, useValue: servicio },
      ],
    });
    const f = TestBed.createComponent(AbonoDialogo);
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
    document.querySelectorAll('dentapp-abono-dialogo').forEach((n) => n.remove());
    Object.values(servicio).forEach((m) => m.mockReset());
    cerrar.mockReset();
  });

  it('valida: monto vacío no envía y muestra el error', async () => {
    const { el, enviar } = await abrir();
    await enviar();
    expect(servicio.abonar).not.toHaveBeenCalled();
    expect(el.textContent).toContain('Ingresa un monto mayor que cero.');
  });

  it('más de Q 20,000 no se envía', async () => {
    const { el, escribir, enviar } = await abrir();
    escribir('dentapp-monto-campo input', '20000.01');
    await enviar();
    expect(servicio.abonar).not.toHaveBeenCalled();
    expect(el.textContent).toContain('El monto máximo por pago es Q 20,000.00.');
  });

  it('abono válido en efectivo: envía monto, medio y un instante de hoy; luego ofrece el comprobante', async () => {
    servicio.abonar.mockResolvedValue({ resultado: 'APLICADA', repetida: false, entidades: { pagos: [{ id: 'pg1', comprobanteArchivoId: null }] } });
    const { f, el, escribir, enviar } = await abrir();
    escribir('dentapp-monto-campo input', '150');
    await enviar();
    expect(servicio.abonar).toHaveBeenCalledTimes(1);
    const [pac, opId, id, datos] = servicio.abonar.mock.calls[0];
    expect(pac).toBe('pac');
    expect(opId).toMatch(/^[0-9a-f-]{36}$/);
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(datos).toMatchObject({ monto: '150.00', medio: 'EFECTIVO' });
    expect(datos.referencia).toBeUndefined();
    expect(datos.pagadoEn.slice(0, 10) >= '2026-01-01').toBe(true);
    expect(hoyGuatemala()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    f.detectChanges();
    expect(el.textContent).toContain('Abono registrado.');
    expect(el.textContent).toContain('Adjuntar comprobante');
  });

  it('un error 409 de referencia duplicada se marca en el campo y permite reintentar con el mismo opId', async () => {
    servicio.abonar.mockRejectedValueOnce(errorHttp(409, 'REFERENCIA_DUPLICADA')).mockRejectedValueOnce(errorHttp(500));
    const { f, el, escribir, enviar } = await abrir();
    f.componentInstance['medio'].setValue('TRANSFERENCIA');
    f.detectChanges();
    escribir('dentapp-monto-campo input', '100');
    const campos = el.querySelectorAll<HTMLInputElement>('dentapp-campo input');
    campos[campos.length - 1].value = 'B-77';
    campos[campos.length - 1].dispatchEvent(new Event('input'));
    await enviar();
    f.detectChanges();
    expect(el.textContent).toContain('Ya existe un pago con esa referencia.');
    await enviar();
    expect(servicio.abonar).toHaveBeenCalledTimes(2);
    expect(servicio.abonar.mock.calls[1][1]).toBe(servicio.abonar.mock.calls[0][1]);
  });

  it('el comprobante se valida antes de subir (tipo) y se adjunta al pago creado', async () => {
    servicio.abonar.mockResolvedValue({ resultado: 'APLICADA', repetida: false, entidades: { pagos: [{ id: 'pg1', comprobanteArchivoId: null }] } });
    servicio.adjuntarComprobante.mockResolvedValue({});
    const { f, el, escribir, enviar } = await abrir();
    escribir('dentapp-monto-campo input', '10');
    await enviar();
    f.detectChanges();
    const entrada = el.querySelector<HTMLInputElement>('input[type=file]')!;
    const subir = async (archivo: File) => {
      Object.defineProperty(entrada, 'files', { value: [archivo], configurable: true });
      entrada.dispatchEvent(new Event('change'));
      await f.whenStable();
      f.detectChanges();
    };
    await subir(new File(['x'], 'a.pdf', { type: 'application/pdf' }));
    expect(servicio.adjuntarComprobante).not.toHaveBeenCalled();
    expect(el.textContent).toContain('Usa una imagen JPG o PNG.');
    await subir(new File(['x'], 'a.png', { type: 'image/png' }));
    expect(servicio.adjuntarComprobante).toHaveBeenCalledWith('pg1', expect.any(File));
    expect(el.textContent).toContain('Comprobante adjuntado.');
  });

  it('al cerrar el diálogo se cancela la suscripción al medio de pago (takeUntilDestroyed)', async () => {
    const { f } = await abrir();
    const cambios = f.componentInstance['medio'].valueChanges as unknown as { observed: boolean };
    expect(cambios.observed).toBe(true);
    f.destroy();
    expect(cambios.observed).toBe(false);
  });
});
