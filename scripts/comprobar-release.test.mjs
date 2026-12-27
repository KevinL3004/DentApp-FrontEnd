import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { comprobarLegal, comprobarRender } from './comprobar-release.mjs';

const raiz = resolve(fileURLToPath(import.meta.url), '..', '..');
const carpeta = (priv, term) => {
  const d = mkdtempSync(join(tmpdir(), 'legal-'));
  if (priv !== null) writeFileSync(join(d, 'privacidad.md'), priv);
  if (term !== null) writeFileSync(join(d, 'terminos.md'), term);
  return d;
};

test('legal: con el marcador PENDIENTE falla (aunque cambie el texto o las mayúsculas)', () => {
  const p = comprobarLegal(carpeta('<!-- PENDIENTE: texto de Kevin -->\nDocumento en preparación.', '<!--pendiente-->\nx'));
  assert.equal(p.length, 2);
  assert.match(p[0], /PENDIENTE/);
});

test('legal: archivo ausente o vacío falla (fail secure)', () => {
  const p = comprobarLegal(carpeta(null, '   \n'));
  assert.equal(p.length, 2);
  assert.match(p[0], /no existe/);
  assert.match(p[1], /vacío/);
});

test('legal: textos definitivos pasan', () => {
  assert.deepEqual(comprobarLegal(carpeta('# Privacidad\n\nTexto.', '# Términos\n\nTexto.')), []);
});

test('render: <DOMINIO> sin sustituir falla; en comentarios se ignora', () => {
  assert.equal(comprobarRender('value: https://api.<DOMINIO>/api/v1').length, 1);
  assert.match(comprobarRender('a\nvalue: x <DOMINIO>')[0], /render\.yaml:2/);
  assert.deepEqual(comprobarRender('# sustituye <DOMINIO> por el real\nvalue: https://api.dentapp.example/api/v1'), []);
});

// ---- P-16: cabeceras de caché de render.yaml (corre en los PR) ----
const yaml = readFileSync(join(raiz, 'render.yaml'), 'utf8');
const reglas = [...yaml.matchAll(/- path: (\S+)\n\s+name: ([\w-]+)\n\s+value: (.+)/g)].map(([, path, name, value]) => ({ path, name, value: value.trim() }));
const cache = reglas.filter((r) => r.name.toLowerCase() === 'cache-control');
const noStore = new Set(cache.filter((r) => r.value === 'no-store').map((r) => r.path));

test('render: ninguna regla de Cache-Control usa /* ni /**/* (solaparía con los .js/.css con hash)', () => {
  assert.deepEqual(cache.filter((r) => /^\/\*{1,2}(\/\*)?$/.test(r.path)), []);
});

test('render: caché larga e immutable para .js y .css con hash', () => {
  for (const ext of ['js', 'css']) {
    const r = cache.find((x) => x.path === `/*.${ext}`);
    assert.ok(r, `falta /*.${ext}`);
    assert.match(r.value, /max-age=31536000/);
    assert.match(r.value, /immutable/);
  }
});

test('render: no-store en la raíz, index.html, config.json y en cada ruta de primer nivel de la SPA', () => {
  const rutas = readFileSync(join(raiz, 'src/app/app.routes.ts'), 'utf8');
  const raizAreaProtegida = rutas.indexOf('canActivate: [sesionGuard],\n    children');
  assert.ok(raizAreaProtegida > 0, 'cambió la forma de app.routes.ts: ajusta esta prueba');
  // Rutas de primer nivel (sangría de 2 y 4 espacios del objeto) y del área protegida (hijos de path '').
  const segmento = (p) => p.split('/')[0];
  const nivel1 = [...rutas.matchAll(/^ {4}path: '([^']+)'/gm)].map((m) => m[1]);
  const protegidas = [...rutas.slice(raizAreaProtegida).matchAll(/^ {8}path: '([^']+)'/gm)].map((m) => m[1]);
  const segmentos = new Set([...nivel1, ...protegidas].filter((p) => p !== '**').map(segmento));
  assert.ok(segmentos.has('portal') && segmentos.has('legal') && segmentos.has('cuenta') && segmentos.has('administracion'), `rutas detectadas: ${[...segmentos]}`);
  const faltan = [];
  for (const s of segmentos) if (!noStore.has(`/${s}`) && !(noStore.has(`/${s}/*`))) faltan.push(s);
  for (const p of ['/', '/index.html', '/config.json']) if (!noStore.has(p)) faltan.push(p);
  assert.deepEqual(faltan, []);
});

test('render: las rutas con hijos tienen /<ruta> y /<ruta>/*', () => {
  for (const p of noStore) if (p.endsWith('/*')) assert.ok(noStore.has(p.slice(0, -2)), `falta ${p.slice(0, -2)}`);
});
