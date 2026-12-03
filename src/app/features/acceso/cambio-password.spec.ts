import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { CambioPassword } from './cambio-password';

describe('CambioPassword', () => {
  const auth = { cambiarPassword: vi.fn(), recargarUsuario: vi.fn(() => Promise.reject(new Error('lento'))), marcarPasswordCambiada: vi.fn(), destinoPostLogin: vi.fn(() => '/'), cerrarSesion: vi.fn() };
  let navigateByUrl: ReturnType<typeof vi.spyOn>;

  function crear(obligatorio: boolean) {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: auth }, { provide: ActivatedRoute, useValue: { snapshot: { data: { obligatorio } } } }],
    });
    navigateByUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const f = TestBed.createComponent(CambioPassword);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    return f;
  }
  afterEach(() => {
    document.querySelectorAll('dentapp-cambio-password').forEach((n) => n.remove());
    Object.values(auth).forEach((m) => m.mockClear());
  });

  const el = (f: { nativeElement: HTMLElement }) => f.nativeElement;
  async function enviar(f: ReturnType<typeof crear>, actual: string, nueva: string, repetir: string) {
    const [a, n, r] = Array.from(el(f).querySelectorAll('input'));
    for (const [i, v] of [[a, actual], [n, nueva], [r, repetir]] as const) {
      i.value = v;
      i.dispatchEvent(new Event('input'));
    }
    el(f).querySelector('form')!.dispatchEvent(new Event('submit'));
    await f.whenStable();
    f.detectChanges();
  }

  it('modo obligatorio: textos, autocomplete y botón de cerrar sesión', () => {
    const f = crear(true);
    expect(el(f).querySelector('h1')?.textContent).toContain('Crea tu contraseña');
    expect(el(f).textContent).toContain('Contraseña temporal');
    const [a, n, r] = Array.from(el(f).querySelectorAll('input'));
    expect([a, n, r].map((i) => i.getAttribute('autocomplete'))).toEqual(['current-password', 'new-password', 'new-password']);
    expect(Array.from(el(f).querySelectorAll('button')).some((b) => b.textContent?.includes('Cerrar sesión'))).toBe(true);
  });

  it('valida longitud mínima de 12, coincidencia y diferencia con la actual (sin reglas de símbolos)', async () => {
    const f = crear(true);
    await enviar(f, 'Temporal-123456', 'corta', 'otra');
    expect(auth.cambiarPassword).not.toHaveBeenCalled();
    expect(el(f).textContent).toContain('Usa al menos 12 caracteres.');
    expect(el(f).textContent).toContain('Las contraseñas no coinciden.');
    await enviar(f, 'Temporal-123456', 'Temporal-123456', 'Temporal-123456');
    expect(el(f).textContent).toContain('La contraseña nueva debe ser distinta de la temporal.');
    expect(auth.cambiarPassword).not.toHaveBeenCalled();
  });

  it('frase larga sin mayúsculas ni símbolos es válida; al guardar recarga el usuario y va al destino', async () => {
    auth.cambiarPassword.mockResolvedValue(undefined);
    const f = crear(true);
    await enviar(f, 'Temporal-123456', 'cuatro palabras que solo yo se', 'cuatro palabras que solo yo se');
    expect(auth.cambiarPassword).toHaveBeenCalledWith('Temporal-123456', 'cuatro palabras que solo yo se');
    expect(auth.marcarPasswordCambiada).toHaveBeenCalled();
    expect(auth.recargarUsuario).toHaveBeenCalled(); // aunque falle, no bloquea el flujo
    expect(navigateByUrl).toHaveBeenCalledWith('/');
  });

  it('PASSWORD_ACTUAL_INCORRECTA se marca en el campo y no es un error global', async () => {
    auth.cambiarPassword.mockRejectedValue(new HttpErrorResponse({ status: 401, error: { codigo: 'PASSWORD_ACTUAL_INCORRECTA' } }));
    const f = crear(true);
    await enviar(f, 'mal', 'cuatro palabras que solo yo se', 'cuatro palabras que solo yo se');
    expect(el(f).textContent).toContain('La contraseña temporal no es correcta.');
    expect(el(f).querySelector('[role="alert"]')).toBeNull();
    expect(navigateByUrl).not.toHaveBeenCalled();
  });

  it('modo voluntario: tras guardar vacía los campos y confirma con el aviso de sesiones cerradas', async () => {
    auth.cambiarPassword.mockResolvedValue(undefined);
    const f = crear(false);
    expect(el(f).querySelector('h1')?.textContent).toContain('Cambiar contraseña');
    await enviar(f, 'actual-vieja-123', 'una frase larga y nueva', 'una frase larga y nueva');
    expect(el(f).textContent).toContain('Cerramos tus otras sesiones por seguridad.');
    expect(Array.from(el(f).querySelectorAll('input')).every((i) => i.value === '')).toBe(true);
    expect(navigateByUrl).not.toHaveBeenCalled();
  });

  it('desde el segundo fallo seguido avisa del bloqueo', async () => {
    auth.cambiarPassword.mockRejectedValue(new HttpErrorResponse({ status: 401, error: { codigo: 'PASSWORD_ACTUAL_INCORRECTA' } }));
    const f = crear(false);
    await enviar(f, 'mal1', 'una frase larga y nueva', 'una frase larga y nueva');
    expect(el(f).textContent).not.toContain('bloquean la cuenta');
    await enviar(f, 'mal2', 'una frase larga y nueva', 'una frase larga y nueva');
    expect(el(f).textContent).toContain('Varios intentos fallidos bloquean la cuenta por 15 minutos.');
  });
});
