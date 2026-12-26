import { HttpRequest, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppConfigService } from '../config/app-config.service';
import { CuentaService } from './cuenta.service';
import { PlanService } from './plan.service';
import { TratamientosService } from './tratamientos.service';

const API = 'http://localhost:3001/api/v1';
const ID = '0b8f3c52-1c5e-4c1d-8a3e-5d9a7f2b6c44';
const OP = '11111111-1111-4111-8111-111111111111';

describe('servicios de plan, catálogo y cuenta', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: AppConfigService, useValue: { apiUrl: () => API } }],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  async function responder(match: (r: HttpRequest<unknown>) => boolean, cuerpo: object | Blob = {}): Promise<TestRequest> {
    await Promise.resolve();
    const r = http.expectOne(match);
    r.flush(cuerpo);
    return r;
  }
  const es = (metodo: string, ruta: string) => (r: HttpRequest<unknown>) => r.method === metodo && r.url === `${API}${ruta}`;

  it('listar planes y leer uno', async () => {
    const s = TestBed.inject(PlanService);
    const p1 = s.listar(ID);
    await responder(es('GET', `/pacientes/${ID}/planes`), []);
    await p1;
    const p2 = s.leer('p1');
    await responder(es('GET', '/planes/p1'), {});
    await p2;
  });

  it('crear plan lleva opId, id, doctor y líneas, más X-Dispositivo-Id', async () => {
    const p = TestBed.inject(PlanService).crear(ID, { opId: OP, id: ID, doctorTratanteId: 'd1', lineas: [{ catalogoId: 'c1', piezas: [16] }] });
    const r = await responder(es('POST', `/pacientes/${ID}/planes`), {});
    await p;
    expect(r.request.body).toEqual({ opId: OP, id: ID, doctorTratanteId: 'd1', lineas: [{ catalogoId: 'c1', piezas: [16] }] });
    expect(r.request.headers.get('X-Dispositivo-Id')).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('transiciones con opId y versionEsperada', async () => {
    const s = TestBed.inject(PlanService);
    const casos: [() => Promise<unknown>, string, object][] = [
      [() => s.aceptar('p1', OP, 2, 'LLAMADA'), '/planes/p1/aceptar', { opId: OP, versionEsperada: 2, medio: 'LLAMADA' }],
      [() => s.rechazar('p1', OP, 2, 'm1', 'caro'), '/planes/p1/rechazar', { opId: OP, versionEsperada: 2, motivoId: 'm1', motivoTexto: 'caro' }],
      [() => s.rechazar('p1', OP, 2, 'm1'), '/planes/p1/rechazar', { opId: OP, versionEsperada: 2, motivoId: 'm1' }],
      [() => s.reactivar('p1', OP, 2), '/planes/p1/reactivar', { opId: OP, versionEsperada: 2 }],
      [() => s.realizar('p1', 'l1', OP, 2, '2026-12-20'), '/planes/p1/lineas/l1/realizar', { opId: OP, versionEsperada: 2, realizadaEn: '2026-12-20' }],
      [() => s.realizar('p1', 'l1', OP, 2, '2026-12-20', 'd2'), '/planes/p1/lineas/l1/realizar', { opId: OP, versionEsperada: 2, realizadaEn: '2026-12-20', realizadaPorId: 'd2' }],
      [() => s.corregir('p1', 'l1', OP, 2, { motivo: 'error' }), '/planes/p1/lineas/l1/corregir', { opId: OP, versionEsperada: 2, motivo: 'error' }],
      [() => s.quitarLinea('p1', 'l1', OP, 2, 'duplicada'), '/planes/p1/lineas/l1/quitar', { opId: OP, versionEsperada: 2, motivo: 'duplicada' }],
      [() => s.agregarLinea('p1', OP, 2, { catalogoId: 'c1' }), '/planes/p1/lineas', { opId: OP, versionEsperada: 2, catalogoId: 'c1' }],
    ];
    for (const [crear, ruta, cuerpo] of casos) {
      const promesa = crear();
      const r = await responder(es('POST', ruta), {});
      await promesa;
      expect(r.request.body).toEqual(cuerpo);
      expect(r.request.headers.has('X-Dispositivo-Id')).toBe(true);
    }
  });

  it('editar línea es PATCH con opId y versionEsperada', async () => {
    const p = TestBed.inject(PlanService).editarLinea('p1', 'l1', OP, 2, { piezas: [26], precio: '100.00', descuento: '0.00', montoCobrar: '100.00', precioMotivo: 'convenio' });
    const r = await responder(es('PATCH', '/planes/p1/lineas/l1'), {});
    await p;
    expect(r.request.body).toEqual({ opId: OP, versionEsperada: 2, piezas: [26], precio: '100.00', descuento: '0.00', montoCobrar: '100.00', precioMotivo: 'convenio' });
  });

  it('el PDF se pide como blob y solo se acepta application/pdf', async () => {
    const s = TestBed.inject(PlanService);
    const bueno = s.pdf('p1');
    const r = await responder(es('GET', '/planes/p1/pdf'), new Blob(['%PDF'], { type: 'application/pdf' }));
    expect(r.request.responseType).toBe('blob');
    expect((await bueno).type).toBe('application/pdf');

    const malo = s.pdf('p1');
    await responder(es('GET', '/planes/p1/pdf'), new Blob(['<html>'], { type: 'text/html' }));
    await expect(malo).rejects.toThrow('Tipo de archivo no permitido');
  });

  it('el PDF también debe empezar con la firma %PDF aunque el tipo diga application/pdf', async () => {
    const s = TestBed.inject(PlanService);
    const falso = s.pdf('p1');
    await responder(es('GET', '/planes/p1/pdf'), new Blob(['<html>no soy un pdf</html>'], { type: 'application/pdf' }));
    await expect(falso).rejects.toThrow('Tipo de archivo no permitido');
    const vacio = s.pdf('p1');
    await responder(es('GET', '/planes/p1/pdf'), new Blob([], { type: 'application/pdf' }));
    await expect(vacio).rejects.toThrow('Tipo de archivo no permitido');
  });

  it('opciones: GET /planes/opciones (doctores y motivos de rechazo), sin pasar por la configuración de la agenda', async () => {
    const s = TestBed.inject(PlanService);
    const o = s.opciones();
    await responder(es('GET', '/planes/opciones'), { doctores: [{ id: 'd1', nombre: 'Dr. A' }], motivosRechazo: [{ id: 'm1', nombre: 'Otro', pideTexto: true }] });
    expect(await o).toEqual({ doctores: [{ id: 'd1', nombre: 'Dr. A' }], motivosRechazo: [{ id: 'm1', nombre: 'Otro', pideTexto: true }] });
  });

  it('catálogo: listar con filtros, crear y editar con versionEsperada', async () => {
    const s = TestBed.inject(TratamientosService);
    const l = s.listar({ q: 'res', activo: true });
    await responder((r) => r.url === `${API}/tratamientos` && r.params.get('q') === 'res' && r.params.get('activo') === 'true', []);
    await l;
    const c = s.crear({ nombre: 'Limpieza', precioSugerido: '200.00', activo: true });
    const r1 = await responder(es('POST', '/tratamientos'), {});
    await c;
    expect(r1.request.body).toEqual({ nombre: 'Limpieza', precioSugerido: '200.00', activo: true });
    const e = s.editar('t1', 3, { activo: false });
    const r2 = await responder(es('PATCH', '/tratamientos/t1'), {});
    await e;
    expect(r2.request.body).toEqual({ versionEsperada: 3, activo: false });
  });

  it('cuenta: URL del comprobante y anular pago (opId, versionEsperada y dispositivo)', async () => {
    const s = TestBed.inject(CuentaService);
    const u = s.urlArchivo('a1');
    await responder(es('GET', '/archivos/a1/url'), { url: 'https://r2.test/x', expiraEn: '2027-01-01T00:00:00Z' });
    expect((await u).url).toBe('https://r2.test/x');
    const a = s.anularPago('pg1', OP, 3, 'Error de captura');
    const r = await responder(es('POST', '/pagos/pg1/anular'), {});
    await a;
    expect(r.request.body).toEqual({ opId: OP, versionEsperada: 3, motivo: 'Error de captura' });
    expect(r.request.headers.get('X-Dispositivo-Id')).toBeTruthy();
  });

  it('cuenta: estado, abono (con y sin referencia) y comprobante multipart', async () => {
    const s = TestBed.inject(CuentaService);
    const e = s.estadoCuenta(ID);
    await responder(es('GET', `/pacientes/${ID}/estado-cuenta`), { movimientos: [], saldo: '0.00' });
    await e;
    const a = s.abonar(ID, OP, ID, { monto: '150.00', pagadoEn: '2026-12-24T12:00:00.000Z', medio: 'TRANSFERENCIA', referencia: 'B-1' });
    const r = await responder(es('POST', `/pacientes/${ID}/abonos`), {});
    await a;
    expect(r.request.body).toEqual({ opId: OP, id: ID, monto: '150.00', pagadoEn: '2026-12-24T12:00:00.000Z', medio: 'TRANSFERENCIA', referencia: 'B-1' });
    expect(r.request.headers.has('X-Dispositivo-Id')).toBe(true);
    const b = s.abonar(ID, OP, ID, { monto: '10.00', pagadoEn: 'x', medio: 'EFECTIVO' });
    const r2 = await responder(es('POST', `/pacientes/${ID}/abonos`), {});
    await b;
    expect('referencia' in (r2.request.body as object)).toBe(false);
    const f = new File([new Uint8Array([1])], 'c.png', { type: 'image/png' });
    const c = s.adjuntarComprobante('pg1', f);
    const r3 = await responder(es('POST', '/pagos/pg1/comprobante'), { pagoId: 'pg1', comprobanteArchivoId: 'a', version: 2 });
    await c;
    expect((r3.request.body as FormData).get('archivo')).toBeInstanceOf(File);
  });
});
