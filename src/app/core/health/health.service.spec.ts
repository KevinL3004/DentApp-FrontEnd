import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppConfigService } from '../config/app-config.service';
import { HEALTH_TIMEOUT_MS, HealthService } from './health.service';

describe('HealthService', () => {
  let http: HttpTestingController;
  let service: HealthService;

  function setup(apiUrl: string | null) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { apiUrl: () => apiUrl } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(HealthService);
  }

  afterEach(() => {
    vi.useRealTimers();
    http.verify();
  });

  it('llama GET {apiUrl}/health y completa en caso de éxito', () => {
    setup('http://localhost:3001/api/v1');
    let done = false;
    service.check().subscribe({ complete: () => (done = true) });
    const req = http.expectOne('http://localhost:3001/api/v1/health');
    expect(req.request.method).toBe('GET');
    req.flush({ status: 'ok' });
    expect(done).toBe(true);
  });

  it('falla si el servidor responde con error HTTP', () => {
    setup('http://localhost:3001/api/v1');
    let failed = false;
    service.check().subscribe({ error: () => (failed = true) });
    http.expectOne('http://localhost:3001/api/v1/health').flush('x', { status: 503, statusText: 'Unavailable' });
    expect(failed).toBe(true);
  });

  it('falla por tiempo de espera a los 8 s', () => {
    vi.useFakeTimers();
    setup('http://localhost:3001/api/v1');
    let error: unknown;
    service.check().subscribe({ error: (e) => (error = e) });
    http.expectOne('http://localhost:3001/api/v1/health');
    vi.advanceTimersByTime(HEALTH_TIMEOUT_MS - 1);
    expect(error).toBeUndefined();
    vi.advanceTimersByTime(1);
    expect(error).toBeDefined();
    expect(HEALTH_TIMEOUT_MS).toBe(8000);
  });

  it('falla sin hacer peticiones si no hay apiUrl válida', () => {
    setup(null);
    let failed = false;
    service.check().subscribe({ error: () => (failed = true) });
    http.expectNone(() => true);
    expect(failed).toBe(true);
  });
});
