import { HttpRequest, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AppConfigService } from '../config/app-config.service';
import { AgendaService } from './agenda.service';

const API = 'http://localhost:3001/api/v1';
const UUID4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const OP = '7d1f1a0e-6c1c-4a53-9d2b-2f6f1a0c9e11';
const ID = '0b8f3c52-1c5e-4c1d-8a3e-5d9a7f2b6c44';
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
    expect(r.request.body).toEqual({ dias: DIAS, versionEsperada: 3 });
    conDispositivo(r);
    expect(r.request.withCredentials).toBe(false);
    await p;
  });

  it('el opId de un bloqueo lo decide quien llama: el mismo opId se reenvía igual en un reintento', async () => {
    const dato = { doctorId: null, inicio: 'i', fin: 'f', tipo: 'FERIADO' as const, motivoTexto: null };
    const a = agenda.crearBloqueo(dato, OP, ID);
    const ra = await responder(es('POST', '/agenda/bloqueos'));
    const b = agenda.crearBloqueo(dato, OP, ID);
    const rb = await responder(es('POST', '/agenda/bloqueos'));
    expect(ra.request.body).toEqual(rb.request.body);
    expect(rb.request.body.opId).toBe(OP);
    await Promise.all([a, b]);
  });

  it('los comandos de configuración (horarios, sillones, montos, catálogos) NO envían opId', async () => {
    const llamadas: [string, () => Promise<unknown>][] = [
      ['PUT /agenda/horarios/clinica', () => agenda.guardarHorarioClinica(DIAS, 1)],
      ['PUT /agenda/horarios/doctores/d1', () => agenda.guardarHorarioDoctor('d1', DIAS, 1)],
      ['POST /agenda/sillones', () => agenda.crearSillon('S')],
      ['PATCH /agenda/sillones/s1', () => agenda.renombrarSillon('s1', 'S', 1)],
      ['PUT /agenda/montos', () => agenda.guardarMontos('1.00', '2.00', 1)],
      ['POST /agenda/catalogos/ORIGEN_PACIENTE', () => agenda.crearEntrada('ORIGEN_PACIENTE', 'X')],
      ['PATCH /agenda/catalogos/entradas/e1', () => agenda.editarEntrada('e1', { nombre: 'X' }, 1)],
      ['PUT /agenda/catalogos/ORIGEN_PACIENTE/orden', () => agenda.ordenarCatalogo('ORIGEN_PACIENTE', [{ id: 'a', versionEsperada: 1 }])],
    ];
    for (const [ruta, llamar] of llamadas) {
      const [metodo, url] = ruta.split(' ');
      const p = llamar();
      const r = await responder(es(metodo, url));
      expect(r.request.body, ruta).not.toHaveProperty('opId');
      conDispositivo(r);
      await p;
    }
  });

  it('PUT horario de un doctor: sin versión crea; con versión edita', async () => {
    let p: Promise<unknown> = agenda.guardarHorarioDoctor('d1', DIAS);
    let r = await responder(es('PUT', '/agenda/horarios/doctores/d1'), { citasFueraDeHorario: [] });
    expect(r.request.body).toEqual({ dias: DIAS });
    await p;
    p = agenda.guardarHorarioDoctor('d1', DIAS, 2);
    r = await responder(es('PUT', '/agenda/horarios/doctores/d1'));
    expect(r.request.body.versionEsperada).toBe(2);
    await p;
  });

  it('DELETE: el horario del doctor lleva solo versionEsperada; el bloqueo, versionEsperada y opId (siempre con X-Dispositivo-Id)', async () => {
    let p: Promise<unknown> = agenda.quitarHorarioDoctor('d1', 4);
    let r = await responder((x) => x.method === 'DELETE' && x.urlWithParams.startsWith(API + '/agenda/horarios/doctores/d1?'));
    // El servidor rechaza campos desconocidos: este DELETE solo lleva versionEsperada.
    expect(r.request.params.keys()).toEqual(['versionEsperada']);
    expect(r.request.params.get('versionEsperada')).toBe('4');
    conDispositivo(r);
    await p;
    p = agenda.eliminarBloqueo('b1', 7, OP);
    r = await responder((x) => x.method === 'DELETE' && x.url === API + '/agenda/bloqueos/b1');
    expect(r.request.params.get('versionEsperada')).toBe('7');
    expect(r.request.params.get('opId')).toBe(OP);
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
    const p = agenda.crearBloqueo({ doctorId: null, inicio: 'i', fin: 'f', tipo: 'FERIADO', motivoTexto: null }, OP, ID);
    const r = await responder(es('POST', '/agenda/bloqueos'));
    expect(r.request.body).toEqual({ opId: OP, id: ID, inicio: 'i', fin: 'f', tipo: 'FERIADO' });
    conDispositivo(r);
    await p;
    const q = agenda.crearBloqueo({ doctorId: 'd1', inicio: 'i', fin: 'f', tipo: 'OTRO', motivoTexto: 'Curso de ortodoncia' }, OP, ID);
    const r2 = await responder(es('POST', '/agenda/bloqueos'));
    expect(r2.request.body).toMatchObject({ doctorId: 'd1', motivoTexto: 'Curso de ortodoncia', tipo: 'OTRO' });
    expect(r2.request.body.id).toBe(ID);
    await q;
  });

  it('editar y revalidar bloqueo', async () => {
    const p = agenda.editarBloqueo('b1', { doctorId: null, inicio: 'i', fin: 'f', tipo: 'CURSO', motivoTexto: null }, 5, OP);
    const r = await responder(es('PATCH', '/agenda/bloqueos/b1'));
    expect(r.request.body).toMatchObject({ versionEsperada: 5, doctorId: null, tipo: 'CURSO' });
    await p;
    const q = agenda.revalidarBloqueo('b1', 6, OP);
    const r2 = await responder(es('POST', '/agenda/bloqueos/b1/revalidar'));
    expect(r2.request.body).toEqual({ opId: OP, versionEsperada: 6 });
    await q;
  });

  it('sillones: crear, renombrar y desactivar devuelve las citas afectadas', async () => {
    let p: Promise<unknown> = agenda.crearSillon('Sillón 1');
    let r = await responder(es('POST', '/agenda/sillones'));
    expect(r.request.body).toEqual({ nombre: 'Sillón 1' });
    await p;
    p = agenda.renombrarSillon('s1', 'Sillón A', 2);
    r = await responder(es('PATCH', '/agenda/sillones/s1'));
    expect(r.request.body).toEqual({ nombre: 'Sillón A', versionEsperada: 2 });
    await p;
    const q = agenda.cambiarEstadoSillon('s1', false, 3);
    r = await responder(es('PATCH', '/agenda/sillones/s1'), { citasFuturasAfectadas: [{ id: 'c1', inicio: 'i', fin: 'f', doctorId: 'd1' }] });
    expect(r.request.body).toEqual({ activo: false, versionEsperada: 3 });
    await expect(q).resolves.toHaveLength(1);
    const z = agenda.cambiarEstadoSillon('s1', true, 4);
    await responder(es('PATCH', '/agenda/sillones/s1'), {});
    await expect(z).resolves.toEqual([]);
  });

  it('montos viajan como texto "200.00" con la versión de la clínica', async () => {
    const p = agenda.guardarMontos('250.50', '0.00', 9);
    const r = await responder(es('PUT', '/agenda/montos'));
    expect(r.request.body).toEqual({ montoAnticipo: '250.50', montoCancelacion: '0.00', versionEsperada: 9 });
    expect(typeof r.request.body.montoAnticipo).toBe('string');
    await p;
  });

  it('catálogos: crear, editar y ordenar con todas las entradas', async () => {
    let p: Promise<unknown> = agenda.crearEntrada('ORIGEN_PACIENTE', 'Radio');
    let r = await responder(es('POST', '/agenda/catalogos/ORIGEN_PACIENTE'));
    expect(r.request.body).toEqual({ nombre: 'Radio' });
    await p;
    p = agenda.editarEntrada('e1', { activo: false }, 2);
    r = await responder(es('PATCH', '/agenda/catalogos/entradas/e1'));
    expect(r.request.body).toEqual({ activo: false, versionEsperada: 2 });
    await p;
    p = agenda.ordenarCatalogo('MOTIVO_CANCELACION', [{ id: 'a', versionEsperada: 1 }, { id: 'b', versionEsperada: 3 }]);
    r = await responder(es('PUT', '/agenda/catalogos/MOTIVO_CANCELACION/orden'));
    expect(r.request.body).toEqual({ orden: [{ id: 'a', versionEsperada: 1 }, { id: 'b', versionEsperada: 3 }] });
    await p;
  });
});
