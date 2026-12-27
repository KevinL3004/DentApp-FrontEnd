import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PortalService } from '../../core/portal/portal.service';
import { enviar, errorPortal, escribir, esperar, texto } from '../../../testing/portal';
import { PortalCuentaEliminada, PortalEliminarCuenta, PortalSolicitarBorrado } from './portal-borrado';

describe('Borrado de cuenta (pantallas públicas)', () => {
  const servicio = { solicitarBorrado: vi.fn() };
  beforeEach(() => {
    servicio.solicitarBorrado.mockReset();
  });

  function montar<T>(tipo: new () => T): ComponentFixture<T> {
    TestBed.configureTestingModule({ imports: [tipo], providers: [provideRouter([]), { provide: PortalService, useValue: servicio }] });
    const f = TestBed.createComponent(tipo);
    f.detectChanges();
    return f;
  }

  it('instrucciones: explica las tres formas y enlaza a la solicitud', () => {
    const f = montar(PortalEliminarCuenta);
    expect(texto(f)).toContain('Eliminar mi cuenta');
    expect(texto(f)).toContain('Desde tu portal');
    expect((f.nativeElement as HTMLElement).querySelector('a[href="/portal/solicitar-borrado"]')).not.toBeNull();
  });

  it('solicitud: valida el código y el celular o correo antes de enviar', async () => {
    const f = montar(PortalSolicitarBorrado);
    enviar(f);
    await esperar(f);
    expect(servicio.solicitarBorrado).not.toHaveBeenCalled();
    expect(texto(f)).toContain('Escribe el código de la clínica.');
    expect(texto(f)).toContain('Escribe tu celular o tu correo.');
  });

  it('solicitud: la respuesta es siempre la misma, no confirma si los datos existen', async () => {
    servicio.solicitarBorrado.mockResolvedValue({});
    const f = montar(PortalSolicitarBorrado);
    escribir(f, 0, 'Clinica-Sonrisa');
    escribir(f, 1, '55551234');
    enviar(f);
    await esperar(f);
    expect(servicio.solicitarBorrado).toHaveBeenCalledWith('clinica-sonrisa', '55551234');
    expect(texto(f)).toContain('Si los datos coinciden');
  });

  it('solicitud: un fallo muestra el texto del catálogo y un 429 espera 30 s', async () => {
    servicio.solicitarBorrado.mockRejectedValue(errorPortal(429));
    const f = montar(PortalSolicitarBorrado);
    escribir(f, 0, 'clinica-sonrisa');
    escribir(f, 1, '55551234');
    enviar(f);
    await esperar(f);
    expect(texto(f)).toContain('Demasiados intentos');
    expect(texto(f)).toContain('Espera 30 s');
  });

  it('incrustada: el título baja a h2 (sin segundo h1) y no ofrece «Volver» al portal', async () => {
    servicio.solicitarBorrado.mockResolvedValue({});
    TestBed.configureTestingModule({ imports: [PortalSolicitarBorrado], providers: [provideRouter([]), { provide: PortalService, useValue: servicio }] });
    const f = TestBed.createComponent(PortalSolicitarBorrado);
    f.componentRef.setInput('incrustado', true);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('h1')).toBeNull();
    expect(el.querySelector('h2')!.textContent).toContain('Pedir que eliminen mi cuenta');
    escribir(f, 0, 'clinica-sonrisa');
    escribir(f, 1, '55551234');
    enviar(f);
    await esperar(f);
    expect(texto(f)).toContain('Si los datos coinciden');
    expect(el.querySelector('a[href="/portal/entrar"]')).toBeNull();
  });

  it('cuenta eliminada: pantalla neutra con salida a entrar', () => {
    const f = montar(PortalCuentaEliminada);
    expect(texto(f)).toContain('Tu cuenta fue eliminada.');
    expect((f.nativeElement as HTMLElement).querySelector('a[href="/portal/entrar"]')).not.toBeNull();
  });
});
