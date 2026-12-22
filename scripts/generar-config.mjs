// Escribe config.json en la carpeta publicada del build, con la API de ese entorno.
// Uso (Render): API_URL=https://api.<DOMINIO>/api/v1 node scripts/generar-config.mjs [carpeta]
// Falla (y con ello el build) si API_URL falta o no es https, para no publicar una web sin API
// o con la API por HTTP (ni siquiera localhost). No contiene secretos.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const carpeta = process.argv[2] ?? 'dist/dentapp-web/browser';
const bruta = (process.env.API_URL ?? '').trim();

function fallar(motivo) {
  console.error(`generar-config: ${motivo}`);
  process.exit(1);
}

if (!bruta) fallar('define API_URL (p. ej. https://api.<DOMINIO>/api/v1)');
let url;
try {
  url = new URL(bruta);
} catch {
  fallar('API_URL no es una URL válida');
}
if (url.protocol !== 'https:') {
  fallar(
    'API_URL debe usar https (sin excepciones, tampoco localhost: el build de producción nunca apunta a HTTP)',
  );
}
if (url.username || url.password || url.search || url.hash) {
  fallar('API_URL no puede llevar credenciales, query ni fragmento');
}

const apiUrl = `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
mkdirSync(carpeta, { recursive: true });
writeFileSync(join(carpeta, 'config.json'), `${JSON.stringify({ apiUrl })}\n`);
console.log(`generar-config: config.json escrito en ${carpeta} (apiUrl=${apiUrl})`);
