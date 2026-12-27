import { ComponentFixture } from '@angular/core/testing';
import { Avisos, ComprobantePendiente, ConfiguracionPortal, SolicitudCuenta, SugerenciaFicha } from '../app/core/portal-admin/portal-admin.models';

export const SOLICITUD_ID = '3c9d1f0e-2b7a-4a5e-9d6f-1a2b3c4d5e6f';

export const sugerencia = (extra: Partial<SugerenciaFicha> = {}): SugerenciaFicha => ({
  pacienteId: 'p-ficha-1',
  ficha: { nombres: 'Ana María', apellidos: 'Pérez', fechaNacimiento: '1990-05-01', dpiFinal: '0101', telefonoParcial: '****1234' },
  coincidePor: 'DPI',
  coincideFechaNacimiento: true,
  ...extra,
});

export const solicitud = (extra: Partial<SolicitudCuenta> = {}): SolicitudCuenta => ({
  id: SOLICITUD_ID,
  version: 2,
  tipo: 'TITULAR',
  estado: 'PENDIENTE',
  declarado: { nombres: 'Ana María', apellidos: 'Pérez', fechaNacimiento: '1990-05-01', dpiFinal: '0101', celularParcial: '****1234' },
  identificadorEnUso: false,
  creadoEn: new Date().toISOString(),
  sugerencias: [sugerencia()],
  ...extra,
});

export const comprobante = (extra: Partial<ComprobantePendiente> = {}): ComprobantePendiente => ({
  id: 'cmp-1',
  version: 3,
  estado: 'PENDIENTE',
  cita: { id: 'cita-1', inicio: '2027-01-12T15:00:00.000Z', doctorId: 'd1' },
  paciente: { id: 'pac-1', nombres: 'Luis', apellidos: 'Gómez' },
  monto: '200.00',
  pagadoEn: '2027-01-10T18:00:00.000Z',
  medio: 'TRANSFERENCIA',
  referencia: 'REF-123',
  archivoId: 'arch-1',
  rechazoMotivo: null,
  creadoEn: '2027-01-10T19:00:00.000Z',
  ...extra,
});

export const configuracion = (extra: Partial<ConfiguracionPortal> = {}): ConfiguracionPortal => ({
  portalActivo: true,
  portalSlug: 'sonrisa',
  portalMediosPago: 'Banrural 123-4\nBI 987-6',
  portalTelefono: '+50222223333',
  montoReserva: '200.00',
  portalAnticipacionMinHoras: 2,
  version: 5,
  ...extra,
});

export const avisosVacios = (extra: Partial<Avisos> = {}): Avisos => ({
  generadoEn: '2027-01-10T20:00:00.000Z',
  solicitudesPortal: [],
  comprobantesPorValidar: [],
  citasSinPago: [],
  planesVencidos: [],
  solicitudesBorrado: [],
  reactivacionesPendientes: [],
  cambiosDeCredenciales: [],
  accesosFallidosRepetidos: [],
  actividadInusual: [],
  ...extra,
});

/** Deja correr promesas pendientes y repinta (sin temporizadores falsos: `whenStable` se cuelga con ellos). */
export async function asentar(f: Pick<ComponentFixture<unknown>, 'whenStable' | 'detectChanges'>, veces = 3): Promise<void> {
  for (let i = 0; i < veces; i++) {
    await f.whenStable();
    await new Promise((r) => setTimeout(r));
    f.detectChanges();
  }
}

export const textoDe = (el: Element): string => (el.textContent ?? '').replace(/\s+/g, ' ');
export const boton = (el: Element, texto: string): HTMLButtonElement | undefined =>
  [...el.querySelectorAll<HTMLButtonElement>('button, a')].find((b) => (b.textContent ?? '').replace(/\s+/g, ' ').trim().startsWith(texto));
