import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PortalService } from '../../core/portal/portal.service';
import { PortalSesionService } from '../../core/portal/portal-sesion.service';
import { clic, errorPortal, esperar, sesionFalsa, texto } from '../../../testing/portal';
import { PortalApartar } from './portal-apartar';

const CONFIG = { montoReserva: '100.00', esNuevo: false, montoAnticipo: '200.00', mediosPago: 'Banco Industrial, cuenta 123', telefono: '+50222223333' };
const INICIO = '2026-12-30T15:00:00.000Z';
const dia = (tramos = [{ inicio: INICIO, fin: '2026-12-30T15:30:00.000Z' }]) => [{ fecha: '2026-12-30', tramos }];

describe('PortalApartar', () => {
  let fixture: ComponentFixture<PortalApartar>;
  let servicio: Record<string, ReturnType<typeof vi.fn>>;
  let sesion: ReturnType<typeof sesionFalsa>;

  beforeEach(async () => {
    servicio = {
      configuracion: vi.fn().mockResolvedValue(CONFIG),
      doctores: vi.fn().mockResolvedValue([{ id: 'd1', nombre: 'Dra. Ana' }]),
      espacios: vi.fn().mockResolvedValue(dia()),
      apartar: vi.fn(),
    };
    TestBed.configureTestingModule({
      imports: [PortalApartar],
      providers: [provideRouter([]), { provide: PortalSesionService, useValue: (sesion = sesionFalsa()) }, { provide: PortalService, useValue: servicio }],
    });
    fixture = TestBed.createComponent(PortalApartar);
    fixture.detectChanges();
    await esperar(fixture);
  });

  async function hastaConfirmar(): Promise<void> {
    clic(fixture, 'Siguiente');
    await esperar(fixture);
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('button.tramo')!.click();
    fixture.detectChanges();
    clic(fixture, 'Siguiente');
    await esperar(fixture, 1);
  }

  it('avanza en 3 pasos y explica que la cita queda apartada, no confirmada, con el monto de la reserva', async () => {
    expect(texto(fixture)).toContain('Paso 1 de 3');
    await hastaConfirmar();
    expect(texto(fixture)).toContain('Paso 3 de 3');
    expect(texto(fixture)).toContain('apartada, no confirmada');
    expect(texto(fixture)).toContain('Q 100.00');
    expect(texto(fixture)).toContain('Banco Industrial');
  });

  it('un reintento tras un fallo reutiliza el mismo opId e id (no duplica la cita) y no manda estado', async () => {
    servicio['apartar'].mockRejectedValueOnce(errorPortal(503)).mockResolvedValueOnce({ cita: { id: 'c1' }, cargo: { id: 'x' } });
    await hastaConfirmar();
    clic(fixture, 'Apartar cita');
    await esperar(fixture);
    expect(texto(fixture)).toContain('No se pudo cargar');
    clic(fixture, 'Apartar cita');
    await esperar(fixture);
    const [a, b] = servicio['apartar'].mock.calls.map((c) => c[1]);
    expect(a.opId).toBe(b.opId);
    expect(a.id).toBe(b.id);
    expect(a.inicio).toBe(INICIO);
    expect(a).not.toHaveProperty('estado');
    expect(texto(fixture)).toContain('Tu cita quedó apartada');
    expect(texto(fixture)).toContain('Subir comprobante ahora');
  });

  it('HORARIO_NO_DISPONIBLE: vuelve a elegir la hora, recarga los espacios y usa una intención nueva', async () => {
    servicio['apartar'].mockRejectedValueOnce(errorPortal(409, 'HORARIO_NO_DISPONIBLE')).mockResolvedValueOnce({ cita: { id: 'c1' }, cargo: null });
    await hastaConfirmar();
    const llamadasEspacios = servicio['espacios'].mock.calls.length;
    clic(fixture, 'Apartar cita');
    await esperar(fixture);
    expect(texto(fixture)).toContain('Paso 2 de 3');
    expect(servicio['espacios'].mock.calls.length).toBe(llamadasEspacios + 1);
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('button.tramo')!.click();
    fixture.detectChanges();
    clic(fixture, 'Siguiente');
    await esperar(fixture, 1);
    clic(fixture, 'Apartar cita');
    await esperar(fixture);
    const [a, b] = servicio['apartar'].mock.calls.map((c) => c[1]);
    expect(a.opId).not.toBe(b.opId);
    expect(texto(fixture)).toContain('Tu cita quedó apartada');
  });

  it('sin horarios libres: estado vacío con «Llamar»', async () => {
    servicio['espacios'].mockResolvedValue([]);
    clic(fixture, 'Siguiente');
    await esperar(fixture);
    expect(texto(fixture)).toContain('No hay horarios libres');
    expect(texto(fixture)).toContain('Llamar');
  });

  it('no avanza sin elegir una hora', async () => {
    clic(fixture, 'Siguiente');
    await esperar(fixture);
    clic(fixture, 'Siguiente');
    await esperar(fixture, 1);
    expect(texto(fixture)).toContain('Elige una hora para continuar.');
    expect(texto(fixture)).toContain('Paso 2 de 3');
  });

  it('429: conserva el opId, deshabilita el botón 30 s y al reintentar manda el mismo opId e id', async () => {
    servicio['apartar'].mockRejectedValueOnce(errorPortal(429)).mockResolvedValueOnce({ cita: { id: 'c1' }, cargo: null });
    await hastaConfirmar();
    clic(fixture, 'Apartar cita');
    await esperar(fixture);
    const boton = [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button')].find((b) => /Espera/.test(b.textContent ?? ''))!;
    expect(boton.textContent).toContain('Espera 30 s');
    expect(boton.disabled).toBe(true);
    (fixture.componentInstance as unknown as { espera: { detener(): void } }).espera.detener(); // pasan los 30 s
    fixture.detectChanges();
    clic(fixture, 'Apartar cita');
    await esperar(fixture);
    const [a, b] = servicio['apartar'].mock.calls.map((c) => c[1]);
    expect(a.opId).toBe(b.opId);
    expect(a.id).toBe(b.id);
  });

  it('409 LIMITE_CITAS: texto del catálogo, se queda en el paso 3 y un nuevo intento usa otro opId', async () => {
    servicio['apartar'].mockRejectedValueOnce(errorPortal(409, 'LIMITE_CITAS')).mockResolvedValueOnce({ cita: { id: 'c1' }, cargo: null });
    await hastaConfirmar();
    clic(fixture, 'Apartar cita');
    await esperar(fixture);
    expect(texto(fixture)).toContain('Ya tienes el máximo de citas apartadas. Llama a la clínica.');
    expect(texto(fixture)).toContain('Paso 3 de 3');
    clic(fixture, 'Apartar cita');
    await esperar(fixture);
    const [a, b] = servicio['apartar'].mock.calls.map((c) => c[1]);
    expect(a.opId).not.toBe(b.opId);
  });

  it('422: «Revisa los campos marcados.» sin cerrar el paso y sin repetir el opId', async () => {
    servicio['apartar'].mockRejectedValueOnce(errorPortal(422, 'VALIDACION')).mockResolvedValueOnce({ cita: { id: 'c1' }, cargo: null });
    await hastaConfirmar();
    clic(fixture, 'Apartar cita');
    await esperar(fixture);
    expect(texto(fixture)).toContain('Revisa los campos marcados.');
    expect(texto(fixture)).toContain('Paso 3 de 3');
    clic(fixture, 'Apartar cita');
    await esperar(fixture);
    const [a, b] = servicio['apartar'].mock.calls.map((c) => c[1]);
    expect(a.opId).not.toBe(b.opId);
  });

  it('respuesta fuera de orden al cambiar de clínica: solo vale la última carga inicial', async () => {
    let terminarVieja!: (v: unknown) => void;
    servicio['doctores'].mockImplementationOnce(() => new Promise((r) => (terminarVieja = r))).mockResolvedValueOnce([{ id: 'd2', nombre: 'Dra. Nueva' }]);
    sesion.enlaceId.set('e2');
    fixture.detectChanges();
    await esperar(fixture, 1);
    sesion.enlaceId.set('e3');
    fixture.detectChanges();
    await esperar(fixture);
    terminarVieja([{ id: 'd1', nombre: 'Dr. Viejo' }]);
    await esperar(fixture);
    expect(texto(fixture)).toContain('Dra. Nueva');
    expect(texto(fixture)).not.toContain('Dr. Viejo');
  });

  it('respuesta de espacios fuera de orden: no pisa a la última búsqueda', async () => {
    let terminarVieja!: (v: unknown) => void;
    servicio['espacios'].mockReset();
    servicio['espacios'].mockImplementationOnce(() => new Promise((r) => (terminarVieja = r))).mockResolvedValueOnce([{ fecha: '2026-12-31', tramos: [{ inicio: '2026-12-31T16:00:00.000Z', fin: '2026-12-31T16:30:00.000Z' }] }]);
    clic(fixture, 'Siguiente'); // búsqueda 1 (lenta)
    await esperar(fixture, 1);
    clic(fixture, 'Atrás');
    fixture.detectChanges();
    clic(fixture, 'Siguiente'); // búsqueda 2 (rápida)
    await esperar(fixture);
    terminarVieja([{ fecha: '2026-12-30', tramos: [{ inicio: INICIO, fin: '2026-12-30T15:30:00.000Z' }] }]);
    await esperar(fixture);
    const horas = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button.tramo')].map((b) => b.textContent?.trim());
    expect(horas).toHaveLength(1);
    expect(horas[0]).toMatch(/^10:00/);
  });
});
