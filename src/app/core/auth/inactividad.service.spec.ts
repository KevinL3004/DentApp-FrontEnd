import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from './auth.service';
import { AVISO_MS, CUENTA_REGRESIVA_S, InactividadService } from './inactividad.service';

describe('InactividadService', () => {
  const autenticado = signal(false);
  let llamadaHaceMs = 0;
  const remota = signal(0);
  const auth = {
    autenticado,
    actividadRemota: remota,
    difundirActividad: vi.fn(),
    latido: vi.fn(() => Promise.resolve()),
    registrarLlamada: vi.fn(() => (llamadaHaceMs = 0)),
    msDesdeUltimaLlamada: vi.fn(() => llamadaHaceMs),
    cerrarSesion: vi.fn(() => Promise.resolve()),
  };
  let servicio: InactividadService;

  beforeEach(() => {
    vi.useFakeTimers();
    autenticado.set(false);
    llamadaHaceMs = 0;
    Object.values(auth).forEach((f) => typeof f === 'function' && 'mockClear' in f && f.mockClear());
    TestBed.configureTestingModule({ providers: [{ provide: AuthService, useValue: auth }] });
    servicio = TestBed.inject(InactividadService);
    autenticado.set(true);
    TestBed.tick();
  });
  afterEach(() => {
    autenticado.set(false);
    TestBed.tick();
    vi.useRealTimers();
  });

  it('a los 28 minutos sin actividad muestra el aviso con 2 minutos de cuenta regresiva', () => {
    vi.advanceTimersByTime(AVISO_MS - 1000);
    expect(servicio.avisoVisible()).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(servicio.avisoVisible()).toBe(true);
    expect(servicio.segundosRestantes()).toBe(CUENTA_REGRESIVA_S);
    vi.advanceTimersByTime(30_000);
    expect(servicio.segundosRestantes()).toBe(CUENTA_REGRESIVA_S - 30);
  });

  it('la actividad del usuario reinicia el reloj', () => {
    vi.advanceTimersByTime(AVISO_MS - 1000);
    document.dispatchEvent(new Event('keydown'));
    vi.advanceTimersByTime(AVISO_MS - 1000);
    expect(servicio.avisoVisible()).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(servicio.avisoVisible()).toBe(true);
  });

  it('envía un latido como máximo cada 5 minutos de actividad', () => {
    llamadaHaceMs = 60_000;
    document.dispatchEvent(new Event('pointerdown'));
    expect(auth.latido).not.toHaveBeenCalled();
    llamadaHaceMs = 5 * 60_000;
    document.dispatchEvent(new Event('pointerdown'));
    expect(auth.latido).toHaveBeenCalledTimes(1);
  });

  it('la actividad se difunde a las demás pestañas', () => {
    document.dispatchEvent(new Event('keydown'));
    expect(auth.difundirActividad).toHaveBeenCalled();
  });

  it('actividad en otra pestaña reinicia el reloj y cierra el aviso propio', () => {
    vi.advanceTimersByTime(AVISO_MS - 1000);
    remota.update((n) => n + 1);
    TestBed.tick();
    vi.advanceTimersByTime(AVISO_MS - 1000);
    expect(servicio.avisoVisible()).toBe(false);
    vi.advanceTimersByTime(1000); // sin más actividad vuelve a avisar
    expect(servicio.avisoVisible()).toBe(true);
    remota.update((n) => n + 1);
    TestBed.tick();
    expect(servicio.avisoVisible()).toBe(false);
  });

  it('la cuenta regresiva usa tiempo real: tras una pausa larga recalcula al volver a la pestaña', () => {
    vi.advanceTimersByTime(AVISO_MS);
    expect(servicio.avisoVisible()).toBe(true);
    // la pestaña estuvo oculta: el reloj avanzó 90 s sin que corrieran los ticks
    vi.setSystemTime(Date.now() + 90_000);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(servicio.segundosRestantes()).toBe(30);
    vi.setSystemTime(Date.now() + 40_000);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(auth.cerrarSesion).toHaveBeenCalledWith(false, true);
  });

  it('al llegar a cero cierra la sesión por inactividad', () => {
    vi.advanceTimersByTime(AVISO_MS + CUENTA_REGRESIVA_S * 1000);
    expect(auth.cerrarSesion).toHaveBeenCalledWith(false, true);
    expect(servicio.avisoVisible()).toBe(false);
  });

  it('"Seguir conectado" hace una llamada ligera, cierra el aviso y reinicia el reloj', async () => {
    vi.advanceTimersByTime(AVISO_MS);
    expect(servicio.avisoVisible()).toBe(true);
    await servicio.seguirConectado();
    expect(auth.latido).toHaveBeenCalled();
    expect(servicio.avisoVisible()).toBe(false);
    vi.advanceTimersByTime(AVISO_MS - 1000);
    expect(servicio.avisoVisible()).toBe(false);
  });

  it('al cerrar sesión se detiene todo', () => {
    autenticado.set(false);
    TestBed.tick();
    vi.advanceTimersByTime(AVISO_MS * 2);
    expect(servicio.avisoVisible()).toBe(false);
  });
});
