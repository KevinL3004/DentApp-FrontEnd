import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PortalService } from '../../core/portal/portal.service';
import { PortalSesionService } from '../../core/portal/portal-sesion.service';
import { clic, errorPortal, esperar, sesionFalsa, texto } from '../../../testing/portal';
import { PortalCitas } from './portal-citas';

const dia = 86_400_000;
const cita = (id: string, desdeAhoraDias: number, estadoPortal: string, extra: object = {}) => ({
  id, inicio: new Date(Date.now() + desdeAhoraDias * dia).toISOString(), fin: new Date(Date.now() + desdeAhoraDias * dia + 3_600_000).toISOString(),
  doctor: { id: 'd', nombre: 'Dra. Ana' }, estado: 'SOLICITADA', estadoPortal, ...extra,
});

describe('PortalCitas', () => {
  const servicio = { citas: vi.fn() };
  let fixture: ComponentFixture<PortalCitas>;

  async function crear(citas: unknown[] | { falla: unknown }) {
    servicio.citas.mockReset();
    if (!Array.isArray(citas)) servicio.citas.mockRejectedValue(citas.falla);
    else servicio.citas.mockResolvedValue(citas);
    TestBed.configureTestingModule({ imports: [PortalCitas], providers: [provideRouter([]), { provide: PortalSesionService, useValue: sesionFalsa() }, { provide: PortalService, useValue: servicio }] });
    fixture = TestBed.createComponent(PortalCitas);
    fixture.detectChanges();
    await esperar(fixture);
  }

  it('sin citas: estado vacío con «Apartar una cita»', async () => {
    await crear([]);
    expect(texto(fixture)).toContain('Todavía no tienes citas.');
    expect(texto(fixture)).toContain('Apartar una cita');
  });

  it('apartada con pago pendiente: estado en texto, monto que falta y botón para subir comprobante', async () => {
    await crear([cita('c1', 3, 'APARTADA_PAGO_PENDIENTE', { cobroPendiente: { id: 'p', tipo: 'RESERVA', monto: '100.00', estado: 'PENDIENTE' } })]);
    expect(texto(fixture)).toContain('Apartada — pago pendiente');
    expect(texto(fixture)).toContain('Falta pagar: Q 100.00');
    expect(texto(fixture)).toContain('Subir comprobante');
  });

  it('comprobante rechazado: muestra la categoría del motivo y ofrece subir otro', async () => {
    await crear([cita('c1', 3, 'APARTADA_PAGO_PENDIENTE', { comprobante: { estado: 'RECHAZADO', motivoRechazo: 'ILEGIBLE' } })]);
    expect(texto(fixture)).toContain('Tu comprobante no fue aceptado: ilegible. Sube otro.');
    expect(texto(fixture)).toContain('Subir otro comprobante');
  });

  it('en revisión: avisa que la clínica revisa y no deja subir otro comprobante', async () => {
    await crear([cita('c1', 3, 'APARTADA_EN_REVISION')]);
    expect(texto(fixture)).toContain('La clínica está revisando tu comprobante.');
    expect(texto(fixture)).not.toContain('Subir comprobante');
  });

  it('una apartada cuya hora ya pasó nunca se marca cancelada ni vencida: «Pendiente de confirmar por la clínica» y no se puede subir comprobante', async () => {
    await crear([cita('c1', -2, 'APARTADA_PAGO_PENDIENTE')]);
    clic(fixture, 'Anteriores');
    await esperar(fixture);
    expect(texto(fixture)).toContain('Pendiente de confirmar por la clínica');
    expect(texto(fixture)).toContain('Tu cita sigue apartada. La clínica te contactará.');
    expect(texto(fixture)).not.toMatch(/Cancelada|vencid/i);
    expect(texto(fixture)).not.toContain('Subir comprobante');
  });

  it('error de red: muestra el texto y permite reintentar', async () => {
    await crear({ falla: errorPortal(0) });
    expect(texto(fixture)).toContain('Necesitas conexión a internet');
    expect(texto(fixture)).toContain('Reintentar');
  });

  it('404 uniforme: «no encontrado» sin botón de reintento, con salida al inicio', async () => {
    await crear({ falla: errorPortal(404) });
    expect(texto(fixture)).toContain('No encontramos esta información');
    expect(texto(fixture)).not.toContain('Reintentar');
    expect(texto(fixture)).toContain('Volver al inicio');
  });
});
