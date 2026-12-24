import { HttpRequest, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppConfigService } from '../config/app-config.service';
import { HistoriaService } from './historia.service';
import { NotasService } from './notas.service';
import { PacientesService } from './pacientes.service';

const API = 'http://localhost:3001/api/v1';
const ID = '0b8f3c52-1c5e-4c1d-8a3e-5d9a7f2b6c44';

describe('servicios del expediente', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), { provide: AppConfigService, useValue: { apiUrl: () => API } }] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  async function responder(match: (r: HttpRequest<unknown>) => boolean, cuerpo: object = {}): Promise<TestRequest> {
    await Promise.resolve();
    const r = http.expectOne(match);
    r.flush(cuerpo);
    return r;
  }

  it('buscar envía q y límite como query', async () => {
    const p = TestBed.inject(PacientesService).buscar('ana', 20);
    const r = await responder((x) => x.url === `${API}/pacientes` && x.params.get('q') === 'ana' && x.params.get('limite') === '20', []);
    await p;
    expect(r.request.method).toBe('GET');
  });

  it('editar paciente lleva opId, versionEsperada y X-Dispositivo-Id', async () => {
    const p = TestBed.inject(PacientesService).editar(ID, 3, { correo: null }, 'op-1');
    const r = await responder((x) => x.url === `${API}/pacientes/${ID}` && x.method === 'PATCH');
    await p;
    expect(r.request.body).toEqual({ opId: 'op-1', versionEsperada: 3, correo: null });
    expect(r.request.headers.get('X-Dispositivo-Id')).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('tutores: PUT con versionEsperada y la lista', async () => {
    const p = TestBed.inject(PacientesService).tutores(ID, 2, [{ nombre: 'María', parentesco: 'MADRE', celular: '+50255559999' }]);
    const r = await responder((x) => x.url === `${API}/pacientes/${ID}/tutores` && x.method === 'PUT', { version: 3, tutores: [] });
    await p;
    expect((r.request.body as { versionEsperada: number }).versionEsperada).toBe(2);
  });

  it('foto: multipart con el campo «archivo»', async () => {
    const f = new File([new Uint8Array([1, 2])], 'f.png', { type: 'image/png' });
    const p = TestBed.inject(PacientesService).subirFoto(ID, f);
    const r = await responder((x) => x.url === `${API}/pacientes/${ID}/foto` && x.method === 'POST', { archivoId: 'a', version: 4 });
    await p;
    expect(r.request.body).toBeInstanceOf(FormData);
    expect((r.request.body as FormData).get('archivo')).toBeInstanceOf(File);
  });

  it('la imagen se pide a /contenido como blob y se devuelve como data: URL', async () => {
    const p = TestBed.inject(PacientesService).imagen('arch-1');
    await Promise.resolve();
    const r = http.expectOne(`${API}/archivos/arch-1/contenido`);
    expect(r.request.responseType).toBe('blob');
    r.flush(new Blob(['x'], { type: 'image/png' }));
    expect(await p).toMatch(/^data:image\/png;base64,/);
  });

  it('la imagen rechaza un blob que no es JPEG/PNG', async () => {
    const p = TestBed.inject(PacientesService).imagen('arch-2');
    const rechazo = expect(p).rejects.toThrow('Tipo de imagen no permitido');
    await Promise.resolve();
    http.expectOne(`${API}/archivos/arch-2/contenido`).flush(new Blob(['<svg/>'], { type: 'image/svg+xml' }));
    await rechazo;
  });

  it('historia: guardar con versionEsperada 0 si no existe', async () => {
    const p = TestBed.inject(HistoriaService).guardar(ID, { versionEsperada: 0, formularioVersion: 1, datos: {}, alertasManuales: { agregar: [], quitar: [] } });
    const r = await responder((x) => x.url === `${API}/pacientes/${ID}/historia` && x.method === 'PUT', { version: 1 });
    await p;
    expect((r.request.body as { versionEsperada: number }).versionEsperada).toBe(0);
  });

  it('notas: listar con cursor y filtros; compartir envía confirmado: true', async () => {
    const notas = TestBed.inject(NotasService);
    const l = notas.listar(ID, { pieza: 16, cursor: 'abc' });
    await responder((x) => x.url === `${API}/pacientes/${ID}/notas` && x.params.get('pieza') === '16' && x.params.get('cursor') === 'abc', { items: [], siguienteCursor: null });
    await l;
    const c = notas.compartir('n1', 4);
    const r = await responder((x) => x.url === `${API}/notas/n1/compartir` && x.method === 'POST');
    await c;
    expect(r.request.body).toEqual({ versionEsperada: 4, confirmado: true });
  });

  it('notas: crear lleva el id del cliente; editar solo lo que cambia', async () => {
    const notas = TestBed.inject(NotasService);
    const c = notas.crear(ID, 'id-n', { fechaAtencion: '2026-12-20', comentario: 'x', visibilidad: 'EQUIPO' });
    const r1 = await responder((x) => x.url === `${API}/pacientes/${ID}/notas` && x.method === 'POST');
    await c;
    expect((r1.request.body as { id: string }).id).toBe('id-n');
    const e = notas.editar('n1', 2, { visibilidad: 'SOLO_DOCTORES' });
    const r2 = await responder((x) => x.url === `${API}/notas/n1` && x.method === 'PATCH');
    await e;
    expect(r2.request.body).toEqual({ versionEsperada: 2, visibilidad: 'SOLO_DOCTORES' });
  });
});
