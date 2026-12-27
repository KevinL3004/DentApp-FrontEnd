// Comprobaciones previas a un release (NO corren en los PR; ver «Textos legales y release» en CLAUDE.md).
//   node scripts/comprobar-release.mjs --legal     falla si public/legal/*.md conserva el marcador PENDIENTE (P-5)
//   node scripts/comprobar-release.mjs --render    falla si render.yaml conserva <DOMINIO> (P-9)
//   node scripts/comprobar-release.mjs             las dos (npm run check:release)
// Fail secure: un archivo legal que falta o está vacío también es un fallo.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DOCUMENTOS_LEGALES = ['privacidad.md', 'terminos.md'];
const MARCADOR = /<!--\s*PENDIENTE\b/i;

/** Devuelve la lista de problemas de los textos legales de `carpeta` (vacía si todo está listo para producción). */
export function comprobarLegal(carpeta) {
  const problemas = [];
  for (const nombre of DOCUMENTOS_LEGALES) {
    const ruta = join(carpeta, nombre);
    if (!existsSync(ruta)) {
      problemas.push(`${ruta}: no existe`);
      continue;
    }
    const texto = readFileSync(ruta, 'utf8');
    if (!texto.trim()) problemas.push(`${ruta}: está vacío`);
    else if (MARCADOR.test(texto)) problemas.push(`${ruta}: conserva el marcador PENDIENTE (falta el texto de Kevin)`);
  }
  return problemas;
}

/** Devuelve los problemas de `render.yaml`: el placeholder <DOMINIO> no puede llegar a producción (rompe API_URL y la CSP). */
export function comprobarRender(texto) {
  const lineas = texto.split('\n');
  const problemas = [];
  lineas.forEach((linea, i) => {
    if (linea.includes('<DOMINIO>') && !linea.trimStart().startsWith('#')) problemas.push(`render.yaml:${i + 1}: contiene <DOMINIO> sin sustituir`);
  });
  return problemas;
}

const raiz = resolve(fileURLToPath(import.meta.url), '..', '..');

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const todo = args.length === 0;
  const problemas = [];
  if (todo || args.includes('--legal')) problemas.push(...comprobarLegal(join(raiz, 'public', 'legal')));
  if (todo || args.includes('--render')) problemas.push(...comprobarRender(readFileSync(join(raiz, 'render.yaml'), 'utf8')));
  if (problemas.length) {
    console.error(`comprobar-release: no apto para producción\n- ${problemas.join('\n- ')}`);
    process.exit(1);
  }
  console.log('comprobar-release: OK');
}
