import { puedeGestionar } from './politica-roles';

describe('puedeGestionar', () => {
  it('el doctor gestiona a todos; la encargada solo asistentes; la asistente nadie', () => {
    for (const r of ['DOCTOR', 'ASISTENTE_ENCARGADA', 'ASISTENTE'] as const) expect(puedeGestionar('DOCTOR', r)).toBe(true);
    expect(puedeGestionar('ASISTENTE_ENCARGADA', 'ASISTENTE')).toBe(true);
    expect(puedeGestionar('ASISTENTE_ENCARGADA', 'DOCTOR')).toBe(false);
    expect(puedeGestionar('ASISTENTE_ENCARGADA', 'ASISTENTE_ENCARGADA')).toBe(false);
    expect(puedeGestionar('ASISTENTE', 'ASISTENTE')).toBe(false);
    expect(puedeGestionar(undefined, 'ASISTENTE')).toBe(false);
  });
});
