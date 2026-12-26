import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppConfigService } from '../config/app-config.service';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

const API = 'http://localhost:3001/api/v1';

describe('authInterceptor', () => {
  let http: HttpTestingController;
  let client: HttpClient;
  let token: string | null;
  const auth = {
    accessToken: vi.fn(() => token),
    renovar: vi.fn(),
    expirar: vi.fn(),
    registrarLlamada: vi.fn(),
    exigirCambioPassword: vi.fn(),
  };

  beforeEach(() => {
    token = 'AT1';
    Object.values(auth).forEach((f) => f.mockClear());
    auth.renovar.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: auth },
        { provide: AppConfigService, useValue: { apiUrl: () => API } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
  });
  afterEach(() => http.verify());

  const flushAsync = () => new Promise((r) => setTimeout(r));

  it('añade Bearer a la API pero no a otros orígenes', () => {
    client.get(`${API}/usuarios/me`).subscribe();
    expect(http.expectOne(`${API}/usuarios/me`).request.headers.get('Authorization')).toBe('Bearer AT1');
    client.get('config.json').subscribe();
    expect(http.expectOne('config.json').request.headers.has('Authorization')).toBe(false);
    client.get(`${API}-falso/x`).subscribe();
    expect(http.expectOne(`${API}-falso/x`).request.headers.has('Authorization')).toBe(false);
    client.get('https://otro.example/x').subscribe();
    expect(http.expectOne('https://otro.example/x').request.headers.has('Authorization')).toBe(false);
  });

  it('no toca /portal/*: el portal del paciente tiene su propia sesión (sin Bearer del personal, sin refresh)', async () => {
    client.get(`${API}/portal/cuenta`).subscribe({ error: () => undefined });
    const r = http.expectOne(`${API}/portal/cuenta`);
    expect(r.request.headers.has('Authorization')).toBe(false);
    r.flush({ codigo: 'SESION_INVALIDA' }, { status: 401, statusText: 'x' });
    await flushAsync();
    expect(auth.renovar).not.toHaveBeenCalled();
    expect(auth.expirar).not.toHaveBeenCalled();
    expect(auth.accessToken).not.toHaveBeenCalled();
  });

  it('no añade Bearer en login, MFA ni refresh', () => {
    for (const ruta of ['/auth/login', '/auth/mfa/verificacion', '/auth/refresh']) {
      client.post(`${API}${ruta}`, {}).subscribe();
      expect(http.expectOne(`${API}${ruta}`).request.headers.has('Authorization')).toBe(false);
    }
  });

  it('SESION_INVALIDA: renueva una vez y reintenta con el token nuevo', async () => {
    auth.renovar.mockImplementation(async () => {
      token = 'AT2';
      return 'ok';
    });
    let resultado: unknown;
    client.get(`${API}/usuarios`).subscribe((r) => (resultado = r));
    http.expectOne(`${API}/usuarios`).flush({ codigo: 'SESION_INVALIDA' }, { status: 401, statusText: 'x' });
    await flushAsync();
    const reintento = http.expectOne(`${API}/usuarios`);
    expect(reintento.request.headers.get('Authorization')).toBe('Bearer AT2');
    reintento.flush({ ok: 1 });
    expect(resultado).toEqual({ ok: 1 });
    expect(auth.renovar).toHaveBeenCalledTimes(1);
    expect(auth.renovar).toHaveBeenCalledWith('AT1');
  });

  it('el reintento solo ocurre una vez: un segundo 401 se propaga', async () => {
    auth.renovar.mockImplementation(async () => {
      token = 'AT2';
      return 'ok';
    });
    let error: unknown;
    client.get(`${API}/usuarios`).subscribe({ error: (e) => (error = e) });
    http.expectOne(`${API}/usuarios`).flush({ codigo: 'SESION_INVALIDA' }, { status: 401, statusText: 'x' });
    await flushAsync();
    http.expectOne(`${API}/usuarios`).flush({ codigo: 'SESION_INVALIDA' }, { status: 401, statusText: 'x' });
    expect(error).toBeTruthy();
    expect(auth.renovar).toHaveBeenCalledTimes(1);
  });

  it('si la renovación perdió la carrera (ok con el token de otra pestaña), reintenta con ese token sin cerrar sesión', async () => {
    auth.renovar.mockImplementation(async () => {
      token = 'AT-OTRA';
      return 'ok';
    });
    client.get(`${API}/usuarios`).subscribe();
    http.expectOne(`${API}/usuarios`).flush({ codigo: 'SESION_INVALIDA' }, { status: 401, statusText: 'x' });
    await flushAsync();
    expect(http.expectOne(`${API}/usuarios`).request.headers.get('Authorization')).toBe('Bearer AT-OTRA');
    expect(auth.expirar).not.toHaveBeenCalled();
  });

  it('refresh inválido: cierra la sesión local y propaga el error', async () => {
    auth.renovar.mockResolvedValue('invalida');
    let error: unknown;
    client.get(`${API}/usuarios`).subscribe({ error: (e) => (error = e) });
    http.expectOne(`${API}/usuarios`).flush({ codigo: 'SESION_INVALIDA' }, { status: 401, statusText: 'x' });
    await flushAsync();
    expect(auth.expirar).toHaveBeenCalled();
    expect(error).toBeTruthy();
  });

  it('refresh con error de red: no expulsa al usuario', async () => {
    auth.renovar.mockResolvedValue('error');
    let error: unknown;
    client.get(`${API}/usuarios`).subscribe({ error: (e) => (error = e) });
    http.expectOne(`${API}/usuarios`).flush({ codigo: 'SESION_INVALIDA' }, { status: 401, statusText: 'x' });
    await flushAsync();
    expect(auth.expirar).not.toHaveBeenCalled();
    expect(error).toBeTruthy();
  });

  it.each(['PASSWORD_ACTUAL_INCORRECTA', 'CODIGO_INVALIDO', 'CREDENCIALES_INVALIDAS'])(
    'un 401 con código %s no dispara refresh ni cierra sesión',
    async (codigo) => {
      let error: unknown;
      client.post(`${API}/auth/password`, {}).subscribe({ error: (e) => (error = e) });
      http.expectOne(`${API}/auth/password`).flush({ codigo }, { status: 401, statusText: 'x' });
      await flushAsync();
      expect(auth.renovar).not.toHaveBeenCalled();
      expect(auth.expirar).not.toHaveBeenCalled();
      expect(error).toBeTruthy();
    },
  );

  it('SESION_INVALIDA en login/MFA/refresh nunca dispara refresh', async () => {
    for (const ruta of ['/auth/login', '/auth/mfa/activacion', '/auth/refresh']) {
      client.post(`${API}${ruta}`, {}).subscribe({ error: () => undefined });
      http.expectOne(`${API}${ruta}`).flush({ codigo: 'SESION_INVALIDA' }, { status: 401, statusText: 'x' });
    }
    await flushAsync();
    expect(auth.renovar).not.toHaveBeenCalled();
  });

  it('403 CAMBIO_PASSWORD_REQUERIDO lleva al cambio obligatorio', () => {
    client.get(`${API}/usuarios`).subscribe({ error: () => undefined });
    http.expectOne(`${API}/usuarios`).flush({ codigo: 'CAMBIO_PASSWORD_REQUERIDO' }, { status: 403, statusText: 'x' });
    expect(auth.exigirCambioPassword).toHaveBeenCalled();
  });

  it('registra la llamada exitosa (latido de inactividad)', () => {
    client.get(`${API}/usuarios/me`).subscribe();
    http.expectOne(`${API}/usuarios/me`).flush({});
    expect(auth.registrarLlamada).toHaveBeenCalled();
  });
});
