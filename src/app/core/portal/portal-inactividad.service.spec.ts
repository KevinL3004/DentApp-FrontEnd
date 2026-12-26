import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { AVISO_PORTAL_MS, CUENTA_REGRESIVA_PORTAL_S, PortalInactividadService } from './portal-inactividad.service';
import { PortalSesionService } from './portal-sesion.service';

describe('PortalInactividadService', () => {
  const autenticado = signal(true);
  const actividadRemota = signal(0);
  const sesion = {
    autenticado,
    actividadRemota,
    msDesdeUltimaLlamada: vi.fn(() => 0),
    registrarLlamada: vi.fn(),
    latido: vi.fn().mockResolvedValue(undefined),
    difundirActividad: vi.fn(),
    cerrarSesion: vi.fn().mockResolvedValue(undefined),
  };
  let servicio: PortalInactividadService;

  beforeEach(() => {
    vi.useFakeTimers();
    autenticado.set(true);
    Object.values(sesion).forEach((f) => typeof f === 'function' && 'mockClear' in f && f.mockClear());
    sesion.msDesdeUltimaLlamada.mockReturnValue(0);
    TestBed.configureTestingModule({ providers: [{ provide: PortalSesionService, useValue: sesion }] });
    servicio = TestBed.inject(PortalInactividadService);
    TestBed.flushEffects();
  });
  afterEach(() => {
    autenticado.set(false);
    TestBed.flushEffects();
    vi.useRealTimers();
  });

  it('a los 28 min sin actividad muestra el aviso con 120 s', () => {
    vi.advanceTimersByTime(AVISO_PORTAL_MS - 1000);
    expect(servicio.avisoVisible()).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(servicio.avisoVisible()).toBe(true);
    expect(servicio.segundosRestantes()).toBe(CUENTA_REGRESIVA_PORTAL_S);
  });

  it('a los 30 min cierra la sesión marcándola como expirada', () => {
    vi.advanceTimersByTime(AVISO_PORTAL_MS + CUENTA_REGRESIVA_PORTAL_S * 1000);
    expect(sesion.cerrarSesion).toHaveBeenCalledWith(false, true);
    expect(servicio.avisoVisible()).toBe(false);
  });

  it('la actividad reinicia el reloj de los 28 min', () => {
    vi.advanceTimersByTime(AVISO_PORTAL_MS - 1000);
    document.dispatchEvent(new Event('keydown'));
    vi.advanceTimersByTime(AVISO_PORTAL_MS - 1000);
    expect(servicio.avisoVisible()).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(servicio.avisoVisible()).toBe(true);
  });

  it('latido: solo si pasaron 5 min desde la última llamada; si no, solo se difunde la actividad', () => {
    sesion.msDesdeUltimaLlamada.mockReturnValue(60_000);
    document.dispatchEvent(new Event('pointerdown'));
    expect(sesion.latido).not.toHaveBeenCalled();
    sesion.msDesdeUltimaLlamada.mockReturnValue(5 * 60_000);
    document.dispatchEvent(new Event('pointerdown'));
    expect(sesion.latido).toHaveBeenCalledTimes(1);
    expect(sesion.registrarLlamada).toHaveBeenCalled();
    expect(sesion.difundirActividad).toHaveBeenCalled();
  });

  it('«Seguir» manda un latido, cierra el aviso y reinicia el reloj', async () => {
    vi.advanceTimersByTime(AVISO_PORTAL_MS);
    expect(servicio.avisoVisible()).toBe(true);
    await servicio.seguirConectado();
    expect(sesion.latido).toHaveBeenCalledTimes(1);
    expect(servicio.avisoVisible()).toBe(false);
    vi.advanceTimersByTime(AVISO_PORTAL_MS - 1000);
    expect(servicio.avisoVisible()).toBe(false);
  });

  it('con actividad en otra pestaña se cierra el aviso y se reinicia', () => {
    vi.advanceTimersByTime(AVISO_PORTAL_MS);
    expect(servicio.avisoVisible()).toBe(true);
    actividadRemota.update((n) => n + 1);
    TestBed.flushEffects();
    expect(servicio.avisoVisible()).toBe(false);
  });

  it('al cerrar sesión se detiene todo: no queda aviso ni temporizador', () => {
    autenticado.set(false);
    TestBed.flushEffects();
    vi.advanceTimersByTime(AVISO_PORTAL_MS * 2);
    expect(servicio.avisoVisible()).toBe(false);
    expect(sesion.cerrarSesion).not.toHaveBeenCalled();
  });
});
