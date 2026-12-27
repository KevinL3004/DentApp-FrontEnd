import { avisosVacios } from '../../../testing/portal-admin';
import { seccionesAvisos, textoAnuncio, totalAvisos } from './avisos.util';
import { permisosPortalAdmin } from './portal-admin.util';

const pac = { id: 'p1', nombres: 'Ana', apellidos: 'Pérez' };
const avisos = avisosVacios({
  solicitudesPortal: [{ id: 's1', tipo: 'TITULAR', nombres: 'Luis', apellidos: 'Gómez', creadoEn: '2027-01-05T10:00:00Z', vencida72h: true }],
  comprobantesPorValidar: [{ id: 'c1', citaId: 'ci1', inicio: '2027-01-12T15:00:00Z', paciente: pac, creadoEn: '2027-01-10T10:00:00Z' }],
  citasSinPago: [{ citaId: 'ci2', inicio: '2020-01-01T15:00:00Z', doctorId: 'd1', paciente: pac, comprobantePendiente: false }],
  planesVencidos: [{ planId: 'pl1', vencidoEn: '2027-01-09T10:00:00Z', doctorTratanteId: 'd1', paciente: pac }],
  solicitudesBorrado: [{ id: 'b1', creadoEn: '2027-01-09T10:00:00Z' }],
  reactivacionesPendientes: [{ enlaceId: 'e1', relacion: 'TITULAR', suspendidoEn: '2027-01-09T10:00:00Z', paciente: pac }],
  cambiosDeCredenciales: [{ tipo: 'PASSWORD', creadoEn: '2027-01-09T10:00:00Z', pacientes: [pac] }],
  accesosFallidosRepetidos: [{ bloqueos: 3, ultimoEn: '2027-01-09T10:00:00Z', pacientes: [pac] }],
  actividadInusual: [{ usuarioId: 'u9', nombre: 'Marta', eventos: 2, ultimoEn: '2027-01-09T10:00:00Z' }],
});
const claves = (rol: 'DOCTOR' | 'ASISTENTE_ENCARGADA' | 'ASISTENTE') => seccionesAvisos(avisos, permisosPortalAdmin(rol)).map((s) => s.clave);

describe('seccionesAvisos', () => {
  it('la actividad inusual y los accesos fallidos existen solo para el DOCTOR', () => {
    expect(claves('DOCTOR')).toContain('inusual');
    expect(claves('DOCTOR')).toContain('fallidos');
    expect(claves('ASISTENTE_ENCARGADA')).not.toContain('inusual');
    expect(claves('ASISTENTE_ENCARGADA')).not.toContain('fallidos');
    expect(claves('ASISTENTE')).not.toContain('inusual');
  });

  it('la ASISTENTE no ve las secciones de acceso (borrado, reactivación, cambios) pero sí solicitudes, comprobantes y citas', () => {
    expect(claves('ASISTENTE')).toEqual(['solicitudes', 'comprobantes', 'citas-sin-pago', 'planes']);
    expect(claves('ASISTENTE_ENCARGADA')).toEqual(['solicitudes', 'comprobantes', 'citas-sin-pago', 'planes', 'borrado', 'reactivar', 'credenciales']);
  });

  it('cada fila enlaza a su bandeja o ficha; «Sin atender más de 72 h» y «sigue apartada» van como texto', () => {
    const s = seccionesAvisos(avisos, permisosPortalAdmin('DOCTOR'));
    const por = (c: string) => s.find((x) => x.clave === c)!.items[0];
    expect(por('solicitudes').ruta).toBe('/portal-admin/solicitudes/s1');
    expect(por('solicitudes').alerta).toBe('Sin atender más de 72 h');
    expect(por('comprobantes').ruta).toBe('/portal-admin/comprobantes');
    expect(por('citas-sin-pago').ruta).toBe('/pacientes/p1/citas');
    expect(por('citas-sin-pago').alerta).toBe('Sigue apartada y no se cancela sola');
    expect(por('planes').ruta).toBe('/pacientes/p1/plan');
    expect(por('inusual').texto).toContain('Marta: 2 acciones frenadas');
  });

  it('sin avisos no hay secciones; el total suma todas las filas', () => {
    expect(seccionesAvisos(avisosVacios(), permisosPortalAdmin('DOCTOR'))).toEqual([]);
    expect(totalAvisos(seccionesAvisos(avisos, permisosPortalAdmin('DOCTOR')))).toBe(9);
  });

  it('el anuncio solo habla de altas nuevas', () => {
    expect(textoAnuncio(0, 1)).toBe('1 comprobante nuevo');
    expect(textoAnuncio(2, 1)).toBe('2 solicitudes nuevas y 1 comprobante nuevo');
    expect(textoAnuncio(0, 0)).toBe('');
  });
});
