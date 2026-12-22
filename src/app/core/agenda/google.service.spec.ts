import { HttpRequest, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppConfigService } from '../config/app-config.service';
import { GoogleService, urlDeGoogleValida } from './google.service';

const API = 'http://localhost:3001/api/v1';

describe('GoogleService', () => {
  let http: HttpTestingController;
  let google: GoogleService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: AppConfigService, useValue: { apiUrl: () => API } }],
    });
    http = TestBed.inject(HttpTestingController);
    google = TestBed.inject(GoogleService);
  });
  afterEach(() => http.verify());

  async function responder(metodo: string, ruta: string, cuerpo: object = {}): Promise<TestRequest> {
    await Promise.resolve();
    const r = http.expectOne((q: HttpRequest<unknown>) => q.method === metodo && q.url === API + ruta);
    r.flush(cuerpo);
    return r;
  }
  const dispositivo = (r: TestRequest) => expect(r.request.headers.get('X-Dispositivo-Id')).toBe(localStorage.getItem('dentapp.dispositivoId'));

  it('GET /agenda/google y /calendarios (sin credenciales de cookie)', async () => {
    const p = google.estado();
    const r = await responder('GET', '/agenda/google', { conectado: false, conexion: null, importacion: { estado: 'NUNCA', importados: 0, enConflicto: 0 } });
    expect(r.request.withCredentials).toBe(false);
    await expect(p).resolves.toMatchObject({ conectado: false });
    const c = google.calendarios();
    await responder('GET', '/agenda/google/calendarios', { calendarios: [{ id: 'a', nombre: 'Principal', principal: true }] });
    await expect(c).resolves.toEqual([{ id: 'a', nombre: 'Principal', principal: true }]);
  });

  it('POST /conexion es el ÚNICO con withCredentials (cookie del OAuth) y valida la URL de Google', async () => {
    const p = google.iniciarConexion();
    const r = await responder('POST', '/agenda/google/conexion', { url: 'https://accounts.google.com/o/oauth2/v2/auth?client_id=x&state=y' });
    expect(r.request.withCredentials).toBe(true);
    dispositivo(r);
    await expect(p).resolves.toContain('https://accounts.google.com/');
  });

  it.each(['https://evil.example/auth', 'http://accounts.google.com/o', 'javascript:alert(1)', 'https://accounts.google.com.evil.example/x', '', 'no es url'])(
    'rechaza una URL de conexión que no sea de Google: %s',
    async (url) => {
      const p = google.iniciarConexion();
      p.catch(() => undefined);
      await responder('POST', '/agenda/google/conexion', { url });
      await expect(p).rejects.toThrow();
    },
  );

  it('urlDeGoogleValida solo acepta https://accounts.google.com', () => {
    expect(urlDeGoogleValida('https://accounts.google.com/o/oauth2/v2/auth')).toBe(true);
    expect(urlDeGoogleValida('https://accounts.google.com:8443/x')).toBe(false);
    expect(urlDeGoogleValida('https://google.com/x')).toBe(false);
  });

  it('PUT /calendarios lleva versionEsperada, modo y calendarios; sin opId y con X-Dispositivo-Id', async () => {
    const cuerpo = { versionEsperada: 3, modo: 'POR_DOCTOR' as const, calendarioClinicaId: null, doctores: [{ doctorId: 'd1', calendarioId: 'cal1' }] };
    const p = google.guardarCalendarios(cuerpo);
    const r = await responder('PUT', '/agenda/google/calendarios', { conectado: true });
    expect(r.request.body).toEqual(cuerpo);
    expect(r.request.withCredentials).toBe(false);
    dispositivo(r);
    await p;
  });

  it('reintentar e importación: POST sin credenciales; desconectar: DELETE', async () => {
    let p: Promise<unknown> = google.reintentarImportacion();
    let r = await responder('POST', '/agenda/google/importacion/reintentar');
    expect(r.request.withCredentials).toBe(false);
    dispositivo(r);
    await p;
    p = google.desconectar();
    r = await responder('DELETE', '/agenda/google/conexion', { revocadoEnGoogle: false });
    dispositivo(r);
    await expect(p).resolves.toEqual({ revocadoEnGoogle: false });
  });
});
