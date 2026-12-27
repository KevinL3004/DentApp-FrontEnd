import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { errorHttp } from '../../../testing/expediente';
import { asentar, boton, comprobante, textoDe } from '../../../testing/portal-admin';
import { signal } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';
import { CuentaService } from '../../core/pacientes/cuenta.service';
import { PortalAdminService } from '../../core/portal-admin/portal-admin.service';
import { ComprobanteDialogo } from './comprobante-dialogo';

describe('ComprobanteDialogo (A4)', () => {
  const api = { validar: vi.fn(), rechazar: vi.fn() };
  const cuenta = { urlArchivo: vi.fn() };
  const ref = { close: vi.fn(), disableClose: false };
  const usuario = signal<{ id: string } | null>({ id: 'u1' });
  const ventana = { opener: 'x' as unknown, location: { replace: vi.fn() }, close: vi.fn() };
  let abrir: ReturnType<typeof vi.spyOn>;
  let fixture: ComponentFixture<ComprobanteDialogo>;
  const el = () => fixture.nativeElement as HTMLElement;
  const texto = () => textoDe(el());
  // Un pago pasado: el formulario nace válido.
  const pendiente = (extra = {}) => comprobante({ pagadoEn: '2026-12-20T18:00:00.000Z', ...extra });

  function montar(c = pendiente()) {
    TestBed.configureTestingModule({
      imports: [ComprobanteDialogo],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: { comprobante: c } },
        { provide: MatDialogRef, useValue: ref },
        { provide: PortalAdminService, useValue: api },
        { provide: CuentaService, useValue: cuenta },
        { provide: AuthService, useValue: { usuario } },
      ],
    });
    fixture = TestBed.createComponent(ComprobanteDialogo);
    fixture.detectChanges();
  }
  const ctl = (n: string) => (fixture.componentInstance as unknown as Record<string, { setValue(v: unknown): void }>)[n];
  const validar = async () => {
    el().querySelector('form')!.dispatchEvent(new Event('submit'));
    await asentar(fixture);
  };
  const rechazo = async () => {
    boton(el(), 'Rechazar')!.click();
    fixture.detectChanges();
  };
  const motivo = (i: number) => {
    el().querySelectorAll<HTMLInputElement>('mat-radio-button input')[i].click();
    fixture.detectChanges();
  };
  const confirmarRechazo = async () => {
    boton(el(), 'Rechazar comprobante')!.click();
    await asentar(fixture);
  };

  beforeEach(() => {
    Object.values(api).forEach((f) => f.mockReset());
    cuenta.urlArchivo.mockReset();
    ref.close.mockReset();
    ref.disableClose = false;
    usuario.set({ id: 'u1' });
    ventana.opener = 'x';
    ventana.location.replace.mockReset();
    ventana.close.mockReset();
    abrir = vi.spyOn(window, 'open').mockReturnValue(ventana as unknown as Window);
  });
  afterEach(() => abrir.mockRestore());

  it('muestra los datos del comprobante y precarga el formulario', () => {
    montar();
    expect(texto()).toContain('Luis Gómez');
    expect(texto()).toContain('Q 200.00');
    expect((fixture.componentInstance as unknown as { monto: { value: string } }).monto.value).toBe('200.00');
    expect((fixture.componentInstance as unknown as { referencia: { value: string } }).referencia.value).toBe('REF-123');
  });

  describe('ver comprobante', () => {
    it('abre la imagen solo por https, sin opener', async () => {
      cuenta.urlArchivo.mockResolvedValue({ url: 'https://almacen.test/c?firma=1', expiraEn: '' });
      montar();
      boton(el(), 'Ver comprobante')!.click();
      await asentar(fixture);
      expect(cuenta.urlArchivo).toHaveBeenCalledWith('arch-1');
      expect(ventana.opener).toBeNull();
      expect(ventana.location.replace).toHaveBeenCalledWith('https://almacen.test/c?firma=1');
    });

    it('una URL no https no se abre y dice que la imagen no está disponible', async () => {
      cuenta.urlArchivo.mockResolvedValue({ url: 'http://evil.test/c', expiraEn: '' });
      montar();
      boton(el(), 'Ver comprobante')!.click();
      await asentar(fixture);
      expect(ventana.location.replace).not.toHaveBeenCalled();
      expect(ventana.close).toHaveBeenCalled();
      expect(texto()).toContain('La imagen no está disponible por ahora.');
    });

    it.each([404, 503])('%s: imagen no disponible', async (status) => {
      cuenta.urlArchivo.mockRejectedValueOnce(errorHttp(status, status === 503 ? 'ARCHIVO_NO_DISPONIBLE' : undefined));
      montar();
      boton(el(), 'Ver comprobante')!.click();
      await asentar(fixture);
      expect(texto()).toContain('La imagen no está disponible por ahora.');
      expect(boton(el(), 'Reintentar')).toBeDefined();
    });

    it('si se cierra la sesión mientras se pide la URL, no navega y cierra la ventana en blanco', async () => {
      let soltar!: (v: { url: string; expiraEn: string }) => void;
      cuenta.urlArchivo.mockReturnValue(new Promise((r) => (soltar = r)));
      montar();
      boton(el(), 'Ver comprobante')!.click();
      usuario.set(null);
      soltar({ url: 'https://almacen.test/c?firma=1', expiraEn: '' });
      await asentar(fixture);
      expect(ventana.location.replace).not.toHaveBeenCalled();
      expect(ventana.close).toHaveBeenCalled();
      expect(el().querySelector('a.enlace')).toBeNull();
    });

    it('si el diálogo se destruye mientras se pide la URL, no navega y cierra la ventana en blanco', async () => {
      let soltar!: (v: { url: string; expiraEn: string }) => void;
      cuenta.urlArchivo.mockReturnValue(new Promise((r) => (soltar = r)));
      montar();
      boton(el(), 'Ver comprobante')!.click();
      fixture.destroy();
      soltar({ url: 'https://almacen.test/c?firma=1', expiraEn: '' });
      await new Promise((r) => setTimeout(r));
      expect(ventana.location.replace).not.toHaveBeenCalled();
      expect(ventana.close).toHaveBeenCalled();
    });

    it('ventana bloqueada por el navegador: ofrece el enlace de respaldo', async () => {
      abrir.mockReturnValue(null);
      cuenta.urlArchivo.mockResolvedValue({ url: 'https://almacen.test/c?firma=1', expiraEn: '' });
      montar();
      boton(el(), 'Ver comprobante')!.click();
      await asentar(fixture);
      const a = el().querySelector<HTMLAnchorElement>('a.enlace')!;
      expect(a.getAttribute('href')).toBe('https://almacen.test/c?firma=1');
      expect(a.rel).toContain('noopener');
    });
  });

  describe('validar', () => {
    it('envía opId, versionEsperada y datos; cierra como validado', async () => {
      api.validar.mockResolvedValue(undefined);
      montar();
      await validar();
      expect(api.validar).toHaveBeenCalledWith('cmp-1', expect.objectContaining({ versionEsperada: 3, monto: '200.00', medio: 'TRANSFERENCIA', referencia: 'REF-123', pagadoEn: '2026-12-20T18:00:00.000Z' }));
      expect(api.validar.mock.calls[0][1].opId).toMatch(/[0-9a-f-]{8,}/);
      expect(ref.close).toHaveBeenCalledWith('validado');
    });

    it('permite corregir el monto: se envía el corregido', async () => {
      api.validar.mockResolvedValue(undefined);
      montar();
      ctl('monto').setValue('150');
      await validar();
      expect(api.validar.mock.calls[0][1].monto).toBe('150.00');
    });

    it('dos éxitos seguidos: el segundo es otra intención (opId distinto, concluir() tras el éxito)', async () => {
      api.validar.mockResolvedValue(undefined);
      montar();
      await validar();
      // El diálogo real se cierra tras el éxito; el doble de MatDialogRef no, así que se libera el envío a mano.
      (fixture.componentInstance as unknown as { enCurso: { set(v: boolean): void } }).enCurso.set(false);
      await validar();
      expect(api.validar).toHaveBeenCalledTimes(2);
      expect(api.validar.mock.calls[1][1].opId).not.toBe(api.validar.mock.calls[0][1].opId);
    });

    it('monto 0, mayor a Q20,000 o referencia vacía: no envía', async () => {
      montar();
      ctl('monto').setValue('0');
      await validar();
      ctl('monto').setValue('20000.01');
      await validar();
      ctl('monto').setValue('200');
      ctl('referencia').setValue('   ');
      await validar();
      expect(api.validar).not.toHaveBeenCalled();
    });

    it('un reintento tras error de red reutiliza el mismo opId; si cambian los datos, genera otro', async () => {
      api.validar.mockRejectedValueOnce(errorHttp(500)).mockRejectedValueOnce(errorHttp(500)).mockResolvedValueOnce(undefined);
      montar();
      await validar();
      await validar();
      ctl('monto').setValue('199');
      await validar();
      const ids = api.validar.mock.calls.map((c) => c[1].opId);
      expect(ids[1]).toBe(ids[0]);
      expect(ids[2]).not.toBe(ids[0]);
    });

    it('429: conserva el opId, bloquea 30 s y luego reintenta con el mismo', async () => {
      api.validar.mockRejectedValueOnce(errorHttp(429));
      montar();
      await validar();
      expect(texto()).toContain('Demasiados intentos');
      expect(boton(el(), 'Validar y confirmar cita')!.disabled).toBe(true);
      expect(texto()).toContain('(30 s)');
      await validar();
      expect(api.validar).toHaveBeenCalledTimes(1);
    });

    it('429 y reintento al terminar la espera: mismo opId (no se duplica el pago)', async () => {
      api.validar.mockRejectedValueOnce(errorHttp(429)).mockResolvedValueOnce(undefined);
      montar();
      await validar();
      (fixture.componentInstance as unknown as { espera: { detener(): void } }).espera.detener();
      fixture.detectChanges();
      await validar();
      expect(api.validar).toHaveBeenCalledTimes(2);
      expect(api.validar.mock.calls[1][1].opId).toBe(api.validar.mock.calls[0][1].opId);
      expect(ref.close).toHaveBeenCalledWith('validado');
    });

    it('doble envío: mientras valida no manda otra petición y bloquea el cierre', async () => {
      let soltar!: () => void;
      api.validar.mockReturnValue(new Promise<void>((r) => (soltar = r)));
      montar();
      el().querySelector('form')!.dispatchEvent(new Event('submit'));
      el().querySelector('form')!.dispatchEvent(new Event('submit'));
      expect(api.validar).toHaveBeenCalledTimes(1);
      expect(ref.disableClose).toBe(true);
      soltar();
      await asentar(fixture);
    });

    it('REFERENCIA_DUPLICADA va al campo referencia', async () => {
      api.validar.mockRejectedValueOnce(errorHttp(409, 'REFERENCIA_DUPLICADA'));
      montar();
      await validar();
      expect(texto()).toContain('Ya existe un pago con esa referencia.');
      expect(ref.close).not.toHaveBeenCalled();
    });

    it('MONTO_EXCEDE_SALDO va al campo monto', async () => {
      api.validar.mockRejectedValueOnce(errorHttp(422, 'MONTO_EXCEDE_SALDO'));
      montar();
      await validar();
      expect(texto()).toContain('El monto es mayor que lo pendiente de la reserva.');
      expect(ref.close).not.toHaveBeenCalled();
    });

    it.each([
      [409, 'CARGO_NO_EDITABLE', 'El cobro de la reserva ya no admite pagos.'],
      [403, undefined, 'Tu rol no permite esta acción.'],
      [500, undefined, 'No se pudo completar. Inténtalo de nuevo.'],
      [0, undefined, 'Necesitas conexión a internet'],
    ])('error %s %s: texto y deja reintentar', async (status, codigo, esperado) => {
      api.validar.mockRejectedValueOnce(errorHttp(status, codigo));
      montar();
      await validar();
      expect(texto()).toContain(esperado);
      expect(ref.close).not.toHaveBeenCalled();
      expect(ref.disableClose).toBe(false);
    });

    it.each([
      [409, 'VERSION_DESACTUALIZADA', 'Otra persona modificó esto mientras lo veías.'],
      [409, 'TRANSICION_INVALIDA', 'El comprobante ya fue revisado'],
      [404, undefined, 'No encontramos esta información.'],
    ])('%s %s: cierra pidiendo recargar la bandeja', async (status, codigo, esperado) => {
      api.validar.mockRejectedValueOnce(errorHttp(status, codigo));
      montar();
      await validar();
      expect(ref.close).toHaveBeenCalledWith({ recargar: expect.stringContaining(esperado) });
    });
  });

  describe('rechazar', () => {
    it('exige elegir la categoría', async () => {
      montar();
      await rechazo();
      await confirmarRechazo();
      expect(texto()).toContain('Elige el motivo del rechazo.');
      expect(api.rechazar).not.toHaveBeenCalled();
    });

    it('envía versionEsperada y la categoría; cierra como rechazado', async () => {
      api.rechazar.mockResolvedValue(undefined);
      montar();
      await rechazo();
      motivo(0);
      await confirmarRechazo();
      expect(api.rechazar).toHaveBeenCalledWith('cmp-1', 3, expect.any(String));
      expect(ref.close).toHaveBeenCalledWith('rechazado');
    });

    it('Volver regresa al formulario de validación', async () => {
      montar();
      await rechazo();
      boton(el(), 'Volver')!.click();
      fixture.detectChanges();
      expect(boton(el(), 'Validar y confirmar cita')).toBeDefined();
    });

    it.each([
      [403, undefined, 'Tu rol no permite esta acción.'],
      [500, undefined, 'No se pudo completar. Inténtalo de nuevo.'],
    ])('error %s: texto y deja reintentar', async (status, codigo, esperado) => {
      api.rechazar.mockRejectedValueOnce(errorHttp(status, codigo));
      montar();
      await rechazo();
      motivo(0);
      await confirmarRechazo();
      expect(texto()).toContain(esperado);
      expect(ref.close).not.toHaveBeenCalled();
    });

    it('409 de versión: pide recargar', async () => {
      api.rechazar.mockRejectedValueOnce(errorHttp(409, 'VERSION_DESACTUALIZADA'));
      montar();
      await rechazo();
      motivo(0);
      await confirmarRechazo();
      expect(ref.close).toHaveBeenCalledWith({ recargar: expect.stringContaining('Otra persona modificó esto') });
    });

    it('429: bloquea el botón 30 s', async () => {
      api.rechazar.mockRejectedValueOnce(errorHttp(429));
      montar();
      await rechazo();
      motivo(0);
      await confirmarRechazo();
      expect(texto()).toContain('Demasiados intentos');
      expect(boton(el(), 'Rechazar comprobante')!.disabled).toBe(true);
    });
  });
});
