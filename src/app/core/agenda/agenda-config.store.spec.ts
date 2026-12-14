import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { configBase } from '../../../testing/agenda';
import { AgendaConfigStore } from './agenda-config.store';
import { AgendaService } from './agenda.service';

const http = (status: number, codigo?: string) => new HttpErrorResponse({ status, error: codigo ? { codigo } : null });

describe('AgendaConfigStore', () => {
  const servicio = { configuracion: vi.fn() };
  let store: AgendaConfigStore;
  beforeEach(() => {
    servicio.configuracion.mockReset();
    TestBed.configureTestingModule({ providers: [{ provide: AgendaService, useValue: servicio }] });
    store = TestBed.inject(AgendaConfigStore);
  });

  it('carga la configuración una vez y queda lista', async () => {
    servicio.configuracion.mockResolvedValue(configBase());
    await store.cargar();
    expect(store.estado()).toBe('listo');
    expect(store.config()?.clinica.version).toBe(4);
  });

  it('403: sin acceso, sin ofrecer reintento y con el texto de la sección', async () => {
    servicio.configuracion.mockRejectedValue(http(403, 'ACCESO_DENEGADO'));
    await store.cargar();
    expect(store.estado()).toBe('error');
    expect(store.sinAcceso()).toBe(true);
    expect(store.error()).toBe('No tienes acceso a esta sección.');
  });

  it('M2: tras un éxito, sinAcceso y el error vuelven a su valor inicial', async () => {
    servicio.configuracion.mockRejectedValueOnce(http(403, 'ACCESO_DENEGADO')).mockResolvedValue(configBase());
    await store.cargar();
    expect(store.sinAcceso()).toBe(true);
    await store.cargar();
    expect(store.estado()).toBe('listo');
    expect(store.sinAcceso()).toBe(false);
    expect(store.error()).toBe('');
  });

  it('error de red: mensaje del catálogo y se puede reintentar', async () => {
    servicio.configuracion.mockRejectedValue(http(0));
    await store.cargar();
    expect(store.sinAcceso()).toBe(false);
    expect(store.error()).toContain('No hay conexión con el servidor');
  });

  it('peticiones superpuestas: gana la más nueva aunque la vieja responda al final', async () => {
    let resolverVieja!: (c: ReturnType<typeof configBase>) => void;
    servicio.configuracion.mockImplementationOnce(() => new Promise((r) => (resolverVieja = r)));
    const vieja = store.cargar();
    const nueva = { ...configBase(), clinica: { ...configBase().clinica, version: 99 } };
    servicio.configuracion.mockResolvedValueOnce(nueva);
    await store.recargar();
    resolverVieja(configBase());
    await vieja;
    expect(store.config()?.clinica.version).toBe(99);
    expect(store.estado()).toBe('listo');
  });

  it('recargar tras guardar no vuelve a «cargando» y, si falla, conserva lo que había', async () => {
    servicio.configuracion.mockResolvedValue(configBase());
    await store.cargar();
    const estados: string[] = [];
    servicio.configuracion.mockImplementation(async () => {
      estados.push(store.estado());
      throw http(500);
    });
    expect(await store.recargar()).toBe(false);
    expect(estados).toEqual(['listo']);
    expect(store.estado()).toBe('listo');
    expect(store.config()?.clinica.version).toBe(4);
  });

  it('limpiar olvida la configuración y descarta respuestas en vuelo', async () => {
    let resolver!: (c: ReturnType<typeof configBase>) => void;
    servicio.configuracion.mockImplementationOnce(() => new Promise((r) => (resolver = r)));
    const p = store.cargar();
    store.limpiar();
    resolver(configBase());
    await p;
    expect(store.config()).toBeNull();
  });
});
