import { PENDIENTE, parsearTextoLegal } from './texto-legal';

describe('parsearTextoLegal', () => {
  it('separa párrafos por línea en blanco y une las líneas de un mismo párrafo', () => {
    expect(parsearTextoLegal('Uno\ndos\n\nTres')).toEqual([
      { tipo: 'p', texto: 'Uno dos' },
      { tipo: 'p', texto: 'Tres' },
    ]);
  });

  it('reconoce encabezados # ## ### y los baja un nivel (el h1 es el de la página)', () => {
    expect(parsearTextoLegal('# A\n\n## B\n\n### C')).toEqual([
      { tipo: 'h', nivel: 2, texto: 'A' },
      { tipo: 'h', nivel: 3, texto: 'B' },
      { tipo: 'h', nivel: 4, texto: 'C' },
    ]);
  });

  it('agrupa viñetas consecutivas en una lista', () => {
    expect(parsearTextoLegal('Datos:\n- uno\n- dos\n\nFin')).toEqual([
      { tipo: 'p', texto: 'Datos:' },
      { tipo: 'ul', items: ['uno', 'dos'] },
      { tipo: 'p', texto: 'Fin' },
    ]);
  });

  it('quita los comentarios HTML (incluido el marcador) y nunca devuelve etiquetas como estructura', () => {
    const bloques = parsearTextoLegal(`${PENDIENTE}\n\nHola <script>alert(1)</script>\n\n<!-- otro\nmultilínea -->`);
    expect(bloques).toEqual([{ tipo: 'p', texto: 'Hola <script>alert(1)</script>' }]);
  });

  it('un texto vacío o solo con comentarios no produce bloques', () => {
    expect(parsearTextoLegal('')).toEqual([]);
    expect(parsearTextoLegal(`${PENDIENTE}\n`)).toEqual([]);
  });

  it('normaliza saltos de línea de Windows', () => {
    expect(parsearTextoLegal('A\r\n\r\nB')).toEqual([
      { tipo: 'p', texto: 'A' },
      { tipo: 'p', texto: 'B' },
    ]);
  });
});
