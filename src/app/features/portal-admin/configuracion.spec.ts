import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Subject } from 'rxjs';
import { errorHttp } from '../../../testing/expediente';
import { asentar, boton, configuracion, textoDe } from '../../../testing/portal-admin';
import { PortalAdminService } from '../../core/portal-admin/portal-admin.service';
import { PortalConfiguracion } from './configuracion';

type Controles = Record<'slug' | 'medios' | 'telefono' | 'monto' | 'horas', { setValue(v: string): void; value: string }> & { activo: { set(v: boolean): void; (): boolean } };

describe('PortalConfiguracion (A5)', () => {
  const api = { configuracion: vi.fn(), guardarConfiguracion: vi.fn() };
  const abrir = vi.fn();
  let fixture: ComponentFixture<PortalConfiguracion>;
  const el = () => fixture.nativeElement as HTMLElement;
  const texto = () => textoDe(el());
  const c = () => fixture.componentInstance as unknown as Controles;

  async function montar(inicial = configuracion()) {
    api.configuracion.mockResolvedValueOnce(inicial);
    TestBed.configureTestingModule({ imports: [PortalConfiguracion], providers: [{ provide: PortalAdminService, useValue: api }] });
    TestBed.inject(MatDialog).open = abrir as never;
    vi.spyOn(TestBed.inject(MatSnackBar), 'open').mockReturnValue(undefined as never);
    fixture = TestBed.createComponent(PortalConfiguracion);
    fixture.detectChanges();
    await asentar(fixture);
  }
  const guardar = async () => {
    el().querySelector('form')!.dispatchEvent(new Event('submit'));
    await asentar(fixture);
  };
  beforeEach(() => {
    api.configuracion.mockReset();
    api.guardarConfiguracion.mockReset();
    abrir.mockReset();
  });

  it('carga y precarga los valores (teléfono sin +502, monto normalizado)', async () => {
    await montar();
    expect(c().slug.value).toBe('sonrisa');
    expect(c().telefono.value).toBe('22223333');
    expect(c().monto.value).toBe('200.00');
    expect(c().horas.value).toBe('2');
    expect(texto()).toContain('/p/sonrisa');
  });

  it.each([
    [500, 'No se pudo cargar. Inténtalo de nuevo.'],
    [403, 'No tienes acceso a esta sección.'],
    [0, 'Necesitas conexión a internet'],
  ])('error al cargar %s: texto y Reintentar', async (status, esperado) => {
    api.configuracion.mockRejectedValueOnce(errorHttp(status)).mockResolvedValueOnce(configuracion());
    TestBed.configureTestingModule({ imports: [PortalConfiguracion], providers: [{ provide: PortalAdminService, useValue: api }] });
    fixture = TestBed.createComponent(PortalConfiguracion);
    fixture.detectChanges();
    await asentar(fixture);
    expect(texto()).toContain(esperado);
    boton(el(), 'Reintentar')!.click();
    await asentar(fixture);
    expect(c().slug.value).toBe('sonrisa');
  });

  it('carga: muestra Cargando mientras espera', async () => {
    let soltar!: (v: ReturnType<typeof configuracion>) => void;
    api.configuracion.mockReturnValueOnce(new Promise((r) => (soltar = r)));
    TestBed.configureTestingModule({ imports: [PortalConfiguracion], providers: [{ provide: PortalAdminService, useValue: api }] });
    fixture = TestBed.createComponent(PortalConfiguracion);
    fixture.detectChanges();
    expect(texto()).toContain('Cargando…');
    soltar(configuracion());
    await asentar(fixture);
  });

  describe('guardar', () => {
    it('envía el reemplazo completo con versionEsperada, teléfono con +502 y monto normalizado', async () => {
      api.guardarConfiguracion.mockResolvedValue(configuracion({ version: 6, montoReserva: '250.00' }));
      await montar();
      c().monto.setValue('250');
      c().horas.setValue('24');
      await guardar();
      expect(api.guardarConfiguracion).toHaveBeenCalledWith({
        versionEsperada: 5,
        portalActivo: true,
        portalSlug: 'sonrisa',
        portalMediosPago: 'Banrural 123-4\nBI 987-6',
        portalTelefono: '+50222223333',
        montoReserva: '250.00',
        portalAnticipacionMinHoras: 24,
      });
      expect(texto()).not.toContain('Algo salió mal');
    });

    it('vacíos opcionales viajan como null', async () => {
      api.guardarConfiguracion.mockResolvedValue(configuracion({ version: 6 }));
      await montar();
      c().medios.setValue('   ');
      c().telefono.setValue('');
      await guardar();
      expect(api.guardarConfiguracion).toHaveBeenCalledWith(expect.objectContaining({ portalMediosPago: null, portalTelefono: null }));
    });

    it('tras guardar usa la versión nueva en el siguiente guardado', async () => {
      api.guardarConfiguracion.mockResolvedValueOnce(configuracion({ version: 6 })).mockResolvedValueOnce(configuracion({ version: 7 }));
      await montar();
      await guardar();
      c().horas.setValue('5');
      await guardar();
      expect(api.guardarConfiguracion.mock.calls[1][0].versionEsperada).toBe(6);
    });

    it('monto máximo Q20,000: 20000 pasa, 20000.01 no', async () => {
      api.guardarConfiguracion.mockResolvedValue(configuracion({ version: 6 }));
      await montar();
      c().monto.setValue('20000.01');
      await guardar();
      expect(api.guardarConfiguracion).not.toHaveBeenCalled();
      expect(texto()).toContain('El monto máximo es Q 20,000.00.');
      c().monto.setValue('20000');
      await guardar();
      expect(api.guardarConfiguracion).toHaveBeenCalledWith(expect.objectContaining({ montoReserva: '20000.00' }));
    });

    it('monto 0 es válido (el servicio acepta ≥ 0)', async () => {
      api.guardarConfiguracion.mockResolvedValue(configuracion({ version: 6, montoReserva: '0.00' }));
      await montar();
      c().monto.setValue('0');
      await guardar();
      expect(api.guardarConfiguracion).toHaveBeenCalledWith(expect.objectContaining({ montoReserva: '0.00' }));
    });

    it.each(['', '-5', 'abc'])('monto inválido "%s" no se envía', async (m) => {
      await montar();
      c().monto.setValue(m);
      await guardar();
      expect(api.guardarConfiguracion).not.toHaveBeenCalled();
    });

    it('medios de pago: máx. 500 caracteres y sin < ni >', async () => {
      api.guardarConfiguracion.mockResolvedValue(configuracion({ version: 6 }));
      await montar();
      c().medios.setValue('x'.repeat(501));
      await guardar();
      expect(texto()).toContain('Máximo 500 caracteres.');
      c().medios.setValue('<b>pagar</b>');
      await guardar();
      expect(texto()).toContain('Solo texto plano');
      expect(api.guardarConfiguracion).not.toHaveBeenCalled();
      c().medios.setValue('x'.repeat(500));
      await guardar();
      expect(api.guardarConfiguracion).toHaveBeenCalled();
    });

    it('los medios de pago se muestran como texto, nunca como HTML', async () => {
      await montar(configuracion({ portalMediosPago: '<img src=x onerror=alert(1)>' }));
      expect(el().querySelector('.vista img')).toBeNull();
      expect(el().querySelector('.vista')!.textContent).toContain('<img src=x');
    });

    it('slug inválido o vacío con el portal activo no se envía', async () => {
      await montar();
      c().slug.setValue('-malo-');
      await guardar();
      expect(texto()).toContain('Usa 3 a 40 letras minúsculas');
      c().slug.setValue('');
      await guardar();
      expect(texto()).toContain('Escribe el identificador del enlace para activar el portal.');
      expect(api.guardarConfiguracion).not.toHaveBeenCalled();
    });

    it.each(['-1', '169', '1.5', 'abc', ''])('horas inválidas "%s" no se envían', async (h) => {
      await montar();
      c().horas.setValue(h);
      await guardar();
      expect(api.guardarConfiguracion).not.toHaveBeenCalled();
    });

    it('teléfono con menos de 8 dígitos no se envía', async () => {
      await montar();
      c().telefono.setValue('123');
      await guardar();
      expect(texto()).toContain('El teléfono debe tener 8 dígitos.');
      expect(api.guardarConfiguracion).not.toHaveBeenCalled();
    });

    it('desactivar pide confirmación: cancelar no guarda; confirmar sí', async () => {
      const cierre = new Subject<unknown>();
      abrir.mockReturnValue({ afterClosed: () => cierre });
      api.guardarConfiguracion.mockResolvedValue(configuracion({ portalActivo: false, version: 6 }));
      await montar();
      c().activo.set(false);
      el().querySelector('form')!.dispatchEvent(new Event('submit'));
      await asentar(fixture);
      expect(abrir.mock.calls[0][1].data.titulo).toBe('Desactivar el portal');
      cierre.next(false);
      await asentar(fixture);
      expect(api.guardarConfiguracion).not.toHaveBeenCalled();
    });

    it('confirmar la desactivación guarda con portalActivo=false', async () => {
      abrir.mockReturnValue({ afterClosed: () => ({ subscribe: (f: (v: unknown) => void) => f(true) }) });
      api.guardarConfiguracion.mockResolvedValue(configuracion({ portalActivo: false, version: 6 }));
      await montar();
      c().activo.set(false);
      await guardar();
      expect(api.guardarConfiguracion).toHaveBeenCalledWith(expect.objectContaining({ portalActivo: false }));
    });

    it('doble envío: mientras guarda no manda otra petición', async () => {
      let soltar!: (v: ReturnType<typeof configuracion>) => void;
      api.guardarConfiguracion.mockReturnValue(new Promise((r) => (soltar = r)));
      await montar();
      el().querySelector('form')!.dispatchEvent(new Event('submit'));
      el().querySelector('form')!.dispatchEvent(new Event('submit'));
      await asentar(fixture);
      expect(api.guardarConfiguracion).toHaveBeenCalledTimes(1);
      soltar(configuracion({ version: 6 }));
      await asentar(fixture);
    });
  });

  describe('errores al guardar', () => {
    it('409 VERSION_DESACTUALIZADA: aviso de versión y "Cargar los datos nuevos" recarga', async () => {
      api.guardarConfiguracion.mockRejectedValueOnce(errorHttp(409, 'VERSION_DESACTUALIZADA'));
      await montar();
      await guardar();
      expect(el().querySelector('dentapp-aviso-version')).not.toBeNull();
      api.configuracion.mockResolvedValueOnce(configuracion({ version: 9, portalSlug: 'otra' }));
      const recargar = [...el().querySelectorAll<HTMLButtonElement>('dentapp-aviso-version button')][0];
      recargar.click();
      await asentar(fixture);
      expect(c().slug.value).toBe('otra');
      expect(el().querySelector('dentapp-aviso-version')).toBeNull();
    });

    it('409 SLUG_EN_USO: el texto queda en el campo del enlace', async () => {
      api.guardarConfiguracion.mockRejectedValueOnce(errorHttp(409, 'SLUG_EN_USO'));
      await montar();
      await guardar();
      expect(texto()).toContain('Ese enlace ya lo usa otra clínica. Elige otro.');
    });

    it('422 MONTO_INVALIDO: el texto queda en el campo del monto', async () => {
      api.guardarConfiguracion.mockRejectedValueOnce(errorHttp(422, 'MONTO_INVALIDO'));
      await montar();
      await guardar();
      expect(texto()).toContain('El monto no es válido.');
    });

    it.each([
      [403, undefined, 'Tu rol no permite esta acción.'],
      [400, undefined, 'Revisa los campos marcados.'],
      [422, undefined, 'Revisa los campos marcados.'],
      [500, undefined, 'No se pudo completar. Inténtalo de nuevo.'],
      [0, undefined, 'Necesitas conexión a internet'],
    ])('error %s: texto general y se puede reintentar', async (status, codigo, esperado) => {
      api.guardarConfiguracion.mockRejectedValueOnce(errorHttp(status, codigo));
      await montar();
      await guardar();
      expect(texto()).toContain(esperado);
      expect(boton(el(), 'Guardar cambios')!.disabled).toBe(false);
    });

    it('429: bloquea Guardar 30 s', async () => {
      api.guardarConfiguracion.mockRejectedValueOnce(errorHttp(429));
      await montar();
      await guardar();
      expect(texto()).toContain('Demasiados intentos');
      expect(boton(el(), 'Guardar cambios')!.disabled).toBe(true);
      expect(texto()).toContain('(30 s)');
    });
  });

  describe('cambios sin guardar', () => {
    it('hayCambios() es falso al cargar, verdadero al editar y falso tras descartar', async () => {
      await montar();
      expect(fixture.componentInstance.hayCambios()).toBe(false);
      c().horas.setValue('9');
      fixture.detectChanges();
      expect(fixture.componentInstance.hayCambios()).toBe(true);
      boton(el(), 'Descartar')!.click();
      expect(fixture.componentInstance.hayCambios()).toBe(false);
      expect(c().horas.value).toBe('2');
    });

    it('cambiar el enlace advierte que los enlaces impresos dejan de funcionar', async () => {
      await montar();
      expect(texto()).not.toContain('Los enlaces y QR impresos dejarán de funcionar.');
      c().slug.setValue('nuevo-slug');
      fixture.detectChanges();
      expect(texto()).toContain('Los enlaces y QR impresos dejarán de funcionar.');
    });
  });
});
