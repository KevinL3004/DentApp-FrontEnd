import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { CodigosRecuperacion } from './codigos-recuperacion';

describe('CodigosRecuperacion', () => {
  const codigos = signal<{ codigos: string[]; correo: string } | null>({
    codigos: Array.from({ length: 10 }, (_, i) => `AAAA-BBBB-CCCC-${String(1000 + i)}`),
    correo: 'ana@clinica.com',
  });
  const auth = { codigosPendientes: codigos, descartarCodigos: vi.fn(), destinoPostLogin: vi.fn(() => '/') };

  function crear() {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: auth }] });
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const f = TestBed.createComponent(CodigosRecuperacion);
    f.detectChanges();
    return f;
  }
  const el = (f: { nativeElement: HTMLElement }) => f.nativeElement;

  it('muestra los 10 códigos y el aviso de que solo se ven una vez; no hay "Omitir"', () => {
    const f = crear();
    expect(el(f).querySelectorAll('ol.codigos li').length).toBe(10);
    expect(el(f).querySelector('[role="note"]')?.textContent).toContain('Solo los verás ahora');
    expect(el(f).textContent).not.toContain('Omitir');
  });

  it('"Continuar" está deshabilitado hasta marcar la casilla; al continuar descarta los códigos de la memoria', async () => {
    const f = crear();
    const continuar = Array.from(el(f).querySelectorAll('button')).find((b) => b.textContent?.includes('Continuar')) as HTMLButtonElement;
    expect(continuar.disabled).toBe(true);
    (el(f).querySelector('input[type=checkbox]') as HTMLInputElement).click();
    f.detectChanges();
    expect(continuar.disabled).toBe(false);
    continuar.click();
    await f.whenStable();
    expect(auth.descartarCodigos).toHaveBeenCalled();
  });

  it('incluye un bloque solo para impresión con título, correo y los códigos, sin datos de pacientes', () => {
    const f = crear();
    const imp = el(f).querySelector('.solo-impresion') as HTMLElement;
    expect(imp.textContent).toContain('Códigos de recuperación de DentApp');
    expect(imp.textContent).toContain('ana@clinica.com');
    expect(imp.querySelectorAll('li').length).toBe(10);
    expect(el(f).querySelector('.no-imprimir')).not.toBeNull();
  });

  it('avisa antes de cerrar o recargar mientras haya códigos pendientes', () => {
    const f = crear();
    const ev = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    f.destroy();
  });
});
