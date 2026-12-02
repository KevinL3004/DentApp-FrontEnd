import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppConfigService } from './app-config.service';

describe('AppConfigService', () => {
  let http: HttpTestingController;
  let service: AppConfigService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(AppConfigService);
  });

  afterEach(() => http.verify());

  it('carga config.json y expone apiUrl válida (host de pruebas: localhost)', async () => {
    const done = service.load();
    http.expectOne('config.json').flush({ apiUrl: 'http://localhost:3001/api/v1' });
    await done;
    expect(service.apiUrl()).toBe('http://localhost:3001/api/v1');
    expect(service.configError()).toBe(false);
  });

  it('marca error de configuración si apiUrl es inválida', async () => {
    const done = service.load();
    http.expectOne('config.json').flush({ apiUrl: 'ftp://x.example' });
    await done;
    expect(service.apiUrl()).toBeNull();
    expect(service.configError()).toBe(true);
  });

  it('marca error de configuración si config.json no se puede leer, sin lanzar', async () => {
    const done = service.load();
    http.expectOne('config.json').flush('x', { status: 404, statusText: 'Not Found' });
    await expect(done).resolves.toBeUndefined();
    expect(service.apiUrl()).toBeNull();
    expect(service.configError()).toBe(true);
  });
});
