import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { resumenBase } from '../../../testing/inicio';
import { AppConfigService } from '../config/app-config.service';
import { leerError } from '../http/api-error';
import { ResumenInicio } from './inicio.models';
import { InicioService } from './inicio.service';

describe('InicioService', () => {
  let http: HttpTestingController;
  let service: InicioService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: AppConfigService, useValue: { apiUrl: () => 'http://localhost:3001/api/v1' } }],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(InicioService);
  });
  afterEach(() => http.verify());

  it('pide GET /inicio/resumen sin parámetros ni credenciales y devuelve el resumen', async () => {
    const p = service.resumen();
    const req = http.expectOne('http://localhost:3001/api/v1/inicio/resumen');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.keys()).toEqual([]);
    expect(req.request.withCredentials).toBe(false);
    req.flush(resumenBase());
    const r = await p;
    expect(r.hoy.citasTotal).toBe(13);
    expect(r.finanzas?.moneda).toBe('GTQ');
  });

  it('conserva la ausencia de finanzas (ASISTENTE)', async () => {
    const p = service.resumen();
    const sin: Partial<ResumenInicio> = resumenBase();
    delete sin.finanzas;
    http.expectOne('http://localhost:3001/api/v1/inicio/resumen').flush(sin);
    expect((await p).finanzas).toBeUndefined();
  });

  it.each([401, 403, 429, 500])('rechaza con el error HTTP %i (la pantalla decide el texto)', async (status) => {
    const p = service.resumen();
    http.expectOne('http://localhost:3001/api/v1/inicio/resumen').flush({ codigo: 'X' }, { status, statusText: 'x' });
    await expect(p).rejects.toMatchObject({ status });
    await p.catch((e) => expect(leerError(e).status).toBe(status));
  });
});
