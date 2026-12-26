import { TestBed } from '@angular/core/testing';
import { CitaPortal } from './portal.models';
import {
  anteriores, celular8Digitos, citaPasadaSinResolver, correoPortalValido, crearEspera, dpiPortalValido, edadEn, esImagenPorFirma, fechaHoraCorta, fechaNacimientoAIso,
  horaPortal, proximas, puedeSubirComprobante, rangoApartar, textoMotivoRechazo, validarArchivoComprobante, vistaEstadoCita,
} from './portal.util';

const AHORA = Date.parse('2026-12-25T16:00:00Z');
const cita = (id: string, inicio: string, estadoPortal: CitaPortal['estadoPortal'], horas = 1): CitaPortal =>
  ({ id, inicio, fin: new Date(Date.parse(inicio) + horas * 3_600_000).toISOString(), doctor: { id: 'd', nombre: 'Dr.' }, estado: 'SOLICITADA', estadoPortal }) as CitaPortal;

describe('portal.util · fechas y horas', () => {
  it('muestra la hora en 12 h con a. m./p. m. en hora de Guatemala', () => {
    expect(horaPortal('2026-12-24T15:00:00Z')).toMatch(/^9:00\s?a\.\s?m\.$/);
    expect(fechaHoraCorta('2026-12-24T15:00:00Z')).toMatch(/^24\/12\/2026, 9:00/);
  });
  it('fecha de nacimiento dd/mm/aaaa: válida, real, no futura', () => {
    expect(fechaNacimientoAIso('05/03/1990', '2026-12-25')).toBe('1990-03-05');
    expect(fechaNacimientoAIso('5-3-1990', '2026-12-25')).toBe('1990-03-05');
    expect(fechaNacimientoAIso('31/02/1990', '2026-12-25')).toBeNull();
    expect(fechaNacimientoAIso('01/01/2030', '2026-12-25')).toBeNull();
    expect(fechaNacimientoAIso('01/01/1850', '2026-12-25')).toBeNull();
    expect(fechaNacimientoAIso('1990-03-05', '2026-12-25')).toBeNull();
  });
  it('edad cumplida', () => {
    expect(edadEn('2008-12-26', '2026-12-25')).toBe(17);
    expect(edadEn('2008-12-25', '2026-12-25')).toBe(18);
  });
  it('rango de apartar: 30 días', () => {
    expect(rangoApartar('2026-12-25')).toEqual({ desde: '2026-12-25', hasta: '2027-01-24' });
  });
});

describe('portal.util · identificadores', () => {
  it('celular: 8 dígitos con espacios, guion o +502', () => {
    expect(celular8Digitos('5555 1234')).toBe('55551234');
    expect(celular8Digitos('+502 5555-1234')).toBe('55551234');
    expect(celular8Digitos('555512')).toBeNull();
    expect(celular8Digitos('abcdefgh')).toBeNull();
  });
  it('DPI de 13 dígitos y correo', () => {
    expect(dpiPortalValido('2345 67890 0101')).toBe(true);
    expect(dpiPortalValido('1234')).toBe(false);
    expect(correoPortalValido('ana@correo.test')).toBe(true);
    expect(correoPortalValido('ana@correo')).toBe(false);
  });
});

describe('portal.util · citas', () => {
  const pasada = cita('p', '2026-12-20T15:00:00Z', 'APARTADA_PAGO_PENDIENTE');
  const futura = cita('f', '2026-12-30T15:00:00Z', 'APARTADA_PAGO_PENDIENTE');

  it('una apartada cuya hora pasó no se marca vencida ni cancelada: «Pendiente de confirmar por la clínica» y sin subir comprobante', () => {
    expect(citaPasadaSinResolver(pasada, AHORA)).toBe(true);
    expect(vistaEstadoCita(pasada, AHORA).texto).toBe('Pendiente de confirmar por la clínica');
    expect(puedeSubirComprobante(pasada, AHORA)).toBe(false);
  });
  it('apartada vigente: pago pendiente y se puede subir comprobante; en revisión no', () => {
    expect(vistaEstadoCita(futura, AHORA).texto).toBe('Apartada — pago pendiente');
    expect(puedeSubirComprobante(futura, AHORA)).toBe(true);
    expect(puedeSubirComprobante(cita('r', '2026-12-30T15:00:00Z', 'APARTADA_EN_REVISION'), AHORA)).toBe(false);
  });
  it('el estado nunca depende solo del color: todo estado tiene texto e icono', () => {
    for (const e of ['APARTADA_PAGO_PENDIENTE', 'APARTADA_EN_REVISION', 'AGENDADA', 'CONFIRMADA', 'ATENDIDA', 'NO_ASISTIO', 'CANCELADA'] as const) {
      const v = vistaEstadoCita(cita('x', '2026-12-30T15:00:00Z', e), AHORA);
      expect(v.texto.length).toBeGreaterThan(0);
      expect(v.icono).toBeTruthy();
    }
  });
  it('próximas (la más cercana primero) y anteriores (la más reciente primero)', () => {
    const lista = [futura, cita('c', '2026-12-28T15:00:00Z', 'CONFIRMADA'), pasada, cita('x', '2026-12-29T15:00:00Z', 'CANCELADA'), cita('a', '2026-12-10T15:00:00Z', 'ATENDIDA')];
    // La apartada pasada sin resolver («Pendiente de confirmar por la clínica») va en Próximas, la más antigua primero.
    expect(proximas(lista, AHORA).map((c) => c.id)).toEqual(['p', 'c', 'f']);
    expect(anteriores(lista, AHORA).map((c) => c.id)).toEqual(['x', 'a']);
  });
  it('motivo de rechazo solo de la lista cerrada', () => {
    expect(textoMotivoRechazo('ILEGIBLE')).toBe('ilegible');
    expect(textoMotivoRechazo('texto libre interno')).toBe('otro motivo');
    expect(textoMotivoRechazo(undefined)).toBe('otro motivo');
  });
});

describe('portal.util · comprobante', () => {
  const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3];
  const JPG = [0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0];
  it('reconoce JPEG y PNG por su firma', () => {
    expect(esImagenPorFirma(new Uint8Array(PNG))).toBe(true);
    expect(esImagenPorFirma(new Uint8Array(JPG))).toBe(true);
    expect(esImagenPorFirma(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0, 0, 0]))).toBe(false);
  });
  it('acepta un PNG real; rechaza tipo declarado erróneo, firma falsa y archivos mayores a 5 MB', async () => {
    expect(await validarArchivoComprobante(new File([new Uint8Array(PNG)], 'a.png', { type: 'image/png' }))).toBe('');
    expect(await validarArchivoComprobante(new File([new Uint8Array(PNG)], 'a.pdf', { type: 'application/pdf' }))).not.toBe('');
    expect(await validarArchivoComprobante(new File([new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])], 'a.png', { type: 'image/png' }))).toBe('Solo se aceptan fotos JPG o PNG.');
    expect(await validarArchivoComprobante(new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'a.png', { type: 'image/png' }))).not.toBe('');
  });
});

describe('portal.util · crearEspera', () => {
  afterEach(() => vi.useRealTimers());
  it('cuenta regresiva por tiempo real y se detiene', () => {
    vi.useFakeTimers();
    const espera = TestBed.runInInjectionContext(() => crearEspera());
    espera.iniciar(3);
    expect(espera.restante()).toBe(3);
    vi.advanceTimersByTime(2000);
    expect(espera.restante()).toBe(1);
    vi.advanceTimersByTime(2000);
    expect(espera.restante()).toBe(0);
  });
});
