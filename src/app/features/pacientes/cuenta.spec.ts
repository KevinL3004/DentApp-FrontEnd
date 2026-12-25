import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { authCon, errorHttp, perfilBase, storeCon } from '../../../testing/expediente';
import { CuentaService } from '../../core/pacientes/cuenta.service';
import { EstadoCuenta } from '../../core/pacientes/plan.models';
import { hoyGuatemala } from '../../core/pacientes/cuenta.util';
import { AbonoDialogo } from './abono-dialogo';
import { CuentaPaciente, textoSaldoCuenta } from './cuenta';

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
});
