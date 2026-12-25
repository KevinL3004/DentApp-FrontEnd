import { LineaPlan, Plan } from '../app/core/pacientes/plan.models';

export const linea = (extra: Partial<LineaPlan> = {}): LineaPlan => ({
  id: 'l1', catalogoId: 'c1', nombre: 'Resina oclusal', piezas: [16], fechaProgramada: null, precio: '350.00', descuento: '50.00', montoCobrar: '300.00',
  precioMotivo: 'Convenio', estado: 'PENDIENTE', realizadaEn: null, realizadaPorId: null, quitadaMotivo: null, orden: 1, cargoId: null, version: 1, ...extra,
});

export const plan = (extra: Partial<Plan> = {}): Plan => ({
  id: 'p1', pacienteId: 'pac', estado: 'PROPUESTO', version: 2, doctorTratante: { id: 'd1', nombre: 'Dr. Ruiz', colegiado: '123' },
  creadoEn: '2026-12-01T10:00:00.000Z', aceptadoEn: null, aceptadoMedio: null, vencidoEn: null, reactivadoEn: null, venceEn: '2027-06-01T10:00:00.000Z',
  lineas: [linea()], totales: { total: '350.00', descuento: '50.00', realizado: '0.00', pendientePorRealizar: '300.00', pagado: '0.00', saldo: '0.00' }, ...extra,
});
