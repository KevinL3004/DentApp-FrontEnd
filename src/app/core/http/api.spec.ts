import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppConfigService } from '../config/app-config.service';
import { Api } from './api';

const API = 'http://localhost:3001/api/v1';

describe('Api', () => {
  let http: HttpTestingController;
  let api: Api;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: AppConfigService, useValue: { apiUrl: () => API } }],
    });
    http = TestBed.inject(HttpTestingController);
    api = TestBed.inject(Api);
  });
  afterEach(() => http.verify());

  it('put envía el cuerpo y las cabeceras', () => {
    api.put('/x', { a: 1 }, { 'X-Dispositivo-Id': 'abc' }).subscribe();
    const r = http.expectOne((q) => q.method === 'PUT' && q.url === API + '/x');
    expect(r.request.body).toEqual({ a: 1 });
    expect(r.request.headers.get('X-Dispositivo-Id')).toBe('abc');
    expect(r.request.withCredentials).toBe(false);
    r.flush({});
  });

  it('delete manda los parámetros en la query (omite vacíos) y las cabeceras', () => {
    api.delete('/x/1', { versionEsperada: 3, opId: 'op', vacio: '', nulo: null, indef: undefined }, { 'X-Dispositivo-Id': 'abc' }).subscribe();
    const r = http.expectOne((q) => q.method === 'DELETE' && q.url === API + '/x/1');
    expect(r.request.params.keys().sort()).toEqual(['opId', 'versionEsperada']);
    expect(r.request.params.get('versionEsperada')).toBe('3');
    expect(r.request.headers.get('X-Dispositivo-Id')).toBe('abc');
    r.flush({});
  });

  it('delete sin parámetros ni cabeceras sigue funcionando', () => {
    api.delete('/x/2').subscribe();
    const r = http.expectOne(API + '/x/2');
    expect(r.request.params.keys()).toEqual([]);
    expect(r.request.headers.has('X-Dispositivo-Id')).toBe(false);
    r.flush({});
  });

  it('post con cabeceras conserva withCredentials según el argumento', () => {
    api.post('/auth/refresh', {}, true, { 'X-Dispositivo-Id': 'abc' }).subscribe();
    const r = http.expectOne(API + '/auth/refresh');
    expect(r.request.withCredentials).toBe(true);
    expect(r.request.headers.get('X-Dispositivo-Id')).toBe('abc');
    r.flush({});
    api.post('/y', { b: 2 }).subscribe();
    const s = http.expectOne(API + '/y');
    expect(s.request.withCredentials).toBe(false);
    expect(s.request.headers.has('X-Dispositivo-Id')).toBe(false);
    s.flush({});
  });

  it('patch con cabeceras y get con query siguen igual', () => {
    api.patch('/p', { c: 3 }, { 'X-Dispositivo-Id': 'abc' }).subscribe();
    const r = http.expectOne((q) => q.method === 'PATCH' && q.url === API + '/p');
    expect(r.request.headers.get('X-Dispositivo-Id')).toBe('abc');
    r.flush({});
    api.get('/g', { desde: 'a', doctorId: undefined }).subscribe();
    const g = http.expectOne((q) => q.url === API + '/g');
    expect(g.request.params.keys()).toEqual(['desde']);
    g.flush({});
  });
});
