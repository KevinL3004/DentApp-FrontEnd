import { signal } from '@angular/core';
import { AgendaConfigStore } from '../../../core/agenda/agenda-config.store';
import { AgendaService } from '../../../core/agenda/agenda.service';
import { ConfiguracionAgenda } from '../../../core/agenda/agenda.models';

export const dias = (extra: object = {}) => [
  ...[1, 2, 3, 4, 5].map((dia) => ({ dia, abierto: true, apertura: 480, cierre: 1020, pausaInicio: 720, pausaFin: 780, ...extra })),
  { dia: 6, abierto: false },
  { dia: 7, abierto: false },
];

export const configBase = (): ConfiguracionAgenda => ({
  clinica: { zonaHoraria: 'America/Guatemala', montoAnticipo: '200.00', montoCancelacion: '100.00', horarioProvisional: true, version: 4 },
  horarioClinica: { dias: dias(), version: 7 },
  horariosDoctor: [],
  sillones: [{ id: 's1', nombre: 'Sillón 1', activo: true, version: 2 }],
  catalogos: {
    ORIGEN_PACIENTE: [
      { id: 'o3', codigo: 'OTRO', nombre: 'Otro', orden: 90, activo: true, pideTexto: true, version: 1 },
      { id: 'o1', codigo: 'FACEBOOK', nombre: 'Facebook', orden: 10, activo: true, pideTexto: false, version: 3 },
      { id: 'o2', codigo: 'TIKTOK', nombre: 'TikTok', orden: 20, activo: false, pideTexto: false, version: 1 },
    ],
    MOTIVO_CANCELACION: [{ id: 'm1', codigo: 'OTRO', nombre: 'Otro', orden: 90, activo: true, pideTexto: true, version: 1 }],
  },
  doctores: [{ id: 'd1', nombre: 'Dra. Ana', activo: true }, { id: 'd2', nombre: 'Dr. Baja', activo: false }],
});

/** Store falso: la configuración es una señal y `recargar` no hace nada. */
export function storeFalso(config = configBase()) {
  const c = signal<ConfiguracionAgenda | null>(config);
  return { config: c, estado: signal('listo'), recargar: vi.fn().mockResolvedValue(true), cargar: vi.fn(), limpiar: vi.fn() };
}

export const proveedores = (store: ReturnType<typeof storeFalso>, servicio: Partial<Record<keyof AgendaService, unknown>>) => [
  { provide: AgendaConfigStore, useValue: store },
  { provide: AgendaService, useValue: servicio },
];
