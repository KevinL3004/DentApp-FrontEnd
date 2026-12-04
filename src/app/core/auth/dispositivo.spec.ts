import { obtenerDispositivoId, reiniciarDispositivoIdEnMemoria } from './dispositivo';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('obtenerDispositivoId', () => {
  beforeEach(() => {
    localStorage.clear();
    reiniciarDispositivoIdEnMemoria();
  });
  afterEach(() => vi.restoreAllMocks());

  it('genera un UUID y lo reutiliza', () => {
    const a = obtenerDispositivoId();
    expect(a).toMatch(UUID);
    expect(localStorage.getItem('dentapp.dispositivoId')).toBe(a);
    expect(obtenerDispositivoId()).toBe(a);
  });

  it('descarta un valor guardado que no es UUID', () => {
    localStorage.setItem('dentapp.dispositivoId', 'no-es-uuid');
    expect(obtenerDispositivoId()).toMatch(UUID);
  });

  it('sigue funcionando si localStorage lanza (queda en memoria)', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    const a = obtenerDispositivoId();
    expect(a).toMatch(UUID);
    expect(obtenerDispositivoId()).toBe(a);
  });
});
