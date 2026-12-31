# DentApp Web

Web de DentApp para consultorios dentales (laboratorios, archivos, administración). La app móvil sigue en Flutter (repositorio aparte).
Estado actual: shell + pantalla de inicio con bienvenida y resumen de la clínica (`GET /inicio/resumen`).

## Stack
- Angular 22.3 (standalone, signals, sin SSR) + Angular Material 22.3 (tema M3, primario `#0B7480`)
- TypeScript, SCSS, Vitest (+ jsdom) para pruebas unitarias, ESLint (angular-eslint)
- 100 % offline en tiempo de ejecución: Roboto autoalojada (`public/fonts/roboto`, Apache 2.0), iconos SVG en línea; sin CDN ni Google Fonts
- Sistema de diseño: [`docs/design/design-system.md`](docs/design/design-system.md)

## Requisitos
Node 22 (`.nvmrc`) y npm 10.

## Comandos
```bash
npm ci               # instalar dependencias
npm start            # desarrollo en http://localhost:8080 (puerto permitido por CORS del backend)
npm run lint         # ESLint (CI usa --max-warnings=0)
npm run test:ci      # pruebas en modo CI (sin watch)
npm test             # pruebas en modo watch
npm run build        # producción -> dist/dentapp-web/browser
```

## Configuración de la API (en tiempo de ejecución)
El mismo build sirve para cualquier entorno: la URL de la API se lee al arrancar de `config.json` (en `public/config.json`, publicado junto al build). No contiene secretos.
```json
{ "apiUrl": "http://localhost:3001/api/v1" }
```
Para cambiarla edita `config.json` en el servidor estático sin recompilar. Regla fail-secure: si `apiUrl` no es `https` y la página no se sirve desde `localhost`/`127.0.0.1`, la app **no la usa** y muestra un error de configuración. En producción usa siempre `https`.

## Modo local
El backend solo permite el origen `http://localhost:8080` (CORS). **El modo local es `npm start`** (dev server en 8080, con fallback a `index.html` en rutas profundas y recarga en caliente). No sirvas el build con `python3 -m http.server`: no hace fallback y las rutas profundas (`/cuenta/sesiones`, `/administracion/usuarios`…) dan 404 al recargar. En un servidor real configura siempre el fallback a `index.html`.

## Despliegue en Render
`render.yaml` define el Static Site. Build: `npm ci && npm run build:render` (`API_URL=https://api.<DOMINIO>/api/v1` se escribe en `config.json`). Ver `DentApp-BackEnd/docs/despliegue.md`.

## Cabeceras del servidor en producción
El build **no tiene scripts inline** (`inlineCritical: false` en `angular.json`, que evita el script de carga diferida de CSS): basta `script-src 'self'`, sin hashes ni nonces. El servidor que sirva la SPA debe enviar estas cabeceras:
```
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' <apiUrl>; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
Strict-Transport-Security: max-age=31536000; includeSubDomains
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()
Cache-Control: no-store            # index.html, config.json y toda ruta de la SPA (render.yaml las enumera); los .js/.css llevan hash y pueden cachearse
```
`<apiUrl>` es el origen de `config.json`. `'unsafe-inline'` en estilos es necesario por Angular Material. El API debe exponer `Retry-After` por CORS (ya lo hace).

## Estructura
```
src/app/core/        configuración en runtime (config.json, validación de apiUrl), servicios de la API
src/app/shared/      componentes reutilizables (dentapp-state, iconos)
src/app/features/    pantallas (inicio)
public/              config.json, fuentes, favicon
```

## Overrides de dependencias
`package.json` fija `"overrides": { "sass-embedded": "1.97.0" }`.
- Motivo: la máquina de desarrollo usa macOS 12 y `sass-embedded` >= 1.98 (incluida la 1.108.2 que pide `@angular/build`) trae un binario Dart que exige macOS 14; con él `ng build` y `ng test` fallan con "VM initialization failed". 1.97.0 es la última versión probada que arranca en macOS 12.
- Retiro: eliminar el override (y ejecutar `npm install`) cuando todo el equipo desarrolle en macOS >= 14.
