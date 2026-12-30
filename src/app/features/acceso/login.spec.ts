import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { Login, TEXTO_CREDENCIALES } from './login';

describe('Login', () => {
  const aviso = signal<string | null>(null);
  const auth = { login: vi.fn(), destinoPostLogin: vi.fn(() => '/'), consumirAviso: vi.fn(() => aviso.set(null)), correoRecordado: '', aviso, salidaPendiente: signal(false), reintentarCierre: vi.fn() };
  let navigate: ReturnType<typeof vi.spyOn>;
  let navigateByUrl: ReturnType<typeof vi.spyOn>;

  function crear(textoAviso: string | null = null) {
    aviso.set(textoAviso);
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: auth }] });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    navigateByUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const f = TestBed.createComponent(Login);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    return f;
  }
  afterEach(() => {
    document.querySelectorAll('dentapp-login').forEach((n) => n.remove());
    auth.login.mockReset();
  });

  const el = (f: { nativeElement: HTMLElement }) => f.nativeElement;
  const escribir = async (f: ReturnType<typeof crear>, correo: string, pass: string) => {
    const [c, p] = Array.from(el(f).querySelectorAll('input'));
    c.value = correo;
    c.dispatchEvent(new Event('input'));
    p.value = pass;
    p.dispatchEvent(new Event('input'));
    el(f).querySelector('form')!.dispatchEvent(new Event('submit'));
    await f.whenStable();
    f.detectChanges();
  };

  it('tiene h1, etiquetas visibles, autocomplete correcto y contraseña oculta con botón accesible', () => {
    const f = crear();
    expect(el(f).querySelector('h1')?.textContent).toContain('Iniciar sesión');
    expect(el(f).textContent).toContain('Correo');
    const [c, p] = Array.from(el(f).querySelectorAll('input'));
    expect(c.getAttribute('autocomplete')).toBe('username');
    expect(p.getAttribute('autocomplete')).toBe('current-password');
    expect(p.type).toBe('password');
    const ojo = el(f).querySelector('button[aria-pressed]') as HTMLButtonElement;
    expect(ojo.getAttribute('aria-label')).toBe('Mostrar contraseña');
    ojo.click();
    f.detectChanges();
    expect(p.type).toBe('text');
    expect(ojo.getAttribute('aria-label')).toBe('Ocultar contraseña');
  });

  it('enlaza el aviso de privacidad y los términos en pestaña nueva con noopener noreferrer', () => {
    const f = crear();
    for (const ruta of ['/legal/privacidad', '/legal/terminos', '/legal/eliminar-cuenta']) {
      const a = el(f).querySelector<HTMLAnchorElement>(`a[href="${ruta}"]`)!;
      expect(a.target).toBe('_blank');
      expect(a.rel).toBe('noopener noreferrer');
    }
  });

  it('con campos vacíos muestra errores, no llama a la API y no deshabilita el botón', async () => {
    const f = crear();
    el(f).querySelector('form')!.dispatchEvent(new Event('submit'));
    await f.whenStable();
    f.detectChanges();
    expect(auth.login).not.toHaveBeenCalled();
    expect(el(f).textContent).toContain('Escribe tu correo.');
    expect(el(f).textContent).toContain('Escribe tu contraseña.');
    expect((el(f).querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBe(false);
  });

  it('envía el correo recortado y en minúsculas, y va al paso MFA que indique la API', async () => {
    auth.login.mockResolvedValue('CONFIGURAR');
    const f = crear();
    await escribir(f, '  Ana@Clinica.COM ', 'mi-clave');
    expect(auth.login).toHaveBeenCalledWith('ana@clinica.com', 'mi-clave');
    expect(navigate).toHaveBeenCalledWith(['/mfa/configurar']);
  });

  it('dispositivo de confianza (COMPLETADO): entra directo al destino sin pasar por MFA', async () => {
    auth.login.mockResolvedValue('COMPLETADO');
    auth.destinoPostLogin.mockReturnValue('/pacientes');
    const f = crear();
    await escribir(f, 'ana@clinica.com', 'mi-clave');
    expect(navigateByUrl).toHaveBeenCalledWith('/pacientes');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('ofrece «¿Olvidaste tu contraseña?» hacia /recuperar-password', () => {
    const f = crear();
    const a = Array.from(el(f).querySelectorAll('a')).find((x) => x.textContent?.includes('¿Olvidaste tu contraseña?'))!;
    expect(a.getAttribute('href')).toBe('/recuperar-password');
  });

  it('un 401 muestra siempre el mismo texto genérico, vacía la contraseña y conserva el correo', async () => {
    auth.login.mockRejectedValue(new HttpErrorResponse({ status: 401, error: { codigo: 'CREDENCIALES_INVALIDAS', mensaje: 'Usuario bloqueado' } }));
    const f = crear();
    await escribir(f, 'ana@clinica.com', 'mala');
    const alerta = el(f).querySelector('[role="alert"]');
    expect(alerta?.textContent).toContain(TEXTO_CREDENCIALES);
    expect(el(f).textContent).not.toContain('bloqueado');
    const [c, p] = Array.from(el(f).querySelectorAll('input'));
    expect(p.value).toBe('');
    expect(c.value).toBe('ana@clinica.com');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('429 y sin red usan los textos del catálogo', async () => {
    auth.login.mockRejectedValue(new HttpErrorResponse({ status: 429 }));
    const f = crear();
    await escribir(f, 'ana@clinica.com', 'x');
    expect(el(f).querySelector('[role="alert"]')?.textContent).toContain('Demasiados intentos');
    auth.login.mockRejectedValue(new HttpErrorResponse({ status: 0 }));
    await escribir(f, 'ana@clinica.com', 'x');
    expect(el(f).querySelector('[role="alert"]')?.textContent).toContain('No hay conexión con el servidor');
  });

  it('tras un error no aparece además "Escribe tu contraseña" (el formulario se reinicia sin estado de enviado)', async () => {
    auth.login.mockRejectedValue(new HttpErrorResponse({ status: 401, error: { codigo: 'CREDENCIALES_INVALIDAS' } }));
    const f = crear();
    await escribir(f, 'ana@clinica.com', 'mala');
    expect(el(f).textContent).not.toContain('Escribe tu contraseña.');
  });

  it('muestra el aviso informativo pendiente (p. ej. "Cerraste sesión.")', () => {
    const f = crear('Cerraste sesión.');
    expect(el(f).textContent).toContain('Cerraste sesión.');
  });
});
