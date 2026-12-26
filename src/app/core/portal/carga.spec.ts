import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { crearCarga } from './carga';

const err = (status: number, headers?: Headers) => new HttpErrorResponse({ status, error: {}, headers: headers as never });

describe('crearCarga', () => {
  afterEach(() => vi.useRealTimers());

  it('cargando → listo con datos', async () => {
    const c = TestBed.runInInjectionContext(() => crearCarga(async () => ({ a: 1 })));
    expect(c.estado()).toBe('cargando');
    expect(await c.cargar()).toBe(true);
    expect(c.estado()).toBe('listo');
    expect(c.datos()).toEqual({ a: 1 });
  });

  it('error: mensaje por código, 404 uniforme como «no encontrado»', async () => {
    const c = TestBed.runInInjectionContext(() => crearCarga(async () => Promise.reject(err(404))));
    await c.cargar();
    expect(c.estado()).toBe('error');
    expect(c.noEncontrado()).toBe(true);
    expect(c.mensaje()).toContain('No encontramos');
  });

  it('429 sin Retry-After: espera de 30 s', async () => {
    vi.useFakeTimers();
    const c = TestBed.runInInjectionContext(() => crearCarga(async () => Promise.reject(err(429))));
    await c.cargar();
    expect(c.estado()).toBe('error');
    expect(c.espera.restante()).toBe(30);
    vi.advanceTimersByTime(31_000);
    expect(c.espera.restante()).toBe(0);
  });

  it('descarta respuestas fuera de orden: solo vale la última petición', async () => {
    let soltarPrimera!: (v: string) => void;
    let n = 0;
    const c = TestBed.runInInjectionContext(() =>
      crearCarga(() => (++n === 1 ? new Promise<string>((r) => (soltarPrimera = r)) : Promise.resolve('segunda'))),
    );
    const primera = c.cargar();
    await c.cargar();
    soltarPrimera('primera');
    await primera;
    expect(c.datos()).toBe('segunda');
  });

  it('una recarga silenciosa fallida no tumba la pantalla ya cargada', async () => {
    let falla = false;
    const c = TestBed.runInInjectionContext(() => crearCarga(async () => (falla ? Promise.reject(err(503)) : 'ok')));
    await c.cargar();
    falla = true;
    expect(await c.cargar(true)).toBe(false);
    expect(c.estado()).toBe('listo');
    expect(c.datos()).toBe('ok');
  });
});
