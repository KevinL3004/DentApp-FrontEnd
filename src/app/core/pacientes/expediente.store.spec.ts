import { TestBed } from '@angular/core/testing';
import { errorHttp, perfilBase, PACIENTE_ID } from '../../../testing/expediente';
import { ExpedienteStore } from './expediente.store';
import { PacientesService } from './pacientes.service';

describe('ExpedienteStore', () => {
  const servicio = { perfil: vi.fn() };
  let store: ExpedienteStore;
  beforeEach(() => {
    servicio.perfil.mockReset();
    TestBed.configureTestingModule({ providers: [{ provide: PacientesService, useValue: servicio }] });
    store = TestBed.inject(ExpedienteStore);
  });

  it('carga una vez y no repite al reabrir el mismo paciente', async () => {
    servicio.perfil.mockResolvedValue(perfilBase());
    await store.abrir(PACIENTE_ID);
    await store.abrir(PACIENTE_ID);
    expect(servicio.perfil).toHaveBeenCalledTimes(1);
    expect(store.estado()).toBe('listo');
    expect(store.nombre()).toBe('Ana Pérez');
  });

  it('un id que no es UUID es «no encontrado» sin llamar al API', async () => {
    await store.abrir('no-es-uuid');
    expect(servicio.perfil).not.toHaveBeenCalled();
    expect(store.estado()).toBe('no-encontrado');
  });

  it('404 y 500 se distinguen y usan textos propios', async () => {
    servicio.perfil.mockRejectedValueOnce(errorHttp(404));
    await store.abrir(PACIENTE_ID);
    expect(store.estado()).toBe('no-encontrado');
    expect(store.error()).toContain('No encontramos este paciente');
    store.limpiar();
    servicio.perfil.mockRejectedValueOnce(errorHttp(500));
    await store.abrir(PACIENTE_ID);
    expect(store.estado()).toBe('error');
    expect(store.error()).toBe('No se pudo cargar. Intenta de nuevo.');
  });

  it('un fallo al recargar no destruye el perfil que ya se mostraba', async () => {
    servicio.perfil.mockResolvedValueOnce(perfilBase());
    await store.abrir(PACIENTE_ID);
    servicio.perfil.mockRejectedValueOnce(errorHttp(500));
    expect(await store.recargar()).toBe(false);
    expect(store.estado()).toBe('listo');
    expect(store.perfil()).not.toBeNull();
  });

  it('limpiar descarta los datos del paciente de la memoria', async () => {
    servicio.perfil.mockResolvedValue(perfilBase());
    await store.abrir(PACIENTE_ID);
    store.limpiar();
    expect(store.perfil()).toBeNull();
    expect(store.id()).toBe('');
  });
});
