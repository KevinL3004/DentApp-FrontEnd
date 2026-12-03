import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { timeoutInterceptor } from './timeout.interceptor';

describe('timeoutInterceptor', () => {
  let http: HttpTestingController;
  let client: HttpClient;
  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([timeoutInterceptor])), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
  });
  afterEach(() => vi.useRealTimers());

  it('peticiones normales: sin respuesta a los 15 s es un error de estado 0', () => {
    let error: unknown;
    client.get('http://x/api/usuarios').subscribe({ error: (e) => (error = e) });
    http.expectOne('http://x/api/usuarios');
    vi.advanceTimersByTime(15_000);
    expect(error).toBeInstanceOf(HttpErrorResponse);
    expect((error as HttpErrorResponse).status).toBe(0);
  });

  it('/auth/refresh tiene un límite largo (60 s), no 15 s', () => {
    let error: unknown;
    client.post('http://x/api/auth/refresh', {}).subscribe({ error: (e) => (error = e) });
    http.expectOne('http://x/api/auth/refresh');
    vi.advanceTimersByTime(59_000);
    expect(error).toBeUndefined();
    vi.advanceTimersByTime(1_000);
    expect((error as HttpErrorResponse).status).toBe(0);
  });
});
