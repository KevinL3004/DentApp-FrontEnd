import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AppConfigService } from '../config/app-config.service';
import { CuentaPortal } from './portal.models';
import { PortalNotificacionesService } from './portal-notificaciones.service';
import { PortalSesionService, cuentaDeToken } from './portal-sesion.service';

const API = 'http://localhost:3001/api/v1';
const enlace = (id: string, extra: object = {}) => ({ enlaceId: id, clinica: { nombre: 'Clínica', telefono: '+50222223333' }, relacion: 'TITULAR', paciente: { nombres: 'Ana' }, suspendido: false, ...extra });
const cuenta = (enlaces: object[]): CuentaPortal => ({ nombres: 'Ana', apellidos: 'Pérez', celular: '+50255551234', correo: null, enlaces, solicitudes: [] }) as unknown as CuentaPortal;
const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const jwt = (sub: string | null) => `${b64({ alg: 'HS256' })}.${b64(sub ? { sub, sid: 's' } : { sid: 's' })}.firma`;
const flush = () => new Promise((r) => setTimeout(r));

describe('PortalSesionService', () => {
  let sesion: PortalSesionService;
  let http: HttpTestingController;
  const navigate = vi.fn().mockResolvedValue(true);

  beforeEach(() => {
    navigate.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Router, useValue: { navigate } },
        { provide: AppConfigService, useValue: { apiUrl: () => API } },
      ],
    });
    sesion = TestBed.inject(PortalSesionService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('login: usa cliente WEB y withCredentials, guarda el token solo en memoria y carga la cuenta', async () => {
    const p = sesion.login('55551234', 'secreta-larga-123');
    const login = http.expectOne(`${API}/portal/auth/login`);
    expect(login.request.withCredentials).toBe(true);
    expect(login.request.body).toMatchObject({ identificador: '55551234', cliente: 'WEB' });
    login.flush({ accessToken: 'PT1', debeCambiarPassword: false });
    await flush();
    http.expectOne(`${API}/portal/cuenta`).flush(cuenta([enlace('e1')]));
    await p;
    expect(sesion.autenticado()).toBe(true);
    expect(sesion.accessToken()).toBe('PT1');
    expect(sesion.enlaceId()).toBe('e1');
    expect(JSON.stringify({ ...localStorage })).not.toContain('PT1');
    expect(JSON.stringify({ ...sessionStorage })).not.toContain('PT1');
  });

  it('login con contraseña temporal no carga la cuenta y marca el cambio obligatorio', async () => {
    const p = sesion.login('55551234', 'temporal');
    http.expectOne(`${API}/portal/auth/login`).flush({ accessToken: 'PT1', debeCambiarPassword: true });
    await p;
    expect(sesion.debeCambiarPassword()).toBe(true);
    http.expectNone(`${API}/portal/cuenta`);
  });

  it('enlaceActivo: con dos enlaces no se elige solo; uno suspendido no se puede elegir', async () => {
    const p = sesion.login('x', 'y');
    http.expectOne(`${API}/portal/auth/login`).flush({ accessToken: 'PT1', debeCambiarPassword: false });
    await flush();
    http.expectOne(`${API}/portal/cuenta`).flush(cuenta([enlace('e1'), enlace('e2'), enlace('e3', { suspendido: true })]));
    await p;
    expect(sesion.enlaceId()).toBeNull();
    sesion.elegirEnlace('e3');
    expect(sesion.enlaceId()).toBeNull();
    sesion.elegirEnlace('e2');
    expect(sesion.enlaceId()).toBe('e2');
  });

  it('iniciar sin cookie: sin-sesion y no repite el refresh', async () => {
    const p = sesion.iniciar();
    await flush();
    http.expectOne(`${API}/portal/auth/refresh`).flush({ codigo: 'SESION_INVALIDA' }, { status: 401, statusText: 'x' });
    expect(await p).toBe('sin-sesion');
    expect(await sesion.iniciar()).toBe('sin-sesion');
    http.expectNone(`${API}/portal/auth/refresh`);
  });

  it('iniciar con red caída o 5xx es error, no sin-sesion (y se puede reintentar)', async () => {
    const p = sesion.iniciar();
    await flush();
    http.expectOne(`${API}/portal/auth/refresh`).flush({}, { status: 503, statusText: 'x' });
    expect(await p).toBe('error');
    const p2 = sesion.iniciar();
    await flush();
    http.expectOne(`${API}/portal/auth/refresh`).flush({}, { status: 503, statusText: 'x' });
    expect(await p2).toBe('error');
  });

  it('renovar es de un solo vuelo: dos llamadas simultáneas hacen un solo refresh', async () => {
    const a = sesion.renovar(null);
    const b = sesion.renovar(null);
    await flush();
    http.expectOne(`${API}/portal/auth/refresh`).flush({ accessToken: 'PT9', debeCambiarPassword: false });
    expect(await a).toBe('ok');
    expect(await b).toBe('ok');
    expect(sesion.accessToken()).toBe('PT9');
  });

  it('REFRESH_CONCURRENTE se reintenta una vez', async () => {
    const a = sesion.renovar(null);
    await flush();
    http.expectOne(`${API}/portal/auth/refresh`).flush({ codigo: 'REFRESH_CONCURRENTE' }, { status: 401, statusText: 'x' });
    await flush();
    http.expectOne(`${API}/portal/auth/refresh`).flush({ accessToken: 'PT3', debeCambiarPassword: false });
    expect(await a).toBe('ok');
  });

  it('refresh con 401 es inválida', async () => {
    const a = sesion.renovar(null);
    await flush();
    http.expectOne(`${API}/portal/auth/refresh`).flush({ codigo: 'SESION_INVALIDA' }, { status: 401, statusText: 'x' });
    expect(await a).toBe('invalida');
  });

  it('cerrarSesion limpia lo local primero y revoca después con withCredentials', async () => {
    const p = sesion.login('x', 'y');
    http.expectOne(`${API}/portal/auth/login`).flush({ accessToken: 'PT1', debeCambiarPassword: false });
    await flush();
    http.expectOne(`${API}/portal/cuenta`).flush(cuenta([enlace('e1')]));
    await p;
    const salida = sesion.cerrarSesion(true);
    expect(sesion.autenticado()).toBe(false);
    expect(sesion.cuenta()).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/portal/entrar']);
    await flush();
    const logout = http.expectOne(`${API}/portal/auth/logout`);
    expect(logout.request.withCredentials).toBe(true);
    expect(logout.request.body).toEqual({ todas: true });
    logout.flush(null);
    await salida;
    expect(sesion.salidaPendiente()).toBe(false);
  });

  it('si el logout falla por red queda pendiente y avisa', async () => {
    const p = sesion.login('x', 'y');
    http.expectOne(`${API}/portal/auth/login`).flush({ accessToken: 'PT1', debeCambiarPassword: true });
    await p;
    const salida = sesion.cerrarSesion();
    await flush();
    http.expectOne(`${API}/portal/auth/logout`).flush({}, { status: 503, statusText: 'x' });
    await salida;
    expect(sesion.salidaPendiente()).toBe(true);
    expect(sesion.aviso()).toContain('No se pudo cerrar la sesión');
  });

  it('expirar deja un aviso y vuelve a entrar', async () => {
    const p = sesion.login('x', 'y');
    http.expectOne(`${API}/portal/auth/login`).flush({ accessToken: 'PT1', debeCambiarPassword: true });
    await p;
    sesion.expirar();
    expect(sesion.autenticado()).toBe(false);
    expect(sesion.consumirAviso()).toContain('terminó');
    expect(navigate).toHaveBeenCalledWith(['/portal/entrar']);
  });

  it('exigirCambioPassword manda al cambio obligatorio una sola vez', async () => {
    const p = sesion.login('x', 'y');
    http.expectOne(`${API}/portal/auth/login`).flush({ accessToken: 'PT1', debeCambiarPassword: false });
    await flush();
    http.expectOne(`${API}/portal/cuenta`).flush(cuenta([enlace('e1')]));
    await p;
    sesion.exigirCambioPassword();
    sesion.exigirCambioPassword();
    expect(sesion.debeCambiarPassword()).toBe(true);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith(['/portal/cambiar-password']);
  });

  describe('mensajes entre pestañas', () => {
    const recibir = (m: unknown) => (sesion as unknown as { alRecibir(d: unknown): void }).alRecibir(m);
    async function entrar(sub: string) {
      const p = sesion.login('x', 'y');
      http.expectOne(`${API}/portal/auth/login`).flush({ accessToken: jwt(sub), debeCambiarPassword: true });
      await p;
    }

    it('cuentaDeToken lee el sub y devuelve null si no es un JWT', () => {
      expect(cuentaDeToken(jwt('cuenta-1'))).toBe('cuenta-1');
      expect(cuentaDeToken(jwt(null))).toBeNull();
      expect(cuentaDeToken('PT1')).toBeNull();
      expect(cuentaDeToken(null)).toBeNull();
    });

    it('el token renovado de la misma cuenta se adopta', async () => {
      await entrar('cuenta-1');
      const nuevo = jwt('cuenta-1') + 'x';
      recibir({ tipo: 'sesion', accessToken: nuevo, sub: 'cuenta-1' });
      expect(sesion.accessToken()).toBe(nuevo);
      expect(navigate).not.toHaveBeenCalled();
    });

    it.each([["otra cuenta", "cuenta-2"], ["sin sub", undefined]])('un token de %s limpia la sesión local, los avisos y vuelve a entrar', async (_n, sub) => {
      await entrar('cuenta-1');
      const limpiarAvisos = vi.spyOn(TestBed.inject(PortalNotificacionesService), 'limpiar');
      recibir({ tipo: 'sesion', accessToken: jwt('cuenta-2'), sub });
      expect(sesion.autenticado()).toBe(false);
      expect(sesion.accessToken()).toBeNull();
      expect(sesion.cuenta()).toBeNull();
      expect(limpiarAvisos).toHaveBeenCalled();
      expect(navigate).toHaveBeenCalledWith(['/portal/entrar']);
      expect(sesion.consumirAviso()).toContain('otra cuenta');
    });

    it('sin sesión en esta pestaña el mensaje se ignora', () => {
      recibir({ tipo: 'sesion', accessToken: jwt('cuenta-2'), sub: 'cuenta-2' });
      expect(sesion.autenticado()).toBe(false);
      expect(navigate).not.toHaveBeenCalled();
    });
  });
});
