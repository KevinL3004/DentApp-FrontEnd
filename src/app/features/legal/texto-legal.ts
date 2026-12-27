/** Marcador que llevan los textos legales hasta que Kevin aporte el definitivo. `npm run check:legal` falla si sigue presente. */
export const PENDIENTE = '<!-- PENDIENTE: texto de Kevin -->';

export type BloqueLegal =
  | { tipo: 'h'; nivel: 2 | 3 | 4; texto: string }
  | { tipo: 'p'; texto: string }
  | { tipo: 'ul'; items: string[] };

const COMENTARIO = /<!--[\s\S]*?-->/g;

/**
 * Convierte el texto de los archivos `public/legal/*.md` en bloques de texto plano. Solo reconoce párrafos, encabezados
 * (`#`, `##`, `###`) y viñetas (`- `). El resultado se pinta siempre con interpolación (nunca `innerHTML`): una etiqueta
 * escrita en el archivo se ve como texto, no se ejecuta.
 */
export function parsearTextoLegal(md: string): BloqueLegal[] {
  const bloques: BloqueLegal[] = [];
  let parrafo: string[] = [];
  let lista: string[] = [];

  const cerrarParrafo = (): void => {
    if (parrafo.length) bloques.push({ tipo: 'p', texto: parrafo.join(' ') });
    parrafo = [];
  };
  const cerrarLista = (): void => {
    if (lista.length) bloques.push({ tipo: 'ul', items: lista });
    lista = [];
  };

  for (const cruda of md.replace(/\r\n?/g, '\n').replace(COMENTARIO, '').split('\n')) {
    const linea = cruda.trim();
    const encabezado = /^(#{1,3})\s+(.+)$/.exec(linea);
    const vineta = /^[-*]\s+(.+)$/.exec(linea);
    if (!linea) {
      cerrarParrafo();
      cerrarLista();
    } else if (encabezado) {
      cerrarParrafo();
      cerrarLista();
      bloques.push({ tipo: 'h', nivel: (encabezado[1].length + 1) as 2 | 3 | 4, texto: encabezado[2].trim() });
    } else if (vineta) {
      cerrarParrafo();
      lista.push(vineta[1].trim());
    } else {
      cerrarLista();
      parrafo.push(linea);
    }
  }
  cerrarParrafo();
  cerrarLista();
  return bloques;
}
