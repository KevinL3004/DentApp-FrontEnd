import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MockInstance } from 'vitest';
import { avisosVacios } from '../../../testing/portal-admin';
import { errorHttp } from '../../../testing/expediente';
import { AuthService } from '../auth/auth.service';
import { AvisosService, INTERVALO_AVISOS_MS } from './avisos.service';
import { PortalAdminService } from './portal-admin.service';
import { Avisos } from './portal-admin.models';

const pac = { id: 'p1', nombres: 'Ana', apellidos: 'Pérez' };
const comp = (id: string) => ({ id, citaId: 'c', inicio: '2027-01-12T15:00:00Z', paciente: pac, creadoEn: '2027-01-10T10:00:00Z' });
const conComprobantes = (...ids: string[]): Avisos => avisosVacios({ comprobantesPorValidar: ids.map(comp) });

describe('AvisosService (sondeo de la campana)', () => {
  const api = { avisos: vi.fn() };
  const rol = signal<'DOCTOR' | 'ASISTENTE'>('DOCTOR');
  let st: MockInstance<typeof setTimeout>;
  let ct: MockInstance<typeof clearTimeout>;

  const crear = () => {
    TestBed.configureTestingModule({
      providers: [{ provide: PortalAdminService, useValue: api }, { provide: AuthService, useValue: { usuario: () => ({ rol: rol() }) } }],
    });
    return TestBed.inject(AvisosService);
  };
  /** Ejecuta a mano el temporizador pendiente del sondeo (no se usan temporizadores falsos: cuelgan `whenStable`). */
  const siguienteTic = (): { delay: number; correr: () => void } => {
    const llamada = [...st.mock.calls].reverse().find((c) => (c[1] as number) >= INTERVALO_AVISOS_MS);
    if (!llamada) throw new Error('No hay un sondeo programado');
    return { delay: llamada[1] as number, correr: () => (llamada[0] as () => void)() };
  };
  const asentar = async () => {
    for (let i = 0; i < 3; i++) await new Promise((r) => setTimeout(r));
  };

  beforeEach(() => {
    st = vi.spyOn(globalThis, 'setTimeout');
    ct = vi.spyOn(globalThis, 'clearTimeout');
  });
  afterEach(() => {
    TestBed.inject(AvisosService).detener();
    st.mockRestore();
    ct.mockRestore();
    api.avisos.mockReset();
    rol.set('DOCTOR');
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
  });

  it('al iniciar pide los avisos y programa el siguiente sondeo a los 2 minutos', async () => {
    api.avisos.mockResolvedValue(conComprobantes('c1', 'c2'));
    const s = crear();
    s.iniciar();
    await asentar();
    expect(api.avisos).toHaveBeenCalledTimes(1);
    expect(s.total()).toBe(2);
    expect(siguienteTic().delay).toBe(120_000);
    s.iniciar(); // idempotente
    expect(api.avisos).toHaveBeenCalledTimes(1);
  });

  it('cada tic vuelve a pedir; las altas nuevas se anuncian, la primera carga no', async () => {
    api.avisos.mockResolvedValueOnce(conComprobantes('c1')).mockResolvedValueOnce(conComprobantes('c1', 'c2'));
    const s = crear();
    s.iniciar();
    await asentar();
    expect(s.anuncio()).toBe('');
    siguienteTic().correr();
    await asentar();
    expect(api.avisos).toHaveBeenCalledTimes(2);
    expect(s.anuncio()).toBe('1 comprobante nuevo');
  });

  it('detener() corta el sondeo, olvida los avisos y descarta la respuesta que venía en camino', async () => {
    let resolver!: (a: Avisos) => void;
    api.avisos.mockReturnValue(new Promise<Avisos>((r) => (resolver = r)));
    const s = crear();
    s.iniciar();
    s.detener(); // cierre de sesión con una petición en vuelo
    resolver(conComprobantes('c1'));
    await asentar();
    expect(s.datos()).toBeNull();
    expect(s.total()).toBe(0);
    expect(api.avisos).toHaveBeenCalledTimes(1);
  });

  it('detener() cancela el temporizador pendiente: un tic viejo no vuelve a preguntar', async () => {
    api.avisos.mockResolvedValue(conComprobantes('c1'));
    const s = crear();
    s.iniciar();
    await asentar();
    const tic = siguienteTic();
    s.detener();
    tic.correr();
    await asentar();
    expect(api.avisos).toHaveBeenCalledTimes(1);
    expect(ct).toHaveBeenCalled();
    expect(s.datos()).toBeNull();
  });

  it('una respuesta lenta que llega después de otra más nueva no la pisa (contador de generación)', async () => {
    const resolvers: ((a: Avisos) => void)[] = [];
    api.avisos.mockImplementation(() => new Promise<Avisos>((r) => resolvers.push(r)));
    const s = crear();
    s.iniciar(); // petición 1
    void s.refrescar(); // petición 2
    resolvers[1](conComprobantes('nuevo'));
    await asentar();
    resolvers[0](conComprobantes('viejo-1', 'viejo-2'));
    await asentar();
    expect(s.total()).toBe(1);
    expect(s.secciones()[0].items[0].clave).toBe('nuevo');
  });

  it('un error falla en silencio (fallo = true, conserva lo último) y se recupera', async () => {
    api.avisos.mockResolvedValueOnce(conComprobantes('c1')).mockRejectedValueOnce(errorHttp(500)).mockResolvedValueOnce(conComprobantes('c1'));
    const s = crear();
    s.iniciar();
    await asentar();
    siguienteTic().correr();
    await asentar();
    expect(s.fallo()).toBe(true);
    expect(s.total()).toBe(1);
    siguienteTic().correr();
    await asentar();
    expect(s.fallo()).toBe(false);
  });

  it('ante un 429 alarga el intervalo (hasta 10 minutos) y lo restablece al recuperarse', async () => {
    api.avisos.mockRejectedValueOnce(errorHttp(429)).mockRejectedValueOnce(errorHttp(429)).mockResolvedValueOnce(conComprobantes());
    const s = crear();
    s.iniciar();
    await asentar();
    expect(siguienteTic().delay).toBe(240_000);
    siguienteTic().correr();
    await asentar();
    expect(siguienteTic().delay).toBe(480_000);
    siguienteTic().correr();
    await asentar();
    expect(siguienteTic().delay).toBe(120_000);
  });

  it('con la pestaña oculta no pregunta; al volver a verse refresca', async () => {
    api.avisos.mockResolvedValue(conComprobantes('c1'));
    const s = crear();
    s.iniciar();
    await asentar();
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    siguienteTic().correr();
    await asentar();
    expect(api.avisos).toHaveBeenCalledTimes(1);
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
    await asentar();
    expect(api.avisos).toHaveBeenCalledTimes(2);
  });

  it('las secciones dependen del rol: la actividad inusual solo existe para el DOCTOR', async () => {
    api.avisos.mockResolvedValue(avisosVacios({ actividadInusual: [{ usuarioId: 'u1', nombre: 'Marta', eventos: 1, ultimoEn: '2027-01-10T10:00:00Z' }] }));
    const s = crear();
    s.iniciar();
    await asentar();
    expect(s.secciones().map((x) => x.clave)).toEqual(['inusual']);
    rol.set('ASISTENTE');
    expect(s.secciones()).toEqual([]);
  });
});
