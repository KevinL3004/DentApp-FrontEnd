import {
  barrasSemana,
  diaCorto,
  diaLargo,
  fechaLarga,
  hora12,
  montoQuetzales,
  nombreParaSaludo,
  resumenSemana,
  saludoPorHora,
  textoCitas,
  textoSaludo,
} from './inicio.util';

const a = (h: number, m = 0) => new Date(2026, 11, 30, h, m);

describe('saludo', () => {
  it.each([
    [4, 59, 'Buenas noches'],
    [5, 0, 'Buenos días'],
    [11, 59, 'Buenos días'],
    [12, 0, 'Buenas tardes'],
    [18, 59, 'Buenas tardes'],
    [19, 0, 'Buenas noches'],
    [0, 0, 'Buenas noches'],
  ])('%i:%i → %s', (h, m, esperado) => expect(saludoPorHora(a(h, m))).toBe(esperado));

  it.each([
    ['Dra. Ana López', 'Ana López'],
    ['Dr. Luis Ruiz', 'Luis Ruiz'],
    ['dra Ana', 'Ana'],
    ['Doctora Ana', 'Ana'],
    ['Ana López', 'Ana López'],
    ['Drake Díaz', 'Drake Díaz'], // «Dr» al inicio de otra palabra no se toca
    ['  Mario  ', 'Mario'],
  ])('quita el tratamiento de «%s»', (entrada, esperado) => expect(nombreParaSaludo(entrada)).toBe(esperado));

  it('sin nombre solo saluda', () => {
    expect(textoSaludo(a(9), null)).toBe('Buenos días');
    expect(textoSaludo(a(9), 'Dra. Ana López')).toBe('Buenos días, Ana López');
  });
});

describe('fechas', () => {
  it('fecha larga es-GT sin coma', () => expect(fechaLarga('2026-12-30')).toBe('miércoles 30 de diciembre de 2026'));
  it('día corto y largo', () => {
    expect(diaCorto('2026-12-28')).toBe('lun');
    expect(diaLargo('2026-12-28')).toBe('lunes 28');
  });
  it.each([
    ['09:45', '9:45 a. m.'],
    ['00:05', '12:05 a. m.'],
    ['12:00', '12:00 p. m.'],
    ['14:30', '2:30 p. m.'],
    ['raro', 'raro'],
  ])('hora12 %s → %s', (e, s) => expect(hora12(e)).toBe(s));
});

describe('montoQuetzales', () => {
  it('formatea el texto del API a quetzales', () => {
    expect(montoQuetzales('1250.50')).toBe('Q\u00A01,250.50');
    expect(montoQuetzales('0.00')).toBe('Q\u00A00.00');
  });
  it('un valor irreconocible no inventa un número', () => {
    expect(montoQuetzales('abc')).toBe('—');
    expect(montoQuetzales('')).toBe('—');
  });
});

describe('barrasSemana', () => {
  const semana = [
    { fecha: '2026-12-30', citas: 12 },
    { fecha: '2026-12-31', citas: 6 },
    { fecha: '2027-01-01', citas: 0 },
  ];
  it('altura proporcional al máximo, mínimo 3 % y marca hoy', () => {
    const r = barrasSemana(semana, '2026-12-30');
    expect(r.barras.map((b) => b.alto)).toEqual([100, 50, 3]);
    expect(r.barras.map((b) => b.esHoy)).toEqual([true, false, false]);
    expect(r.total).toBe(18);
    expect(r.vacia).toBe(false);
  });
  it('semana sin citas: todas mínimas y vacía', () => {
    const r = barrasSemana(semana.map((d) => ({ ...d, citas: 0 })), '2026-12-30');
    expect(r.barras.every((b) => b.alto === 3)).toBe(true);
    expect(r.vacia).toBe(true);
    expect(barrasSemana([], 'x').vacia).toBe(true);
  });
  it('resumen para lector de pantalla', () => {
    const t = resumenSemana(barrasSemana(semana, '2026-12-30').barras);
    expect(t).toContain('miércoles 30 (hoy): 12 citas');
    expect(t).toContain('viernes 1: sin citas');
  });
});

describe('textoCitas', () => {
  it('singular y plural', () => {
    expect(textoCitas(1)).toBe('1 cita');
    expect(textoCitas(0)).toBe('0 citas');
    expect(textoCitas(13)).toBe('13 citas');
  });
});
