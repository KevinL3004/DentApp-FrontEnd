import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppConfigService } from '../config/app-config.service';
import { RecuperacionService } from './recuperacion.service';

const API = 'http://localhost:3001/api/v1';

describe('RecuperacionService', () => {
  let servicio: RecuperacionService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), { provide: AppConfigService, useValue: { apiUrl: () => API } }] });
    servicio = TestBed.inject(RecuperacionService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('solicitar: POST /auth/password/olvido solo con el correo, sin cookies', async () => {
    const p = servicio.solicitar('ana@clinica.com');
    const req = http.expectOne(`${API}/auth/password/olvido`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ correo: 'ana@clinica.com' });
    expect(req.request.withCredentials).toBe(false);
    req.flush({}, { status: 202, statusText: 'Accepted' });
    await expect(p).resolves.toBeUndefined();
  });

  it('restablecer: POST /auth/password/restablecer con token y contraseña nueva (204)', async () => {
    const p = servicio.restablecer('T'.repeat(43), 'una frase larga y segura');
    const req = http.expectOne(`${API}/auth/password/restablecer`);
    expect(req.request.body).toEqual({ token: 'T'.repeat(43), nuevaPassword: 'una frase larga y segura' });
    expect(req.request.withCredentials).toBe(false);
    req.flush(null, { status: 204, statusText: 'No Content' });
    await p;
  });
});
