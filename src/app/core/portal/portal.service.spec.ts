import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppConfigService } from '../config/app-config.service';
import { PortalService } from './portal.service';

const API = 'http://localhost:3001/api/v1';
const E = 'e-1';

describe('PortalService', () => {
  let servicio: PortalService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), { provide: AppConfigService, useValue: { apiUrl: () => API } }] });
    servicio = TestBed.inject(PortalService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('las lecturas viajan por /portal/enlaces/:enlaceId', async () => {
    for (const [fn, sufijo] of [
      ['perfil', '/perfil'], ['historia', '/historia'], ['estadoCuenta', '/estado-cuenta'], ['planes', '/planes'], ['citas', '/citas'], ['configuracion', '/configuracion'], ['doctores', '/doctores'],
    ] as const) {
      const p = servicio[fn](E);
      http.expectOne(`${API}/portal/enlaces/${E}${sufijo}`).flush([]);
      await p;
    }
  });

  it('el enlaceId se codifica en la URL', async () => {
    const p = servicio.perfil('a/b?c');
    http.expectOne(`${API}/portal/enlaces/a%2Fb%3Fc/perfil`).flush({});
    await p;
  });

  it('espacios: manda desde, hasta y doctorId solo si existe; devuelve los días', async () => {
    const p = servicio.espacios(E, '2026-12-25', '2027-01-24');
    const r = http.expectOne((x) => x.url === `${API}/portal/enlaces/${E}/espacios`);
    expect(r.request.params.get('desde')).toBe('2026-12-25');
    expect(r.request.params.has('doctorId')).toBe(false);
    r.flush({ dias: [{ fecha: '2026-12-26', tramos: [] }] });
    expect(await p).toHaveLength(1);
  });

  it('notas: manda el cursor solo si existe', async () => {
    const p = servicio.notas(E, 'abc');
    const r = http.expectOne((x) => x.url === `${API}/portal/enlaces/${E}/notas`);
    expect(r.request.params.get('cursor')).toBe('abc');
    r.flush({ items: [], siguienteCursor: null });
    await p;
  });

  it('apartar envía opId e id del cliente', async () => {
    const p = servicio.apartar(E, { opId: 'op-1', id: 'c-1', inicio: '2026-12-26T15:00:00.000Z' });
    const r = http.expectOne(`${API}/portal/enlaces/${E}/citas`);
    expect(r.request.method).toBe('POST');
    expect(r.request.body).toMatchObject({ opId: 'op-1', id: 'c-1' });
    r.flush({});
    await p;
  });

  it('eliminarCuenta: DELETE con la contraseña en el cuerpo', async () => {
    const p = servicio.eliminarCuenta('clave-larga-123');
    const r = http.expectOne(`${API}/portal/cuenta`);
    expect(r.request.method).toBe('DELETE');
    expect(r.request.body).toEqual({ password: 'clave-larga-123' });
    r.flush(null);
    await p;
  });

  it('actualizarCuenta: PATCH con la contraseña actual', async () => {
    const p = servicio.actualizarCuenta('clave', { correo: 'a@b.co' });
    const r = http.expectOne(`${API}/portal/cuenta`);
    expect(r.request.method).toBe('PATCH');
    expect(r.request.body).toEqual({ passwordActual: 'clave', correo: 'a@b.co' });
    r.flush({});
    await p;
  });

  it('subirComprobante: multipart con nombre de archivo fijo (no el original) y reporta progreso', () => {
    const eventos: unknown[] = [];
    const archivo = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'DPI-Ana-Perez.png', { type: 'image/png' });
    servicio.subirComprobante(E, 'cita-1', archivo, { monto: '200.00', pagadoEn: '2026-12-25T16:00:00.000Z', medio: 'TRANSFERENCIA', referencia: 'B-123' }).subscribe((e) => eventos.push(e));
    const r = http.expectOne(`${API}/portal/enlaces/${E}/citas/cita-1/comprobantes`);
    const form = r.request.body as FormData;
    expect(form.get('medio')).toBe('TRANSFERENCIA');
    expect(form.get('monto')).toBe('200.00');
    expect((form.get('archivo') as File).name).toBe('comprobante.png');
    r.event({ type: 1, loaded: 50, total: 100 } as never);
    r.flush({}, { status: 201, statusText: 'Created' });
    expect(eventos).toEqual([{ tipo: 'progreso', porcentaje: 50 }, { tipo: 'listo' }]);
  });

  it('cerrarSesionRemota codifica el id', async () => {
    const p = servicio.cerrarSesionRemota('s/1');
    http.expectOne(`${API}/portal/auth/sesiones/s%2F1`).flush(null);
    await p;
  });
});
