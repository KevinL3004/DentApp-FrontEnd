import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { authInterceptor } from '../auth/auth.interceptor';
import { AuthService } from '../auth/auth.service';
import { AppConfigService } from '../config/app-config.service';
import { portalInterceptor } from './portal.interceptor';
import { PortalSesionService } from './portal-sesion.service';

const API = 'http://localhost:3001/api/v1';
const e401 = (codigo: string) => [{ codigo }, { status: 401, statusText: 'x' }] as const;

describe('portalInterceptor', () => {
  let http: HttpTestingController;
  let client: HttpClient;
  let token: string | null;
  const sesion = {
    accessToken: vi.fn(() => token),
    renovar: vi.fn(),
    expirar: vi.fn(),
    registrarLlamada: vi.fn(),
    exigirCambioPassword: vi.fn(),
  };
  // El interceptor del personal también está registrado: el portal no debe tocar su sesión.
  const personal = { accessToken: vi.fn(() => 'TOKEN-PERSONAL'), renovar: vi.fn(), expirar: vi.fn(), registrarLlamada: vi.fn(), exigirCambioPassword: vi.fn() };

  beforeEach(() => {
    token = 'PT1';
    for (const f of [...Object.values(sesion), ...Object.values(personal)]) f.mockClear();
    sesion.renovar.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor, portalInterceptor])),
        provideHttpClientTesting(),
        { provide: PortalSesionService, useValue: sesion },
        { provide: AuthService, useValue: personal },
        { provide: AppConfigService, useValue: { apiUrl: () => API } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
  });
  afterEach(() => http.verify());
  const flushAsync = () => new Promise((r) => setTimeout(r));

  it('añade el Bearer del paciente (nunca el del personal) a /portal/*', () => {
    client.get(`${API}/portal/cuenta`).subscribe();
    expect(http.expectOne(`${API}/portal/cuenta`).request.headers.get('Authorization')).toBe('Bearer PT1');
    expect(personal.accessToken).not.toHaveBeenCalled();
  });

  it('el interceptor del personal no actúa sobre /portal/ (ni renueva ni expulsa)', async () => {
    client.get(`${API}/portal/cuenta`, { headers: {} }).subscribe({ error: () => undefined });
    http.expectOne(`${API}/portal/cuenta`).flush(...e401('PASSWORD_ACTUAL_INCORRECTA'));
    await flushAsync();
    expect(personal.renovar).not.toHaveBeenCalled();
    expect(personal.expirar).not.toHaveBeenCalled();
  });

  it('no toca rutas del personal', () => {
    client.get(`${API}/usuarios`).subscribe();
    const r = http.expectOne(`${API}/usuarios`).request;
    expect(r.headers.get('Authorization')).toBe('Bearer TOKEN-PERSONAL');
  });

  it.each(['/portal/auth/login', '/portal/auth/refresh', '/portal/registro', '/portal/solicitar-borrado', '/portal/clinicas/mi-clinica'])('%s no lleva Bearer', (ruta) => {
    client.post(`${API}${ruta}`, {}).subscribe();
    expect(http.expectOne(`${API}${ruta}`).request.headers.has('Authorization')).toBe(false);
  });

  it('SESION_INVALIDA: renueva una vez y reintenta con el token nuevo', async () => {
    sesion.renovar.mockImplementation(async () => {
      token = 'PT2';
      return 'ok';
    });
    let resultado: unknown;
    client.get(`${API}/portal/cuenta`).subscribe((r) => (resultado = r));
    http.expectOne(`${API}/portal/cuenta`).flush(...e401('SESION_INVALIDA'));
    await flushAsync();
    const reintento = http.expectOne(`${API}/portal/cuenta`);
    expect(reintento.request.headers.get('Authorization')).toBe('Bearer PT2');
    reintento.flush({ ok: 1 });
    expect(resultado).toEqual({ ok: 1 });
    expect(sesion.renovar).toHaveBeenCalledTimes(1);
    expect(sesion.renovar).toHaveBeenCalledWith('PT1');
  });

  it('el reintento ocurre una sola vez', async () => {
    sesion.renovar.mockImplementation(async () => {
      token = 'PT2';
      return 'ok';
    });
    let error: unknown;
    client.get(`${API}/portal/cuenta`).subscribe({ error: (e) => (error = e) });
    http.expectOne(`${API}/portal/cuenta`).flush(...e401('SESION_INVALIDA'));
    await flushAsync();
    http.expectOne(`${API}/portal/cuenta`).flush(...e401('SESION_INVALIDA'));
    expect(error).toBeTruthy();
    expect(sesion.renovar).toHaveBeenCalledTimes(1);
  });

  it('refresh inválido: expira la sesión local; error de red: no expulsa', async () => {
    sesion.renovar.mockResolvedValueOnce('invalida');
    client.get(`${API}/portal/cuenta`).subscribe({ error: () => undefined });
    http.expectOne(`${API}/portal/cuenta`).flush(...e401('SESION_INVALIDA'));
    await flushAsync();
    expect(sesion.expirar).toHaveBeenCalledTimes(1);

    sesion.expirar.mockClear();
    sesion.renovar.mockResolvedValueOnce('error');
    client.get(`${API}/portal/cuenta`).subscribe({ error: () => undefined });
    http.expectOne(`${API}/portal/cuenta`).flush(...e401('SESION_INVALIDA'));
    await flushAsync();
    expect(sesion.expirar).not.toHaveBeenCalled();
  });

  it.each(['PASSWORD_ACTUAL_INCORRECTA', 'CREDENCIALES_INVALIDAS', 'CODIGO_INVALIDO'])('un 401 %s no renueva ni cierra la sesión', async (codigo) => {
    let error: unknown;
    client.post(`${API}/portal/auth/password`, {}).subscribe({ error: (e) => (error = e) });
    http.expectOne(`${API}/portal/auth/password`).flush(...e401(codigo));
    await flushAsync();
    expect(sesion.renovar).not.toHaveBeenCalled();
    expect(sesion.expirar).not.toHaveBeenCalled();
    expect(error).toBeTruthy();
  });

  it('SESION_INVALIDA en login o refresh nunca dispara refresh', async () => {
    for (const ruta of ['/portal/auth/login', '/portal/auth/refresh']) {
      client.post(`${API}${ruta}`, {}).subscribe({ error: () => undefined });
      http.expectOne(`${API}${ruta}`).flush(...e401('SESION_INVALIDA'));
    }
    await flushAsync();
    expect(sesion.renovar).not.toHaveBeenCalled();
  });

  it('403 CAMBIO_PASSWORD_REQUERIDO exige el cambio de contraseña y propaga el error', async () => {
    let error: unknown;
    client.get(`${API}/portal/cuenta`).subscribe({ error: (e) => (error = e) });
    http.expectOne(`${API}/portal/cuenta`).flush({ codigo: 'CAMBIO_PASSWORD_REQUERIDO' }, { status: 403, statusText: 'x' });
    await flushAsync();
    expect(sesion.exigirCambioPassword).toHaveBeenCalledTimes(1);
    expect(error).toBeTruthy();
  });

  it('no añade nada a URLs ajenas', () => {
    client.get('https://otro.example/portal/x').subscribe();
    expect(http.expectOne('https://otro.example/portal/x').request.headers.has('Authorization')).toBe(false);
  });
});
