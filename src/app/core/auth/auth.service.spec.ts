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

  it('login: envía cliente WEB y dispositivoId, con credenciales (cookie del dispositivo de confianza), y guarda el paso MFA', async () => {
    const p = auth.login('a@b.co', 'secreta');
    const req = http.expectOne(`${API}/auth/login`);
    expect(req.request.body).toMatchObject({ correo: 'a@b.co', password: 'secreta', cliente: 'WEB' });
    expect(req.request.body.dispositivoId).toMatch(/^[0-9a-f-]{36}$/);
    expect(req.request.withCredentials).toBe(true);
    req.flush({ mfaToken: 'MFA', siguientePaso: 'VERIFICAR' });
    expect(await p).toBe('VERIFICAR');
    expect(auth.mfa()).toEqual({ token: 'MFA', paso: 'VERIFICAR', correo: 'a@b.co' });
    expect(auth.autenticado()).toBe(false);
  });

  it('login con dispositivo de confianza (COMPLETADO): abre la sesión sin pasar por MFA', async () => {
    const p = auth.login('a@b.co', 'secreta');
    http.expectOne(`${API}/auth/login`).flush({ siguientePaso: 'COMPLETADO', ...sesion('AT-DC') });
    expect(await p).toBe('COMPLETADO');
    expect(auth.autenticado()).toBe(true);
    expect(auth.accessToken()).toBe('AT-DC');
    expect(auth.mfa()).toBeNull();
    expect(auth.codigosPendientes()).toBeNull();
    expect(JSON.stringify({ ...localStorage })).not.toContain('AT-DC');
  });

  it('login normal: no abre sesión y no toca la cookie del dispositivo (la web nunca la lee)', async () => {
    const p = auth.login('a@b.co', 'secreta');
    http.expectOne(`${API}/auth/login`).flush({ mfaToken: 'MFA', siguientePaso: 'CONFIGURAR' });
    expect(await p).toBe('CONFIGURAR');
    expect(auth.autenticado()).toBe(false);
    expect(document.cookie).not.toContain('dentapp_dc');
  });

  it('sesionRevocadaPorServidor: con sesión abierta limpia lo local y va al login con el aviso, sin llamar a /auth/logout', async () => {
    const l = auth.login('a@b.co', 'x');
    http.expectOne(`${API}/auth/login`).flush({ siguientePaso: 'COMPLETADO', ...sesion('AT-R') });
    await l;
    expect(auth.autenticado()).toBe(true);
    auth.sesionRevocadaPorServidor('Contraseña actualizada.');
    expect(auth.autenticado()).toBe(false);
    expect(auth.accessToken()).toBeNull();
    expect(auth.aviso()).toBe('Contraseña actualizada.');
    expect(auth.salidaPendiente()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/iniciar-sesion']);
    http.expectNone(`${API}/auth/logout`); // y http.verify() en afterEach confirma que no hubo ninguna petición
  });

  it('sesionRevocadaPorServidor: sin sesión solo reinicia el login con el aviso', () => {
    auth.sesionRevocadaPorServidor('Contraseña actualizada.');
    expect(auth.aviso()).toBe('Contraseña actualizada.');
    expect(navigate).toHaveBeenCalledWith(['/iniciar-sesion']);
  });

  it('verificarMfa: manda recordarDispositivo (true y false) con credenciales', async () => {
    for (const recordar of [true, false]) {
      const l = auth.login('a@b.co', 'x');
      http.expectOne(`${API}/auth/login`).flush({ mfaToken: 'MFA', siguientePaso: 'VERIFICAR' });
      await l;
      const p = auth.verificarMfa({ codigo: '123456' }, recordar);
      const req = http.expectOne(`${API}/auth/mfa/verificacion`);
      expect(req.request.body).toEqual({ mfaToken: 'MFA', codigo: '123456', recordarDispositivo: recordar });
      expect(req.request.withCredentials).toBe(true);
      req.flush(sesion('AT-V'));
      await p;
    }
  });

  it('dispositivos de confianza: lista con GET y quita con DELETE (sin credenciales de cookie)', async () => {
    const l = auth.listarDispositivos();
    const r1 = http.expectOne(`${API}/auth/dispositivos`);
    expect(r1.request.method).toBe('GET');
    r1.flush([{ id: 'd1', cliente: 'WEB', descripcion: 'Chrome en macOS', creadoEn: '2026-12-01T10:00:00Z', ultimoUsoEn: null, expiraEn: '2027-03-01T10:00:00Z', actual: true }]);
    expect((await l)[0].id).toBe('d1');
    const q = auth.quitarDispositivo('d1');
    const r2 = http.expectOne(`${API}/auth/dispositivos/d1`);
    expect(r2.request.method).toBe('DELETE');
    r2.flush(null, { status: 204, statusText: 'No Content' });
    await q;
  });

  it('activarMfa: usa credenciales (cookie), abre sesión y retiene los códigos solo en memoria', async () => {
    const l = auth.login('a@b.co', 'x');
    http.expectOne(`${API}/auth/login`).flush({ mfaToken: 'MFA', siguientePaso: 'CONFIGURAR' });
    await l;
    const p = auth.activarMfa('123456', true);
    const req = http.expectOne(`${API}/auth/mfa/activacion`);
    expect(req.request.body).toEqual({ mfaToken: 'MFA', codigo: '123456', recordarDispositivo: true });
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

  async function conSesion(token = 'AT1') {
    const i = auth.iniciar();
    http.expectOne(`${API}/auth/refresh`).flush(sesion(token));
    await i;
  }
  const sinContenido = { status: 204, statusText: 'No Content' };

  it('REFRESH_CONCURRENTE: reintenta una vez con la cookie actual y, si funciona, abre la sesión', async () => {
    const p = auth.renovar(null);
    http.expectOne(`${API}/auth/refresh`).flush({ codigo: 'REFRESH_CONCURRENTE' }, { status: 401, statusText: 'x' });
    await flushAsync();
    http.expectOne(`${API}/auth/refresh`).flush(sesion('AT7'));
    expect(await p).toBe('ok');
    expect(auth.accessToken()).toBe('AT7');
  });

  it('REFRESH_CONCURRENTE persistente: nunca cierra sesión; devuelve ok para reintentar con el token de la otra pestaña', async () => {
    await conSesion('AT1');
    const p = auth.renovar('AT1');
    http.expectOne(`${API}/auth/refresh`).flush({ codigo: 'REFRESH_CONCURRENTE' }, { status: 401, statusText: 'x' });
    await flushAsync();
    // la otra pestaña difunde su token mientras tanto
    auth['alRecibir']({ tipo: 'sesion', accessToken: 'AT-OTRA', usuario: { ...usuario } });
    http.expectOne(`${API}/auth/refresh`).flush({ codigo: 'REFRESH_CONCURRENTE' }, { status: 401, statusText: 'x' });
    expect(await p).toBe('ok');
    expect(auth.accessToken()).toBe('AT-OTRA');
    expect(auth.autenticado()).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('cerrarSesion: limpia lo local primero, luego revoca (con credenciales) y confirma', async () => {
    await conSesion();
    auth.correoRecordado = 'a@b.co';
    const p = auth.cerrarSesion();
    // antes de que responda el servidor ya no hay datos ni token en pantalla
    expect(auth.autenticado()).toBe(false);
    expect(auth.usuario()).toBeNull();
    expect(auth.accessToken()).toBe('AT1'); // solo disponible para el POST de logout
    expect(navigate).toHaveBeenCalledWith(['/iniciar-sesion']);
    expect(auth.correoRecordado).toBe('');
    expect(auth.aviso()).toBeNull();
    const req = http.expectOne(`${API}/auth/logout`);
    expect(req.request.withCredentials).toBe(true);
    req.flush(null, sinContenido);
    await p;
    expect(auth.accessToken()).toBeNull();
    expect(auth.aviso()).toBe('Cerraste sesión.');
    expect(auth.salidaPendiente()).toBe(false);
  });

  it('cerrarSesion con fallo de red o 5xx: no dice "Cerraste sesión" y ofrece reintentar', async () => {
    await conSesion();
    const p = auth.cerrarSesion();
    http.expectOne(`${API}/auth/logout`).error(new ProgressEvent('error'));
    await p;
    expect(auth.aviso()).toBe('No se pudo cerrar la sesión en el servidor; vuelve a intentarlo o cierra el navegador.');
    expect(auth.salidaPendiente()).toBe(true);

    // reintento: obtiene un token solo para revocar, sin reabrir la sesión en pantalla
    const r = auth.reintentarCierre();
    http.expectOne(`${API}/auth/refresh`).flush(sesion('AT2'));
    await flushAsync();
    expect(auth.autenticado()).toBe(false);
    http.expectOne(`${API}/auth/logout`).flush(null, sinContenido);
    await r;
    expect(auth.aviso()).toBe('Cerraste sesión.');
    expect(auth.salidaPendiente()).toBe(false);
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it('cerrarSesion: un 401 del logout se da por cerrado; 5xx no', async () => {
    await conSesion();
    const p = auth.cerrarSesion();
    http.expectOne(`${API}/auth/logout`).flush({}, { status: 401, statusText: 'x' });
    await p;
    expect(auth.salidaPendiente()).toBe(false);
    auth['aplicarSesion'](sesion());
    const q = auth.cerrarSesion();
    http.expectOne(`${API}/auth/logout`).flush({}, { status: 503, statusText: 'x' });
    await q;
    expect(auth.salidaPendiente()).toBe(true);
  });

  it.each([403, 400, 404, 429])('N1: un %i en el logout NO cuenta como cerrado: avisa y ofrece reintentar', async (status) => {
    await conSesion();
    const p = auth.cerrarSesion();
    http.expectOne(`${API}/auth/logout`).flush({ codigo: 'ORIGEN_NO_PERMITIDO' }, { status, statusText: 'x' });
    await p;
    expect(auth.salidaPendiente()).toBe(true);
    expect(auth.aviso()).toContain('No se pudo cerrar la sesión en el servidor');
  });

  it('M7: REFRESH_CONCURRENTE sin token nuevo de otra pestaña devuelve error (no ok sin sesión)', async () => {
    const p = auth.renovar(null);
    http.expectOne(`${API}/auth/refresh`).flush({ codigo: 'REFRESH_CONCURRENTE' }, { status: 401, statusText: 'x' });
    await flushAsync();
    http.expectOne(`${API}/auth/refresh`).flush({ codigo: 'REFRESH_CONCURRENTE' }, { status: 401, statusText: 'x' });
    expect(await p).toBe('error');
    expect(auth.autenticado()).toBe(false);
  });

  it('M5: si al terminar la revocación ya hay otra sesión, no se pisa con "Cerraste sesión."', async () => {
    await conSesion();
    const p = auth.cerrarSesion();
    auth['aplicarSesion'](sesion('AT-NUEVA')); // otro login ocurrió mientras tanto
    http.expectOne(`${API}/auth/logout`).flush(null, sinContenido);
    await p;
    expect(auth.aviso()).toBeNull();
  });

  it('M1: un cierre nuevo con sesión no queda bloqueado por un `cerrando` anterior', async () => {
    await conSesion();
    auth['cerrando'] = true; // estado atascado de un cierre previo
    const p = auth.cerrarSesion();
    http.expectOne(`${API}/auth/logout`).flush(null, sinContenido);
    await p;
    expect(auth.aviso()).toBe('Cerraste sesión.');
  });

  it('M2: la actividad se difunde como máximo una vez cada 5 s', () => {
    vi.useFakeTimers();
    try {
      const post = vi.fn();
      Object.defineProperty(auth, 'canal', { value: { postMessage: post } });
      auth.difundirActividad();
      auth.difundirActividad();
      expect(post).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(5000);
      auth.difundirActividad();
      expect(post).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('cerrarSesion(todas) envía { todas: true }; por inactividad no anuncia "Cerraste sesión"', async () => {
    await conSesion();
    const p = auth.cerrarSesion(true, true);
    const req = http.expectOne(`${API}/auth/logout`);
    expect(req.request.body).toEqual({ todas: true });
    req.flush(null, sinContenido);
    await p;
    expect(auth.aviso()).toBe('Tu sesión terminó por inactividad o por tiempo. Inicia sesión de nuevo.');
  });

  it('cerrarSesion sin sesión no hace nada (evita doble aviso/navegación si ya expiró)', async () => {
    await auth.cerrarSesion();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('si el refresh devuelve a otra persona, se trata como sesión inválida', async () => {
    await conSesion('AT1');
    const p = auth.renovar('AT1');
    http.expectOne(`${API}/auth/refresh`).flush({ ...sesion('AT9'), usuario: { ...usuario, id: 'otro' } });
    expect(await p).toBe('invalida');
    expect(auth.accessToken()).toBe('AT1');
  });

  it('429 al arrancar es "error" con el tiempo real de Retry-After, no "sin conexión"', async () => {
    const p = auth.iniciar();
    http.expectOne(`${API}/auth/refresh`).flush({}, { status: 429, statusText: 'x', headers: { 'Retry-After': '30' } });
    expect(await p).toBe('error');
    expect(auth.errorInicio()).toBe('Demasiados intentos. Espera 30 segundos e inténtalo de nuevo.');
    const q = auth.iniciar();
    http.expectOne(`${API}/auth/refresh`).flush({}, { status: 503, statusText: 'x' });
    await q;
    expect(auth.errorInicio()).toContain('de nuestro lado');
  });

  it('actividad en otra pestaña sube el contador compartido (solo con sesión)', async () => {
    auth['alRecibir']({ tipo: 'actividad' });
    expect(auth.actividadRemota()).toBe(0);
    await conSesion();
    auth['alRecibir']({ tipo: 'actividad' });
    expect(auth.actividadRemota()).toBe(1);
    expect(() => auth.difundirActividad()).not.toThrow();
  });

  it('marcarPasswordCambiada quita el cambio obligatorio localmente', async () => {
    const i = auth.iniciar();
    http.expectOne(`${API}/auth/refresh`).flush(sesion('AT1', { usuario: { ...usuario, debeCambiarPassword: true } }));
    await i;
    auth.marcarPasswordCambiada();
    expect(auth.usuario()?.debeCambiarPassword).toBe(false);
  });

  it('logout en otra pestaña también vacía el correo recordado', async () => {
    await conSesion();
    auth.correoRecordado = 'a@b.co';
    auth['alRecibir']({ tipo: 'salida', motivo: 'logout' });
    expect(auth.correoRecordado).toBe('');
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
