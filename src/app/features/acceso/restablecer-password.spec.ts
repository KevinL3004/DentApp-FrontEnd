import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '../../core/auth/auth.service';
import { RecuperacionService } from '../../core/auth/recuperacion.service';
import { AVISO_RESTABLECIDA, RestablecerPassword, tomarTokenDeLaUrl } from './restablecer-password';

const TOKEN = 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8S9t0U-_';
const FRASE = 'una frase larga y segura';

describe('tomarTokenDeLaUrl', () => {
  afterEach(() => history.replaceState(null, '', '/'));

  it('lee #t= y lo quita de la URL en el acto (sin tocar la ruta)', () => {
    history.replaceState(null, '', `/restablecer-password#t=${TOKEN}`);
    expect(tomarTokenDeLaUrl(document)).toBe(TOKEN);
    expect(location.hash).toBe('');
    expect(location.pathname).toBe('/restablecer-password');
  });

  it('sin fragmento devuelve null', () => {
    history.replaceState(null, '', '/restablecer-password');
    expect(tomarTokenDeLaUrl(document)).toBeNull();
  });
});

describe('RestablecerPassword', () => {
  const recuperacion = { restablecer: vi.fn() };
  const auth = { sesionRevocadaPorServidor: vi.fn() };

  function crear(hash: string) {
    history.replaceState(null, '', `/restablecer-password${hash}`);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: RecuperacionService, useValue: recuperacion }, { provide: AuthService, useValue: auth }],
    });
    const f = TestBed.createComponent(RestablecerPassword);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    return f;
  }
  afterEach(() => {
    document.querySelectorAll('dentapp-restablecer-password').forEach((n) => n.remove());
    recuperacion.restablecer.mockReset();
    auth.sesionRevocadaPorServidor.mockClear();
    history.replaceState(null, '', '/');
  });
  const el = (f: { nativeElement: HTMLElement }) => f.nativeElement;
  async function enviar(f: ReturnType<typeof crear>, nueva: string, repetir: string) {
    const [n, r] = Array.from(el(f).querySelectorAll('input'));
    for (const [i, v] of [[n, nueva], [r, repetir]] as const) {
      i.value = v;
      i.dispatchEvent(new Event('input'));
    }
    el(f).querySelector('form')!.dispatchEvent(new Event('submit'));
    await f.whenStable();
    f.detectChanges();
  }

  it('con un token válido muestra el formulario y borra el token de la URL', () => {
    const f = crear(`#t=${TOKEN}`);
    expect(location.hash).toBe('');
    expect(el(f).querySelector('form')).not.toBeNull();
    const [n, r] = Array.from(el(f).querySelectorAll('input'));
    expect([n.getAttribute('autocomplete'), r.getAttribute('autocomplete')]).toEqual(['new-password', 'new-password']);
  });

  it('sin token o con formato roto muestra el enlace inválido sin llamar a la API', () => {
    for (const hash of ['', '#t=corto', '#t=' + 'ñ'.repeat(43)]) {
      TestBed.resetTestingModule();
      document.querySelectorAll('dentapp-restablecer-password').forEach((n) => n.remove());
      const f = crear(hash);
      expect(el(f).querySelector('form')).toBeNull();
      expect(el(f).textContent).toContain('El enlace ya no es válido');
      expect(el(f).querySelector('a[href="/recuperar-password"]')).not.toBeNull();
    }
    expect(recuperacion.restablecer).not.toHaveBeenCalled();
  });

  it('valida longitud y coincidencia antes de llamar a la API', async () => {
    const f = crear(`#t=${TOKEN}`);
    await enviar(f, 'corta', 'otra');
    expect(recuperacion.restablecer).not.toHaveBeenCalled();
    expect(el(f).textContent).toContain('Usa al menos 12 caracteres.');
    expect(el(f).textContent).toContain('Las contraseñas no coinciden.');
  });

  it('204: envía token y contraseña, y vuelve al login con el aviso de sesiones cerradas', async () => {
    recuperacion.restablecer.mockResolvedValue(undefined);
    const f = crear(`#t=${TOKEN}`);
    await enviar(f, FRASE, FRASE);
    expect(recuperacion.restablecer).toHaveBeenCalledWith(TOKEN, FRASE);
    expect(auth.sesionRevocadaPorServidor).toHaveBeenCalledWith(AVISO_RESTABLECIDA);
    expect(AVISO_RESTABLECIDA).toContain('Cerramos tus sesiones');
  });

  it('400 ENLACE_INVALIDO: pasa al estado de enlace inválido con botón para pedir otro', async () => {
    recuperacion.restablecer.mockRejectedValueOnce(new HttpErrorResponse({ status: 400, error: { codigo: 'ENLACE_INVALIDO' } }));
    const f = crear(`#t=${TOKEN}`);
    await enviar(f, FRASE, FRASE);
    expect(el(f).textContent).toContain('El enlace ya no es válido');
    expect(el(f).querySelector('form')).toBeNull();
    expect(el(f).querySelector('a[href="/recuperar-password"]')).not.toBeNull();
    expect(auth.sesionRevocadaPorServidor).not.toHaveBeenCalled();
  });

  it.each(['PASSWORD_DEBIL', 'PASSWORD_COMUN', 'PASSWORD_IGUAL'])('400 %s: error en el campo, conserva lo escrito y reintenta con el mismo token', async (codigo) => {
    recuperacion.restablecer.mockRejectedValueOnce(new HttpErrorResponse({ status: 400, error: { codigo } }));
    const f = crear(`#t=${TOKEN}`);
    await enviar(f, FRASE, FRASE);
    const [n] = Array.from(el(f).querySelectorAll('input'));
    expect(n.value).toBe(FRASE);
    expect(el(f).querySelector('form')).not.toBeNull();
    expect(el(f).querySelector('[role="alert"]')?.textContent ?? el(f).textContent).toMatch(/contraseña/i);
    recuperacion.restablecer.mockResolvedValueOnce(undefined);
    await enviar(f, FRASE + ' mejor', FRASE + ' mejor');
    expect(recuperacion.restablecer).toHaveBeenLastCalledWith(TOKEN, FRASE + ' mejor');
  });
});

describe('RestablecerPassword: el token tampoco queda en el Router', () => {
  afterEach(() => history.replaceState(null, '', '/'));

  it('tras abrir /restablecer-password#t=… la URL del Router y la del navegador ya no llevan el token', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'restablecer-password', component: RestablecerPassword }]),
        { provide: RecuperacionService, useValue: { restablecer: vi.fn() } },
        { provide: AuthService, useValue: { sesionRevocadaPorServidor: vi.fn() } },
      ],
    });
    const router = TestBed.inject(Router);
    const harness = await RouterTestingHarness.create();
    const f = await harness.navigateByUrl(`/restablecer-password#t=${TOKEN}`, RestablecerPassword);
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(router.url).toBe('/restablecer-password');
    expect(router.url).not.toContain('t=');
    expect(location.hash).toBe('');
    expect(f).toBeInstanceOf(RestablecerPassword);
    // El formulario sigue disponible: el token ya se había leído.
    const host = harness.fixture.nativeElement as HTMLElement;
    expect(host.textContent).not.toContain('El enlace ya no es válido');
    expect(host.querySelector('form')).not.toBeNull();
  });
});
