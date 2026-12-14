import { OPCIONES_HORA, formatoHora } from './horas';

const NB = ' ';
describe('horas (12 h con a. m. / p. m.)', () => {
  it('formatea medianoche, mañana, mediodía y noche', () => {
    expect(formatoHora(0)).toBe(`12:00${NB}a.${NB}m.`);
    expect(formatoHora(480)).toBe(`8:00${NB}a.${NB}m.`);
    expect(formatoHora(705)).toBe(`11:45${NB}a.${NB}m.`);
    expect(formatoHora(720)).toBe(`12:00${NB}p.${NB}m.`);
    expect(formatoHora(1020)).toBe(`5:00${NB}p.${NB}m.`);
    expect(formatoHora(1425)).toBe(`11:45${NB}p.${NB}m.`);
  });

  it('ofrece 96 opciones cada 15 minutos, únicas y ordenadas', () => {
    expect(OPCIONES_HORA).toHaveLength(96);
    expect(OPCIONES_HORA[0]).toEqual({ valor: 0, texto: `12:00${NB}a.${NB}m.` });
    expect(OPCIONES_HORA[95].valor).toBe(1425);
    expect(OPCIONES_HORA.every((o, i) => o.valor === i * 15)).toBe(true);
    expect(new Set(OPCIONES_HORA.map((o) => o.texto)).size).toBe(96);
  });
});
