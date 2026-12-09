import { Bloqueo } from './agenda.models';
import { TEXTO_FECHA_LEJANA, ValoresBloqueo, construirBloqueo, esTodoElDia, rangoConsulta, valoresDe } from './bloqueo';

const base: ValoresBloqueo = {
  alcance: 'CLINICA', doctorId: null, tipo: 'FERIADO', detalle: '', todoDia: true,
  desde: '2026-12-24', horaDesde: null, hasta: '2026-12-25', horaHasta: null,
};

describe('bloqueo (AG-78)', () => {
  it('todo el día: «Hasta» es el último día incluido; fin = medianoche del día siguiente (hora de Guatemala)', () => {
    const { datos, errores } = construirBloqueo(base);
    expect(errores).toEqual({});
    expect(datos).toEqual({ doctorId: null, inicio: '2026-12-24T06:00:00.000Z', fin: '2026-12-26T06:00:00.000Z', tipo: 'FERIADO', motivoTexto: null });
  });

  it('con horas: convierte la hora local a UTC y respeta el doctor', () => {
    const { datos } = construirBloqueo({ ...base, alcance: 'DOCTOR', doctorId: 'd1', tipo: 'CURSO', todoDia: false, hasta: '2026-12-24', horaDesde: 900, horaHasta: 1020, detalle: ' Ortodoncia ' });
    expect(datos).toEqual({ doctorId: 'd1', inicio: '2026-12-24T21:00:00.000Z', fin: '2026-12-24T23:00:00.000Z', tipo: 'CURSO', motivoTexto: 'Ortodoncia' });
  });

  it('textos de validación', () => {
    const vacio = construirBloqueo({ ...base, alcance: null, tipo: null, desde: '', hasta: '' }).errores;
    expect(vacio).toMatchObject({ alcance: 'Elige el alcance.', tipo: 'Elige el motivo.', desde: 'Elige la fecha de inicio.', hasta: 'Elige la fecha final.' });
    expect(construirBloqueo({ ...base, alcance: 'DOCTOR' }).errores.doctorId).toBe('Elige un doctor.');
    expect(construirBloqueo({ ...base, tipo: 'OTRO', detalle: '  ' }).errores.detalle).toBe('Escribe el motivo.');
    expect(construirBloqueo({ ...base, detalle: 'x'.repeat(121) }).errores.detalle).toBe('Máximo 120 caracteres.');
    expect(construirBloqueo({ ...base, hasta: '2026-12-23' }).errores.hasta).toBe('La fecha final no puede ser antes de la inicial.');
  });

  it('la hora final debe ser después de la inicial el mismo día; sin horas se piden', () => {
    const mismo = { ...base, todoDia: false, hasta: '2026-12-24' };
    expect(construirBloqueo({ ...mismo, horaDesde: 600, horaHasta: 600 }).errores.horaHasta).toBe('La hora final debe ser después de la inicial.');
    expect(construirBloqueo({ ...mismo, horaDesde: 600, horaHasta: 540 }).errores.horaHasta).toBe('La hora final debe ser después de la inicial.');
    expect(construirBloqueo({ ...mismo, horaDesde: null, horaHasta: null }).errores).toMatchObject({ horaDesde: 'Elige la hora de inicio.', horaHasta: 'Elige la hora final.' });
    // en días distintos, una hora final menor es válida
    expect(construirBloqueo({ ...mismo, hasta: '2026-12-25', horaDesde: 600, horaHasta: 540 }).datos).not.toBeNull();
  });

  it('detecta y reconstruye un bloqueo de día completo para editarlo', () => {
    const b: Bloqueo = { id: 'b', doctorId: null, inicio: '2026-12-24T06:00:00.000Z', fin: '2026-12-26T06:00:00.000Z', tipo: 'FERIADO', motivoTexto: null, origen: 'WEB', conflicto: false, version: 2 };
    expect(esTodoElDia(b)).toBe(true);
    expect(valoresDe(b)).toMatchObject({ todoDia: true, desde: '2026-12-24', hasta: '2026-12-25', alcance: 'CLINICA', horaDesde: null });
    const c = { ...b, doctorId: 'd1', inicio: '2026-12-24T21:00:00.000Z', fin: '2026-12-25T00:00:00.000Z', tipo: 'OTRO' as const, motivoTexto: 'Curso' };
    expect(esTodoElDia(c)).toBe(false);
    expect(valoresDe(c)).toMatchObject({ todoDia: false, desde: '2026-12-24', hasta: '2026-12-24', horaDesde: 900, horaHasta: 1080, alcance: 'DOCTOR', detalle: 'Curso' });
  });

  it('rango de consulta: máximo 400 días y orden', () => {
    expect(rangoConsulta('2026-12-01', '2028-01-05')).toEqual({ desde: '2026-12-01T06:00:00.000Z', hasta: '2028-01-06T06:00:00.000Z' });
    expect(rangoConsulta('2026-12-01', '2028-01-06')).toEqual({ error: 'El rango no puede ser mayor a 400 días.' });
    expect(rangoConsulta('2026-12-02', '2026-12-01')).toHaveProperty('error');
    expect(rangoConsulta('', '2026-12-01')).toHaveProperty('error');
  });

  it('horizonte: el fin no puede estar a más de 2 años (730 días); en el límite sí pasa', () => {
    const ahora = new Date('2026-12-10T18:00:00Z');
    const hasta = (fecha: string) => construirBloqueo({ ...base, desde: '2026-12-24', hasta: fecha }, ahora);
    expect(hasta('2028-12-09').datos).not.toBeNull(); // hoy + 730 días
    expect(hasta('2028-12-10').errores.hasta).toBe(TEXTO_FECHA_LEJANA);
    expect(hasta('2028-12-10').datos).toBeNull();
  });

  it('todo instante enviado tiene segundos y milisegundos en 0 (si no, el servidor responde RANGO_INVALIDO)', () => {
    const exacto = /:00\.000Z$/;
    const a = construirBloqueo(base).datos!;
    const b = construirBloqueo({ ...base, todoDia: false, hasta: '2026-12-24', horaDesde: 615, horaHasta: 1005 }).datos!;
    for (const d of [a, b]) {
      expect(d.inicio).toMatch(exacto);
      expect(d.fin).toMatch(exacto);
    }
    const r = rangoConsulta('2026-12-01', '2026-12-31');
    if ('error' in r) throw new Error(r.error);
    expect(r.desde).toMatch(exacto);
    expect(r.hasta).toMatch(exacto);
  });
});
