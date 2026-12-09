import { diasEntre, fechaConDia, hoyLocal, instanteLocal, partesLocales, sumarDias } from './fechas';

describe('fechas de la agenda (zona America/Guatemala, UTC-6)', () => {
  it('convierte fecha y minutos locales a instante UTC y de vuelta', () => {
    expect(instanteLocal('2026-12-10', 15 * 60)).toBe('2026-12-10T21:00:00.000Z');
    expect(instanteLocal('2026-12-24', 0)).toBe('2026-12-24T06:00:00.000Z');
    expect(partesLocales('2026-12-10T21:00:00.000Z')).toEqual({ fecha: '2026-12-10', minutos: 900 });
    expect(partesLocales('2026-12-11T05:59:00.000Z')).toEqual({ fecha: '2026-12-10', minutos: 1439 });
  });

  it('suma días, cuenta días y nombra el día de la semana', () => {
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01');
    expect(sumarDias('2026-03-01', -1)).toBe('2026-02-28');
    expect(diasEntre('2026-12-01', '2027-01-05')).toBe(35);
    expect(fechaConDia('2026-12-10')).toBe('jueves 10/12/2026');
  });

  it('hoy se calcula en la zona de la clínica, no en la del navegador', () => {
    expect(hoyLocal(new Date('2026-12-11T05:30:00Z'))).toBe('2026-12-10');
    expect(hoyLocal(new Date('2026-12-11T06:00:00Z'))).toBe('2026-12-11');
  });
});
