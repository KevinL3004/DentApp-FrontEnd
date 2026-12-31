import { ResumenInicio } from '../app/core/inicio/inicio.models';

/** Resumen de ejemplo (DOCTOR, con finanzas). `finanzas: undefined` simula a la ASISTENTE. */
export function resumenBase(extra: Partial<ResumenInicio> = {}): ResumenInicio {
  return {
    generadoEn: '2026-12-30T14:14:00.000Z',
    usuario: { nombre: 'Dra. Ana López', rol: 'DOCTOR' },
    clinica: { nombre: 'Clínica Sonrisas' },
    hoy: {
      fecha: '2026-12-30',
      citasTotal: 13,
      citasPendientes: 10,
      citasAtendidas: 1,
      citasNoAsistio: 1,
      citasCanceladas: 1,
      proximasCitas: [
        { id: 'c1', inicio: '2026-12-30T15:45:00.000Z', hora: '09:45', pacienteNombre: 'Lucía Gómez', motivo: 'Limpieza', estado: 'CONFIRMADA', sillon: 'Sillón 1', doctorNombre: 'Dra. Ana López' },
        { id: 'c2', inicio: '2026-12-30T20:30:00.000Z', hora: '14:30', pacienteNombre: 'Mario Pérez', motivo: null, estado: 'SOLICITADA', sillon: null, doctorNombre: 'Dr. Luis Ruiz' },
      ],
    },
    pendientes: { comprobantesPorRevisar: 1, solicitudesAccesoPortal: 0, citasPorAceptar: 2 },
    finanzas: { cobradoHoy: '100.00', cobradoMes: '1250.50', saldoPendienteTotal: '230.00', moneda: 'GTQ' },
    pacientes: { nuevosMes: 2, totalActivos: 6 },
    semana: [
      ['2026-12-30', 12],
      ['2026-12-31', 1],
      ['2027-01-01', 0],
      ['2027-01-02', 3],
      ['2027-01-03', 0],
      ['2027-01-04', 0],
      ['2027-01-05', 5],
    ].map(([fecha, citas]) => ({ fecha: fecha as string, citas: citas as number })),
    ...extra,
  };
}
