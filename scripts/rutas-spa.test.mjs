import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extraerSegmentos } from './rutas-spa.mjs';

const con = (cuerpo) => `import { Routes } from '@angular/router';\nexport const routes: Routes = [${cuerpo}];\n`;

test('rutas: primer segmento de cada ruta, con hijos de agrupadores sin path y comodín ignorado', () => {
  const s = extraerSegmentos(
    con(`
    { path: 'mfa/configurar', canActivate: [a(1)], loadComponent: () => import('./x').then((m) => m.X) },
    { path: 'p', children: [{ path: ':slug', title: 'x' }] },
    { path: '', canActivate: [g], children: [{ path: '', pathMatch: 'full' }, { path: 'cuenta', children: [{ path: 'datos' }] }] },
    { path: '**', redirectTo: '' },
  `),
  );
  assert.deepEqual([...s].sort(), ['cuenta', 'mfa', 'p']);
});

test('rutas: no depende de la sangría ni del orden de las propiedades, ni de comentarios', () => {
  const s = extraerSegmentos(
    con(`{title:'t', /* path: 'falso', */ children:[{loadComponent:()=>import('./a'),path:"nueva-seccion"}],
    // path: 'otro-falso'
        path:
          'raro'
    }, {
path: 'plana' }`),
  );
  assert.deepEqual([...s].sort(), ['plana', 'raro']);
});

test('rutas: una ruta nueva en cualquier nivel de un agrupador se detecta', () => {
  const s = extraerSegmentos(con(`{ path: '', children: [ { path: '', children: [ { path: 'laboratorios' } ] } ] }`));
  assert.deepEqual([...s], ['laboratorios']);
});

test('rutas: construcciones desconocidas FALLAN con mensaje claro (nunca se ignoran)', () => {
  assert.throws(() => extraerSegmentos(con(`...OTRAS`)), /no es un objeto literal/);
  assert.throws(() => extraerSegmentos(con(`{ path: RUTA }`)), /no es una cadena literal/);
  assert.throws(() => extraerSegmentos(con("{ path: 'x', loadChildren: () => import('./r') }")), /loadChildren/);
  assert.throws(() => extraerSegmentos(con(`{ ...base, path: 'x' }`)), /spread/);
  assert.throws(() => extraerSegmentos(con("{ path: ':id' }")), /parámetro/);
  assert.throws(() => extraerSegmentos('const otra = 1;'), /no encuentro/);
});

test('rutas: el app.routes.ts real se interpreta y trae las rutas conocidas', async () => {
  const { readFileSync } = await import('node:fs');
  const { fileURLToPath } = await import('node:url');
  const fuente = readFileSync(fileURLToPath(new URL('../src/app/app.routes.ts', import.meta.url)), 'utf8');
  const s = extraerSegmentos(fuente);
  for (const esperado of ['iniciar-sesion', 'mfa', 'p', 'portal', 'legal', 'cuenta', 'administracion', 'pacientes', 'portal-admin']) assert.ok(s.has(esperado), `falta ${esperado}: ${[...s]}`);
});
