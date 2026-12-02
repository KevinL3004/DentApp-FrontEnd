import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AppConfigService } from '../config/app-config.service';
import { RespuestaSesion } from './auth.models';
import { AuthService } from './auth.service';

const API = 'http://localhost:3001/api/v1';
const usuario = { id: 'u1', nombre: 'Dra. Prueba', correo: 'a@b.co', rol: 'DOCTOR', clinicaId: 'c1', debeCambiarPassword: false } as const;
const sesion = (token = 'AT1', extra: Partial<RespuestaSesion> = {}): RespuestaSesion => ({
  accessToken: token,
  accessExpiraEn: new Date(Date.now() + 900_000).toISOString(),
  usuario: { ...usuario },
  ...extra,
});

describe('AuthService', () => {
  let http: HttpTestingController;
  let auth: AuthService;
  let navigate: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AppConfigService, useValue: { apiUrl: () => API } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    localStorage.clear();
  });
  afterEach(() => http.verify());

  const flushAsync = () => new Promise((r) => setTimeout(r));

  it('login: envía cliente WEB y dispositivoId, sin credenciales de cookie, y guarda el paso MFA', async () => {
    const p = auth.login('a@b.co', 'secreta');
    const req = http.expectOne(`${API}/auth/login`);
    expect(req.request.body).toMatchObject({ correo: 'a@b.co', password: 'secreta', cliente: 'WEB' });
    expect(req.request.body.dispositivoId).toMatch(/^[0-9a-f-]{36}$/);
    expect(req.request.withCredentials).toBe(false);
    req.flush({ mfaToken: 'MFA', siguientePaso: 'VERIFICAR' });
    expect(await p).toBe('VERIFICAR');
    expect(auth.mfa()).toEqual({ token: 'MFA', paso: 'VERIFICAR', correo: 'a@b.co' });
    expect(auth.autenticado()).toBe(false);
  });

  it('activarMfa: usa credenciales (cookie), abre sesión y retiene los códigos solo en memoria', async () => {
    const l = auth.login('a@b.co', 'x');
    http.expectOne(`${API}/auth/login`).flush({ mfaToken: 'MFA', siguientePaso: 'CONFIGURAR' });
    await l;
    const p = auth.activarMfa('123456');
    const req = http.expectOne(`${API}/auth/mfa/activacion`);
    expect(req.request.body).toEqual({ mfaToken: 'MFA', codigo: '123456' });
    expect(req.request.withCredentials).toBe(true);
    req.flush(sesion('AT1', { codigosRecuperacion: ['AAAA-BBBB-CCCC-DDDD'] }));
    await p;
    expect(auth.autenticado()).toBe(true);
    expect(auth.accessToken()).toBe('AT1');
    expect(auth.mfa()).toBeNull();
    expect(auth.codigosPendientes()?.codigos).toEqual(['AAAA-BBBB-CCCC-DDDD']);
    auth.descartarCodigos();
    expect(auth.codigosPendientes()).toBeNull();
    // Nada sensible en almacenamiento.
    expect(JSON.stringify({ ...localStorage })).not.toContain('AT1');
    expect(JSON.stringify({ ...sessionStorage })).not.toContain('AT1');
  });

  describe('iniciar (restaurar sesión por cookie)', () => {
    it('refresh válido: queda autenticado, con credenciales', async () => {
      const p = auth.iniciar();
      const req = http.expectOne(`${API}/auth/refresh`);
      expect(req.request.withCredentials).toBe(true);
      req.flush(sesion());
      expect(await p).toBe('ok');
      expect(auth.autenticado()).toBe(true);
      expect(auth.cargando()).toBe(false);
    });

    it('401: sin sesión (y no vuelve a llamar)', async () => {
      const p = auth.iniciar();
      http.expectOne(`${API}/auth/refresh`).flush({ codigo: 'SESION_INVALIDA' }, { status: 401, statusText: 'x' });
      expect(await p).toBe('sin-sesion');
      expect(await auth.iniciar()).toBe('sin-sesion');
    });

    it('red caída o 5xx: es "error", no "sin sesión", y se puede reintentar', async () => {
      const p = auth.iniciar();
      http.expectOne(`${API}/auth/refresh`).error(new ProgressEvent('error'));
      expect(await p).toBe('error');
      const q = auth.iniciar();
      http.expectOne(`${API}/auth/refresh`).flush({}, { status: 503, statusText: 'x' });
      expect(await q).toBe('error');
      const r = auth.iniciar();
      http.expectOne(`${API}/auth/refresh`).flush(sesion());
      expect(await r).toBe('ok');
    });
  });

  it('renovar: dos llamadas simultáneas comparten un solo refresh', async () => {
    const a = auth.renovar('viejo');
    const b = auth.renovar('viejo');
    http.expectOne(`${API}/auth/refresh`).flush(sesion('AT2'));
    expect(await a).toBe('ok');
    expect(await b).toBe('ok');
    expect(auth.accessToken()).toBe('AT2');
  });

  it('renovar: si otra pestaña ya renovó (token distinto al que falló) no llama al servidor', async () => {
    const i = auth.iniciar();
    http.expectOne(`${API}/auth/refresh`).flush(sesion('AT1'));
    await i;
    expect(await auth.renovar('AT-anterior')).toBe('ok');
  });

  it('renovar usa navigator.locks cuando existe', async () => {
    const request = vi.fn((_n: string, fn: () => Promise<unknown>) => fn());
    Object.defineProperty(navigator, 'locks', { value: { request }, configurable: true });
    try {
      const p = auth.renovar(null);
      http.expectOne(`${API}/auth/refresh`).flush(sesion());
      await p;
      expect(request).toHaveBeenCalledWith('dentapp-refresh', expect.any(Function));
    } finally {
      Reflect.deleteProperty(navigator, 'locks');
    }
  });

  it('renovar: 401 es "invalida"; 5xx es "error"', async () => {
    const a = auth.renovar(null);
    http.expectOne(`${API}/auth/refresh`).flush({}, { status: 401, statusText: 'x' });
    expect(await a).toBe('invalida');
    const b = auth.renovar(null);
    http.expectOne(`${API}/auth/refresh`).flush({}, { status: 500, statusText: 'x' });
    expect(await b).toBe('error');
  });

  it('cerrarSesion: llama logout con credenciales, limpia lo local y deja el aviso; aunque falle la red', async () => {
    const i = auth.iniciar();
    http.expectOne(`${API}/auth/refresh`).flush(sesion());
    await i;
    const p = auth.cerrarSesion();
    const req = http.expectOne(`${API}/auth/logout`);
    expect(req.request.withCredentials).toBe(true);
    req.error(new ProgressEvent('error'));
    await p;
    expect(auth.autenticado()).toBe(false);
    expect(auth.accessToken()).toBeNull();
    expect(auth.consumirAviso()).toBe('Cerraste sesión.');
    expect(navigate).toHaveBeenCalledWith(['/iniciar-sesion']);
  });

  it('cerrarSesion(todas) envía { todas: true }', async () => {
    const p = auth.cerrarSesion(true);
    const req = http.expectOne(`${API}/auth/logout`);
    expect(req.request.body).toEqual({ todas: true });
    req.flush(null, { status: 204, statusText: 'No Content' });
    await p;
  });

  it('otra pestaña cierra sesión: esta limpia y muestra el aviso', async () => {
    const i = auth.iniciar();
    http.expectOne(`${API}/auth/refresh`).flush(sesion());
    await i;
    auth['alRecibir']({ tipo: 'salida', motivo: 'logout' });
    expect(auth.autenticado()).toBe(false);
    expect(auth.consumirAviso()).toBe('Cerraste sesión en otra pestaña.');
    expect(navigate).toHaveBeenCalledWith(['/iniciar-sesion']);
  });

  it('otra pestaña renovó el token: esta lo adopta solo si es el mismo usuario', async () => {
    const i = auth.iniciar();
    http.expectOne(`${API}/auth/refresh`).flush(sesion('AT1'));
    await i;
    auth['alRecibir']({ tipo: 'sesion', accessToken: 'AT9', usuario: { ...usuario, id: 'otro' } });
    expect(auth.accessToken()).toBe('AT1');
    auth['alRecibir']({ tipo: 'sesion', accessToken: 'AT9', usuario: { ...usuario } });
    expect(auth.accessToken()).toBe('AT9');
  });

  it('ignora mensajes de otras pestañas si no hay sesión ni flujo en curso', () => {
    auth['alRecibir']({ tipo: 'salida', motivo: 'logout' });
    auth['alRecibir'](null);
    auth['alRecibir']('basura');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('exigirCambioPassword marca el usuario y navega al cambio obligatorio', async () => {
    const i = auth.iniciar();
    http.expectOne(`${API}/auth/refresh`).flush(sesion());
    await i;
    auth.exigirCambioPassword();
    expect(auth.usuario()?.debeCambiarPassword).toBe(true);
    expect(navigate).toHaveBeenCalledWith(['/cambiar-password-temporal']);
    await flushAsync();
  });

  it('destinoPostLogin: cambio obligatorio manda sobre ?volver; luego usa volver una sola vez', async () => {
    auth.fijarVolver('/cuenta/sesiones');
    const i = auth.iniciar();
    http.expectOne(`${API}/auth/refresh`).flush(sesion());
    await i;
    expect(auth.destinoPostLogin()).toBe('/cuenta/sesiones');
    expect(auth.destinoPostLogin()).toBe('/');
    auth.fijarVolver('//evil.com');
    expect(auth.destinoPostLogin()).toBe('/');
  });
});
