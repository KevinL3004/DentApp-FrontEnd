import { HttpRequest, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppConfigService } from '../config/app-config.service';
import { AgendaService } from './agenda.service';

const API = 'http://localhost:3001/api/v1';
const UUID4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DIAS = [{ dia: 1, abierto: true, apertura: 480, cierre: 1020 }];

describe('AgendaService', () => {
  let http: HttpTestingController;
  let agenda: AgendaService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: AppConfigService, useValue: { apiUrl: () => API } }],
    });
    http = TestBed.inject(HttpTestingController);
    agenda = TestBed.inject(AgendaService);
  });
  afterEach(() => http.verify());

  /** Espera a que la petición exista (el servicio usa `defer`) y la responde. */
  async function responder(match: (r: HttpRequest<unknown>) => boolean, cuerpo: object = {}): Promise<TestRequest> {
    await Promise.resolve();
    const r = http.expectOne(match);
    r.flush(cuerpo);
    return r;
  }
  const es = (metodo: string, ruta: string) => (r: HttpRequest<unknown>) => r.method === metodo && r.url === API + ruta;

  function conDispositivo(r: TestRequest): void {
    const id = r.request.headers.get('X-Dispositivo-Id');
    expect(id).toMatch(UUID4);
    expect(id).toBe(localStorage.getItem('dentapp.dispositivoId'));
  }

  it('GET configuración no lleva opId ni cuerpo', async () => {
    const p = agenda.configuracion();
    const r = await responder(es('GET', '/agenda/configuracion'), { clinica: {} });
    expect(r.request.body).toBeNull();
    await expect(p).resolves.toEqual({ clinica: {} });
  });

  it('PUT horario de la clínica: opId UUID v4, dias, versionEsperada y X-Dispositivo-Id', async () => {
    const p = agenda.guardarHorarioClinica(DIAS, 3);
    const r = await responder(es('PUT', '/agenda/horarios/clinica'), { citasFueraDeHorario: [] });
    expect(r.request.body).toEqual({ opId: expect.stringMatching(UUID4), dias: DIAS, versionEsperada: 3 });
    conDispositivo(r);
    expect(r.request.withCredentials).toBe(false);
    await p;
  });

  it('cada comando usa un opId nuevo', async () => {
    const a = agenda.guardarMontos('200.00', '100.00', 1);
    const ra = await responder(es('PUT', '/agenda/montos'));
    const b = agenda.guardarMontos('200.00', '100.00', 1);
    const rb = await responder(es('PUT', '/agenda/montos'));
    expect(ra.request.body.opId).not.toBe(rb.request.body.opId);
    await Promise.all([a, b]);
  });

  it('PUT horario de un doctor: sin versión crea; con versión edita', async () => {
    let p: Promise<unknown> = agenda.guardarHorarioDoctor('d1', DIAS);
    let r = await responder(es('PUT', '/agenda/horarios/doctores/d1'), { citasFueraDeHorario: [] });
    expect(r.request.body).toEqual({ opId: expect.any(String), dias: DIAS });
    await p;
    p = agenda.guardarHorarioDoctor('d1', DIAS, 2);
    r = await responder(es('PUT', '/agenda/horarios/doctores/d1'));
    expect(r.request.body.versionEsperada).toBe(2);
    await p;
  });

  it('DELETE (quitar horario del doctor y eliminar bloqueo): versionEsperada y opId en la query, con X-Dispositivo-Id', async () => {
    let p: Promise<unknown> = agenda.quitarHorarioDoctor('d1', 4);
    let r = await responder((x) => x.method === 'DELETE' && x.urlWithParams.startsWith(API + '/agenda/horarios/doctores/d1?'));
    expect(r.request.params.get('versionEsperada')).toBe('4');
    expect(r.request.params.get('opId')).toMatch(UUID4);
    conDispositivo(r);
    await p;
    p = agenda.eliminarBloqueo('b1', 7);
    r = await responder((x) => x.method === 'DELETE' && x.url === API + '/agenda/bloqueos/b1');
    expect(r.request.params.get('versionEsperada')).toBe('7');
    await p;
  });

  it('lista bloqueos con rango y filtro de doctor opcional', async () => {
    const p = agenda.listarBloqueos('2026-12-01T06:00:00.000Z', '2027-03-01T06:00:00.000Z', 'd1');
    const r = await responder((x) => x.url === API + '/agenda/bloqueos');
    expect(r.request.params.get('desde')).toBe('2026-12-01T06:00:00.000Z');
    expect(r.request.params.get('doctorId')).toBe('d1');
    await p;
    const q = agenda.listarBloqueos('a', 'b');
    const r2 = await responder((x) => x.url === API + '/agenda/bloqueos');
    expect(r2.request.params.has('doctorId')).toBe(false);
    await q;
  });

  it('crear bloqueo: id UUID v4 del cliente; sin doctor ni texto no manda esos campos', async () => {
    const p = agenda.crearBloqueo({ doctorId: null, inicio: 'i', fin: 'f', tipo: 'FERIADO', motivoTexto: null });
    const r = await responder(es('POST', '/agenda/bloqueos'));
    expect(r.request.body).toEqual({ opId: expect.stringMatching(UUID4), id: expect.stringMatching(UUID4), inicio: 'i', fin: 'f', tipo: 'FERIADO' });
    conDispositivo(r);
    await p;
    const q = agenda.crearBloqueo({ doctorId: 'd1', inicio: 'i', fin: 'f', tipo: 'OTRO', motivoTexto: 'Curso de ortodoncia' });
    const r2 = await responder(es('POST', '/agenda/bloqueos'));
    expect(r2.request.body).toMatchObject({ doctorId: 'd1', motivoTexto: 'Curso de ortodoncia', tipo: 'OTRO' });
    expect(r2.request.body.id).not.toBe(r.request.body.id);
    await q;
  });

  it('editar y revalidar bloqueo', async () => {
    const p = agenda.editarBloqueo('b1', { doctorId: null, inicio: 'i', fin: 'f', tipo: 'CURSO', motivoTexto: null }, 5);
    const r = await responder(es('PATCH', '/agenda/bloqueos/b1'));
    expect(r.request.body).toMatchObject({ versionEsperada: 5, doctorId: null, tipo: 'CURSO' });
    await p;
    const q = agenda.revalidarBloqueo('b1');
    const r2 = await responder(es('POST', '/agenda/bloqueos/b1/revalidar'));
    expect(r2.request.body).toEqual({ opId: expect.stringMatching(UUID4) });
    await q;
  });

  it('sillones: crear, renombrar y desactivar devuelve las citas afectadas', async () => {
    let p: Promise<unknown> = agenda.crearSillon('Sillón 1');
    let r = await responder(es('POST', '/agenda/sillones'));
    expect(r.request.body).toEqual({ opId: expect.any(String), nombre: 'Sillón 1' });
    await p;
    p = agenda.renombrarSillon('s1', 'Sillón A', 2);
    r = await responder(es('PATCH', '/agenda/sillones/s1'));
    expect(r.request.body).toEqual({ opId: expect.any(String), nombre: 'Sillón A', versionEsperada: 2 });
    await p;
    const q = agenda.cambiarEstadoSillon('s1', false, 3);
    r = await responder(es('PATCH', '/agenda/sillones/s1'), { citasFuturasAfectadas: [{ id: 'c1', inicio: 'i', fin: 'f', doctorId: 'd1' }] });
    expect(r.request.body).toEqual({ opId: expect.any(String), activo: false, versionEsperada: 3 });
    await expect(q).resolves.toHaveLength(1);
    const z = agenda.cambiarEstadoSillon('s1', true, 4);
    await responder(es('PATCH', '/agenda/sillones/s1'), {});
    await expect(z).resolves.toEqual([]);
  });

  it('montos viajan como texto "200.00" con la versión de la clínica', async () => {
    const p = agenda.guardarMontos('250.50', '0.00', 9);
    const r = await responder(es('PUT', '/agenda/montos'));
    expect(r.request.body).toEqual({ opId: expect.any(String), montoAnticipo: '250.50', montoCancelacion: '0.00', versionEsperada: 9 });
    expect(typeof r.request.body.montoAnticipo).toBe('string');
    await p;
  });

  it('catálogos: crear, editar y ordenar con todas las entradas', async () => {
    let p: Promise<unknown> = agenda.crearEntrada('ORIGEN_PACIENTE', 'Radio');
    let r = await responder(es('POST', '/agenda/catalogos/ORIGEN_PACIENTE'));
    expect(r.request.body).toEqual({ opId: expect.any(String), nombre: 'Radio' });
    await p;
    p = agenda.editarEntrada('e1', { activo: false }, 2);
    r = await responder(es('PATCH', '/agenda/catalogos/entradas/e1'));
    expect(r.request.body).toEqual({ opId: expect.any(String), activo: false, versionEsperada: 2 });
    await p;
    p = agenda.ordenarCatalogo('MOTIVO_CANCELACION', [{ id: 'a', versionEsperada: 1 }, { id: 'b', versionEsperada: 3 }]);
    r = await responder(es('PUT', '/agenda/catalogos/MOTIVO_CANCELACION/orden'));
    expect(r.request.body).toEqual({ opId: expect.any(String), orden: [{ id: 'a', versionEsperada: 1 }, { id: 'b', versionEsperada: 3 }] });
    await p;
  });
});
