// Extrae de src/app/app.routes.ts los primeros segmentos de URL que sirve la SPA, sin depender de la sangría ni del
// formato. No es un parser de TypeScript: entiende solo `export const routes: Routes = [ { path: '...', children: [...] }, ... ]`
// con `path` literal y `children` literal. Ante cualquier otra construcción LANZA un error claro (nunca adivina).

function tokenizar(fuente) {
  const tokens = [];
  const n = fuente.length;
  let i = 0;
  while (i < n) {
    const c = fuente[i];
    if (/\s/.test(c)) i++;
    else if (c === '/' && fuente[i + 1] === '/') while (i < n && fuente[i] !== '\n') i++;
    else if (c === '/' && fuente[i + 1] === '*') {
      const fin = fuente.indexOf('*/', i + 2);
      if (fin < 0) throw new Error('comentario sin cerrar en app.routes.ts');
      i = fin + 2;
    } else if (c === "'" || c === '"' || c === '`') {
      let j = i + 1;
      while (j < n && fuente[j] !== c) j += fuente[j] === '\\' ? 2 : 1;
      if (j >= n) throw new Error('cadena sin cerrar en app.routes.ts');
      const valor = fuente.slice(i + 1, j);
      if (c === '`' && valor.includes('${')) throw new Error('plantilla con ${} no soportada en app.routes.ts');
      tokens.push({ t: 'str', v: valor });
      i = j + 1;
    } else if (/[{}[\]()]/.test(c) || c === ',' || c === ':') {
      tokens.push({ t: c });
      i++;
    } else if (/[\w$]/.test(c)) {
      let j = i;
      while (j < n && /[\w$]/.test(fuente[j])) j++;
      tokens.push({ t: 'id', v: fuente.slice(i, j) });
      i = j;
    } else {
      tokens.push({ t: 'op', v: c });
      i++;
    }
  }
  return tokens;
}

const ABRE = { '{': '}', '[': ']', '(': ')' };

export function extraerSegmentos(fuente) {
  const tokens = tokenizar(fuente);
  let p = 0;
  const fallar = (m) => {
    throw new Error(`app.routes.ts: ${m}. Esta prueba no sabe interpretarlo: ajusta scripts/rutas-spa.mjs.`);
  };

  // Salta una expresión hasta la coma (o cierre) del nivel actual, respetando anidamiento.
  function saltarValor() {
    let prof = 0;
    while (p < tokens.length) {
      const t = tokens[p].t;
      if (prof === 0 && (t === ',' || t === '}' || t === ']')) return;
      if (ABRE[t]) prof++;
      else if (t === '}' || t === ']' || t === ')') prof--;
      p++;
    }
    fallar('fin de archivo inesperado');
  }

  function parsearArrayDeRutas() {
    if (tokens[p].t !== '[') fallar('se esperaba un array de rutas');
    p++;
    const rutas = [];
    while (tokens[p] && tokens[p].t !== ']') {
      if (tokens[p].t !== '{') fallar(`elemento de rutas que no es un objeto literal (${tokens[p].v ?? tokens[p].t})`);
      rutas.push(parsearRuta());
      if (tokens[p]?.t === ',') p++;
    }
    p++; // ]
    return rutas;
  }

  function parsearRuta() {
    p++; // {
    const ruta = { path: null, children: null };
    while (tokens[p] && tokens[p].t !== '}') {
      const clave = tokens[p];
      if (clave.t === 'op' || (clave.t !== 'id' && clave.t !== 'str')) fallar(`propiedad no soportada en una ruta (${clave.v ?? clave.t}; ¿un spread?)`);
      if (tokens[p + 1]?.t !== ':') fallar(`propiedad «${clave.v}» sin valor literal (¿atajo o método?)`);
      p += 2;
      if (clave.v === 'path') {
        if (tokens[p].t !== 'str' || ![',', '}'].includes(tokens[p + 1]?.t)) fallar('`path` no es una cadena literal');
        ruta.path = tokens[p].v;
        p++;
      } else if (clave.v === 'children') {
        ruta.children = parsearArrayDeRutas();
      } else if (clave.v === 'loadChildren') {
        fallar('`loadChildren` no soportado: sus rutas no se pueden enumerar');
      } else {
        saltarValor();
      }
      if (tokens[p]?.t === ',') p++;
    }
    if (!tokens[p]) fallar('objeto de ruta sin cerrar');
    p++; // }
    return ruta;
  }

  const inicio = tokens.findIndex((t, k) => t.t === 'id' && t.v === 'routes' && tokens[k + 1]?.t === ':' && tokens[k + 2]?.v === 'Routes');
  if (inicio < 0) fallar('no encuentro `routes: Routes = [`');
  p = inicio + 3;
  if (tokens[p].v !== '=') fallar('se esperaba `=` tras `routes: Routes`');
  p++;
  const raiz = parsearArrayDeRutas();

  const segmentos = new Set();
  const visitar = (rutas) => {
    for (const r of rutas) {
      if (r.path === null) {
        if (r.children) visitar(r.children);
        else fallar('ruta sin `path` ni `children`');
      } else if (r.path === '**') continue;
      else if (r.path === '') {
        if (r.children) visitar(r.children); // agrupador sin segmento propio: sus hijos son de primer nivel
      } else {
        const primero = r.path.split('/')[0];
        if (primero.startsWith(':')) fallar(`ruta de primer nivel con parámetro (${r.path}): no se puede cubrir con una cabecera`);
        segmentos.add(primero);
      }
    }
  };
  visitar(raiz);
  return segmentos;
}
