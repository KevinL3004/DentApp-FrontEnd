import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { errorHttp } from '../../../testing/expediente';
import { CuentaService } from '../../core/pacientes/cuenta.service';
import { AnularPagoDialogo, DatosAnularPago } from './anular-pago-dialogo';

describe('AnularPagoDialogo', () => {
  const servicio = { anularPago: vi.fn() };
  const cerrar = vi.fn();
  const datos: DatosAnularPago = { pagoId: 'pg1', version: 3, descripcion: 'Abono a cuenta Q 150.00, 06/01/2027' };

  function abrir() {
    TestBed.configureTestingModule({
      providers: [{ provide: MAT_DIALOG_DATA, useValue: datos }, { provide: MatDialogRef, useValue: { close: cerrar, disableClose: false } }, { provide: CuentaService, useValue: servicio }],
    });
    const f = TestBed.createComponent(AnularPagoDialogo);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    const escribir = (v: string) => {
      const i = el.querySelector<HTMLInputElement>('dentapp-campo input, dentapp-campo textarea')!;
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
    document.querySelectorAll('dentapp-anular-pago-dialogo').forEach((n) => n.remove());
    servicio.anularPago.mockReset();
    cerrar.mockReset();
  });

  it('muestra el pago y exige un motivo de 3 a 200 caracteres', async () => {
    const { el, escribir, enviar } = abrir();
    expect(el.textContent).toContain('Abono a cuenta Q 150.00');
    await enviar();
    expect(servicio.anularPago).not.toHaveBeenCalled();
    expect(el.textContent).toContain('Escribe el motivo');
    escribir('ab');
    await enviar();
    expect(servicio.anularPago).not.toHaveBeenCalled();
    escribir('x'.repeat(201));
    await enviar();
    expect(servicio.anularPago).not.toHaveBeenCalled();
  });

  it('envía pagoId, opId, versionEsperada = pagoVersion y el motivo recortado; cierra con true', async () => {
    servicio.anularPago.mockResolvedValue({});
    const { escribir, enviar } = abrir();
    escribir('  Se registró dos veces  ');
    await enviar();
    expect(servicio.anularPago).toHaveBeenCalledWith('pg1', expect.stringMatching(/^[0-9a-f-]{36}$/), 3, 'Se registró dos veces');
    expect(cerrar).toHaveBeenCalledWith(true);
  });

  it('reintentar tras un fallo de red reutiliza el opId; cambiar el motivo lo renueva', async () => {
    servicio.anularPago.mockRejectedValueOnce(errorHttp(0)).mockRejectedValueOnce(errorHttp(500)).mockResolvedValue({});
    const { el, escribir, enviar } = abrir();
    escribir('Pago duplicado');
    await enviar();
    expect(el.textContent).toContain('No se pudo cargar. Intenta de nuevo.');
    await enviar();
    escribir('Otro motivo distinto');
    await enviar();
    const [op1, op2, op3] = servicio.anularPago.mock.calls.map((c) => c[1]);
    expect(op2).toBe(op1);
    expect(op3).not.toBe(op1);
    expect(cerrar).toHaveBeenCalledWith(true);
  });

  it('409 de versión o pago ya anulado: cierra pidiendo recargar, con el texto del aviso', async () => {
    for (const codigo of ['VERSION_DESACTUALIZADA', 'PAGO_YA_ANULADO']) {
      servicio.anularPago.mockRejectedValueOnce(errorHttp(409, codigo));
      const { escribir, enviar } = abrir();
      escribir('Error de captura');
      await enviar();
      expect(cerrar).toHaveBeenLastCalledWith({ desactualizado: expect.any(String) });
      document.querySelectorAll('dentapp-anular-pago-dialogo').forEach((n) => n.remove());
      TestBed.resetTestingModule();
    }
  });

  it('403 y 404 se muestran en el diálogo y permiten reintentar; el 403 habla de anular, no de comprobantes', async () => {
    servicio.anularPago.mockRejectedValueOnce(errorHttp(403, 'ACCION_NO_PERMITIDA')).mockRejectedValueOnce(errorHttp(404));
    const { el, escribir, enviar } = abrir();
    escribir('Error de captura');
    await enviar();
    expect(el.textContent).toContain('Solo el doctor o la encargada pueden anular pagos.');
    expect(el.textContent).not.toContain('comprobante');
    expect(cerrar).not.toHaveBeenCalled();
    await enviar();
    expect(el.textContent).toContain('No encontramos el pago');
    expect(cerrar).not.toHaveBeenCalled();
  });

  it('429: avisa, no cierra y el reintento reutiliza el mismo opId (el servidor no procesó nada)', async () => {
    servicio.anularPago.mockRejectedValueOnce(errorHttp(429)).mockResolvedValue({});
    const { el, escribir, enviar } = abrir();
    escribir('Error de captura');
    await enviar();
    expect(el.textContent).toContain('Demasiados intentos. Espera un momento.');
    expect(cerrar).not.toHaveBeenCalled();
    await enviar();
    expect(servicio.anularPago.mock.calls[1][1]).toBe(servicio.anularPago.mock.calls[0][1]);
    expect(cerrar).toHaveBeenCalledWith(true);
  });

  it('el doble envío mientras la petición sigue en curso solo anula una vez', async () => {
    let resolver!: (v: unknown) => void;
    servicio.anularPago.mockReturnValue(new Promise((r) => (resolver = r)));
    const { f, escribir, enviar } = abrir();
    escribir('Error de captura');
    void enviar();
    await enviar();
    expect(servicio.anularPago).toHaveBeenCalledTimes(1);
    resolver({});
    await f.whenStable();
    expect(cerrar).toHaveBeenCalledWith(true);
  });
});
