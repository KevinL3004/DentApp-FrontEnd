import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PortalService } from '../../core/portal/portal.service';
import { enviar, errorPortal, escribir, esperar, texto } from '../../../testing/portal';
import { EliminarCuentaLegal } from './eliminar-cuenta';

describe('EliminarCuentaLegal (/legal/eliminar-cuenta)', () => {
  const servicio = { solicitarBorrado: vi.fn() };
  beforeEach(() => servicio.solicitarBorrado.mockReset());

  function montar() {
    TestBed.configureTestingModule({ imports: [EliminarCuentaLegal], providers: [provideRouter([]), { provide: PortalService, useValue: servicio }] });
    const f = TestBed.createComponent(EliminarCuentaLegal);
    f.detectChanges();
    return f;
  }

  it('explica el proceso: Cuenta → Eliminar mi cuenta, qué se borra y que el expediente se conserva; un solo h1', () => {
    const f = montar();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelectorAll('h1')).toHaveLength(1);
    expect(el.querySelector('h1')!.textContent).toContain('Eliminar mi cuenta');
    expect(texto(f)).toContain('Cuenta');
    expect(texto(f)).toContain('Eliminar mi cuenta');
    expect(texto(f)).toContain('conserva tu expediente clínico');
  });

  it('el formulario de solicitud pública responde igual exista o no la cuenta (mensaje uniforme)', async () => {
    servicio.solicitarBorrado.mockResolvedValue({});
    const f = montar();
    escribir(f, 0, 'Clinica-Sonrisa');
    escribir(f, 1, '55551234');
    enviar(f);
    await esperar(f);
    expect(servicio.solicitarBorrado).toHaveBeenCalledWith('clinica-sonrisa', '55551234');
    expect(texto(f)).toContain('Si los datos coinciden');
  });

  it('un 429 muestra «Demasiados intentos» y bloquea el reenvío 30 s', async () => {
    servicio.solicitarBorrado.mockRejectedValueOnce(errorPortal(429));
    const f = montar();
    escribir(f, 0, 'clinica-sonrisa');
    escribir(f, 1, '55551234');
    enviar(f);
    await esperar(f);
    expect(texto(f)).toContain('Demasiados intentos');
    expect(texto(f)).toContain('Espera 30 s');
  });

  it('enlaza privacidad y términos en pestaña nueva con noopener noreferrer', () => {
    const el = montar().nativeElement as HTMLElement;
    for (const ruta of ['/legal/privacidad', '/legal/terminos']) {
      const a = el.querySelector<HTMLAnchorElement>(`a[href="${ruta}"]`)!;
      expect(a.target).toBe('_blank');
      expect(a.rel).toBe('noopener noreferrer');
    }
  });
});
