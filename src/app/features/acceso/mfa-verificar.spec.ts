import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { MfaVerificar } from './mfa-verificar';

describe('MfaVerificar', () => {
  const auth = { verificarMfa: vi.fn(), reiniciarLogin: vi.fn(), volverAlLogin: vi.fn(), destinoPostLogin: vi.fn(() => '/') };
  let navigateByUrl: ReturnType<typeof vi.spyOn>;

  function crear() {
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: auth }] });
    navigateByUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const f = TestBed.createComponent(MfaVerificar);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    return f;
  }
  afterEach(() => {
    document.querySelectorAll('dentapp-mfa-verificar').forEach((n) => n.remove());
    Object.values(auth).forEach((m) => m.mockClear());
  });
  const el = (f: { nativeElement: HTMLElement }) => f.nativeElement;
  async function enviar(f: ReturnType<typeof crear>, valor: string) {
    const i = el(f).querySelector('input')!;
    i.value = valor;
    i.dispatchEvent(new Event('input'));
    el(f).querySelector('form')!.dispatchEvent(new Event('submit'));
    await f.whenStable();
    f.detectChanges();
  }

  it('campo de un solo código, autocomplete one-time-code y sin envío automático al completar 6 dígitos', async () => {
    const f = crear();
    const i = el(f).querySelector('input')!;
    expect(i.getAttribute('autocomplete')).toBe('one-time-code');
    expect(i.getAttribute('inputmode')).toBe('numeric');
    i.value = '123456';
    i.dispatchEvent(new Event('input'));
    await f.whenStable();
    expect(auth.verificarMfa).not.toHaveBeenCalled();
  });

  it('quita espacios al pegar y envía los 6 dígitos', async () => {
    auth.verificarMfa.mockResolvedValue(undefined);
    const f = crear();
    await enviar(f, '123 456');
    expect(auth.verificarMfa).toHaveBeenCalledWith({ codigo: '123456' }, true);
    expect(navigateByUrl).toHaveBeenCalledWith('/');
  });

  it('«Confiar en este dispositivo» viene marcada y, si se desmarca, se envía false', async () => {
    auth.verificarMfa.mockResolvedValue(undefined);
    const f = crear();
    const caja = el(f).querySelector<HTMLInputElement>('input[type=checkbox]')!;
    expect(caja.checked).toBe(true);
    expect(el(f).textContent).toContain('Confiar en este dispositivo durante 90 días');
    caja.click();
    f.detectChanges();
    await enviar(f, '123456');
    expect(auth.verificarMfa).toHaveBeenCalledWith({ codigo: '123456' }, false);
  });

  it('código incompleto: error en el campo y no llama a la API', async () => {
    const f = crear();
    await enviar(f, '123');
    expect(auth.verificarMfa).not.toHaveBeenCalled();
    expect(el(f).textContent).toContain('Escribe los 6 dígitos que muestra tu app.');
  });

  it('CODIGO_INVALIDO se queda en la pantalla con su texto', async () => {
    auth.verificarMfa.mockRejectedValue(new HttpErrorResponse({ status: 401, error: { codigo: 'CODIGO_INVALIDO' } }));
    const f = crear();
    await enviar(f, '123456');
    expect(el(f).querySelector('[role="alert"]')?.textContent).toContain('El código no es correcto. Prueba con el que muestra tu app ahora.');
    expect(auth.reiniciarLogin).not.toHaveBeenCalled();
    // H1: no se duplica con el error de "6 dígitos"
    expect(el(f).textContent).not.toContain('Escribe los 6 dígitos');
  });

  it('H2: al cambiar entre código y código de recuperación el foco va al campo', async () => {
    const f = crear();
    (Array.from(el(f).querySelectorAll('button')).find((b) => b.textContent?.includes('código de recuperación')) as HTMLButtonElement).click();
    f.detectChanges();
    await new Promise((r) => setTimeout(r));
    expect(document.activeElement).toBe(el(f).querySelector('input'));
  });

  it('recuperación incorrecta tampoco duplica el error de longitud', async () => {
    auth.verificarMfa.mockRejectedValue(new HttpErrorResponse({ status: 401, error: { codigo: 'CODIGO_INVALIDO' } }));
    const f = crear();
    (Array.from(el(f).querySelectorAll('button')).find((b) => b.textContent?.includes('código de recuperación')) as HTMLButtonElement).click();
    f.detectChanges();
    await enviar(f, '7K2M-9QXD-4PTR-8VWB');
    expect(el(f).textContent).toContain('Ese código de recuperación no es válido o ya se usó.');
    expect(el(f).textContent).not.toContain('Escribe el código de recuperación completo.');
  });

  it('otro 401 (mfaToken vencido) vuelve al login con aviso; el bloqueo usa su propio texto', async () => {
    auth.verificarMfa.mockRejectedValue(new HttpErrorResponse({ status: 401, error: { codigo: 'MFA_TOKEN_INVALIDO' } }));
    const f = crear();
    await enviar(f, '123456');
    expect(auth.reiniciarLogin).toHaveBeenCalledWith('Pasó demasiado tiempo. Inicia sesión de nuevo.');
    auth.verificarMfa.mockRejectedValue(new HttpErrorResponse({ status: 401, error: { codigo: 'CREDENCIALES_INVALIDAS' } }));
    await enviar(f, '123456');
    expect(auth.reiniciarLogin).toHaveBeenLastCalledWith('No pudimos verificar tu acceso. Inicia sesión de nuevo.');
  });

  it('modo recuperación: cambia el encabezado, exige 16 caracteres y envía el código normalizado', async () => {
    auth.verificarMfa.mockResolvedValue(undefined);
    const f = crear();
    (Array.from(el(f).querySelectorAll('button')).find((b) => b.textContent?.includes('código de recuperación')) as HTMLButtonElement).click();
    f.detectChanges();
    expect(el(f).querySelector('h1')?.textContent).toContain('Usa un código de recuperación');
    await enviar(f, '7k2m-9qxd');
    expect(auth.verificarMfa).not.toHaveBeenCalled();
    expect(el(f).textContent).toContain('Escribe el código de recuperación completo.');
    await enviar(f, ' 7k2m-9qxd-4ptr-8vwb ');
    expect(auth.verificarMfa).toHaveBeenCalledWith({ codigoRecuperacion: '7K2M-9QXD-4PTR-8VWB' }, true);
  });
});
