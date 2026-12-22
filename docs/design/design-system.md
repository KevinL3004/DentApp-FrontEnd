# DentApp Web - Sistema de diseño (Angular + Angular Material 3)

Estado: propuesta pendiente de aprobación del CTO. Sin Figma; fuente: tema de la app móvil (`DentApp-Mobile/lib/core/theme/`).
Usuarios: recepción, odontología y administración (escritorio/tablet; mínimo 360 px). Datos de salud: sobriedad ante todo.

## 1. Identidad
- Principios: **confianza clínica** (alto contraste, jerarquía clara), **calma** (fondo frío casi blanco, un solo acento verde azulado, sin animaciones decorativas), **legibilidad** (cuerpo 16 px, datos densos pero con aire).
- Coherencia con móvil: mismos colores semilla (`#0B7480`, tinta `#10303A`, fondo `#F4F8F8`), Roboto, radio 12 px.
- Evitar: toolbar azul/morado por defecto de Material, sombras fuertes, gradientes, ilustraciones de stock, iconos sin etiqueta, color como único indicador de estado, tarjetas anidadas.
- Seña propia: toolbar blanca con filete inferior de 1 px y marca "Dent" (peso 700) + "App" (peso 400, color primario); superficies planas con borde, no con sombra.
- Nota: la skill `frontend-design:frontend-design` no estaba disponible en esta sesión; se aplicaron sus principios (identidad deliberada, anti-plantilla) a mano.

## 2. Tema Angular Material 3
Generar paletas con el schematic oficial (`ng generate @angular/material:theme-color`, primario `#0B7480`, terciario `#4C5F94`, error `#A3262A`) o, si no se quiere schematic, usar `mat.$cyan-palette` (primaria), `mat.$azure-palette` (terciaria), `mat.$red-palette` (error) aceptando que el primario difiere ligeramente del móvil.
```scss
@use '@angular/material' as mat;
html { color-scheme: light;
  @include mat.theme((color: (primary: $dentapp-primary, tertiary: $dentapp-tertiary, theme-type: light),
    typography: (plain-family: 'Roboto', brand-family: 'Roboto', bold-weight: 700, medium-weight: 500, regular-weight: 400),
    density: -1)); }  // -1: filas de tabla/inputs algo compactos; botones se mantienen >=40px (ver §5)
```
- Tipografía: `@font-face` con `assets/fonts/roboto/Roboto-{Regular,Medium,Bold}.ttf` (ya empaquetadas), `font-display: swap`, `font-weight` 400/500/700. PROHIBIDO Google Fonts/CDN (offline). `font-family: Roboto, system-ui, sans-serif`.
- Escala: título pantalla 28/36 w500; sección 20/28 w500; cuerpo 16/24 w400; secundario 14/20; etiqueta 12/16 w500 (solo metadatos).
- Forma: `--dentapp-radius-md: 12px` (botones, campos, tarjetas); `-sm: 8px` (chips, snackbar); `-lg: 16px` (diálogos). Elevación: nivel 0 con borde; solo diálogos/menús con sombra.
- Espaciado base 4 px: 4, 8, 12, 16, 24, 32, 48.

Tokens CSS (definir en `:root`, única fuente; los componentes consumen `var(--dentapp-*)`):
```css
:root{
 --dentapp-primary:#0B7480; --dentapp-on-primary:#FFFFFF; --dentapp-primary-container:#E3F2F3;
 --dentapp-ink:#10303A; --dentapp-ink-muted:#48606A; --dentapp-bg:#F4F8F8; --dentapp-surface:#FFFFFF;
 --dentapp-border:#6B8189; /* bordes de control */ --dentapp-divider:#D5E0E2; /* decorativo */
 --dentapp-error:#A3262A; --dentapp-error-bg:#FDECEC; --dentapp-warning:#B4530A; --dentapp-warning-bg:#FFF6EE;
 --dentapp-success:#1E6B3C; --dentapp-success-bg:#E7F4EC;
 --dentapp-radius-sm:8px; --dentapp-radius-md:12px; --dentapp-radius-lg:16px;
 --dentapp-space-1:4px; --dentapp-space-2:8px; --dentapp-space-3:12px; --dentapp-space-4:16px; --dentapp-space-6:24px; --dentapp-space-8:32px;
 --dentapp-content-max:1120px; --dentapp-focus:#0B7480; }
```
**Actualización v2 (2026-12-17):** los tokens se definen con `light-dark(claro, oscuro)` y `html { color-scheme: light dark }` (`theme-type: color-scheme`, `density: 0`); `html[data-tema='claro'|'oscuro']` fuerza el esquema. Valores oscuros: primario `#5CC0CD`, on-primary `#00262B`, bg `#0D1B1F`, surface `#14262B`, surface-alt `#0F3A41`, ink `#E4EEF0`, ink-muted `#A9BEC3`, border `#7F989E`, divider `#2C4248`, error `#FF9A9D`, warning `#F0A15F`, success `#6FD08F`, foco `#7DD4E0`. Botones: outline por defecto y una sola acción rellena por pantalla (ver CLAUDE.md). Fuente completa: especificación v2 aprobada por el CTO.

## 3. Layout base (shell)
- `mat-toolbar` 64 px (56 px en <768), fondo `--dentapp-surface`, borde inferior 1 px `--dentapp-divider`, marca a la izquierda, `h1` solo en el contenido (la marca es `<a>` a `/`, no encabezado).
- Enlace "Saltar al contenido" como primer elemento focalizable. Contenido en `<main id="contenido">`.
- Contenido: centrado, `max-width: var(--dentapp-content-max)`, padding horizontal 16 px (360), 24 px (768), 32 px (1280); fondo `--dentapp-bg`.
- 360: una columna, toolbar con marca (+ botón menú cuando existan módulos). 768: una/dos columnas, `mat-sidenav` modo `over`. 1280: `mat-sidenav` modo `side` fijo de 240 px (bosquejo; cuando haya módulos), ítems `mat-nav-list` con icono + texto, activo = `--dentapp-primary-container` + texto ink + barra izquierda 3 px (no solo color).
- Sin scroll horizontal en ningún ancho; tablas anchas: contenedor con scroll propio o vista de tarjetas en 360.

## 4. Componentes y estados
Reutilizar Material (`mat-card` outlined, `mat-button` filled/tonal/text, `mat-form-field` outline, `mat-progress-bar`, `mat-snack-bar`, `mat-dialog`). Crear solo 2 compartidos: `dentapp-state` (loading/error/empty/success) y servicio de notificaciones.
| Estado | Patrón | Reglas |
|---|---|---|
| Carga | `mat-progress-bar` indeterminada o skeleton; texto "Cargando…" | `role="status"`, `aria-busy="true"` en la región; no bloquear toda la página |
| Error | Icono + título + causa en lenguaje llano + botón **Reintentar** | `role="alert"`; fondo `--dentapp-error-bg`, borde `--dentapp-error`; sin volcar detalles técnicos ni datos del paciente; el botón devuelve el foco y repite la petición |
| Vacío | Icono neutro + qué falta + acción siguiente (si hay permiso) | tono tranquilo, sin culpar |
| Éxito | Confirmación inline o snackbar | icono check + texto (no solo verde) |
| Sin permiso | Mensaje "No tienes acceso a esta sección" + volver | `role="alert"` |
- Snackbar: `MatSnackBar`, 5 s éxito/info (`politeness: polite`), error persistente con acción "Cerrar"/"Reintentar" (`assertive`); posición abajo-centro, nunca tapa el foco activo; mismos textos que en pantalla (no es el único canal).
- Botones: altura 40 px escritorio, 48 px en <768; un solo primario filled por vista. Campos: etiqueta siempre visible (no solo placeholder), error textual bajo el campo.

## 5. Accesibilidad WCAG 2.2 AA
Ratios calculados (fórmula de luminancia relativa WCAG):
| Par (texto/fondo) | Ratio | Uso | Resultado |
|---|---|---|---|
| ink `#10303A` / bg `#F4F8F8` | 13.03 | texto base | AAA |
| ink / surface `#FFFFFF` | 13.95 | texto en tarjeta | AAA |
| ink-muted `#48606A` / `#FFFFFF` | 6.65 (6.22 sobre bg) | secundario | AA |
| primary `#0B7480` / `#FFFFFF` | 5.49 (5.13 sobre bg) | enlaces, texto acento | AA |
| `#FFFFFF` / primary | 5.49 | botón filled | AA |
| ink / primary-container `#E3F2F3` | 12.13 | ítem activo | AAA |
| primary / primary-container | 4.78 | marca "App", chips | AA |
| error `#A3262A` / `#FFFFFF` y `#FDECEC` | 7.32 / 6.41 | errores | AA |
| warning `#B4530A` / `#FFFFFF` y `#FFF6EE` | 5.02 / 4.70 | avisos | AA |
| success `#1E6B3C` / `#FFFFFF` y `#E7F4EC` | 6.51 / 5.75 | éxito | AA |
| border `#6B8189` / `#FFFFFF` (no texto, objetos UI, mín. 3:1) | 4.10 (3.83 sobre bg) | borde de campos | AA |
- No usar `#D5E0E2` como único borde de un control (< 3:1 sobre blanco): es solo divisor decorativo. No usar grises más claros que `#5F7780` para texto (4.73 sobre blanco; 4.42 sobre bg falla).
- Foco: `outline: 3px solid var(--dentapp-focus); outline-offset: 2px` en `:focus-visible` para todo (ratio 5.13+ vs bg); no ocultar el outline; el foco no debe quedar tapado por toolbar/snackbar (2.4.11).
- `<html lang="es">` (verificar `index.html` de Angular), `<title>` por ruta, un solo `h1` por pantalla, landmarks `header/nav/main`.
- Objetivos táctiles/clic >= 44x44 px recomendado (mínimo WCAG 2.2: 24x24, 2.5.8); iconos-botón 48x48. Soportar zoom 200 % y texto 200 % sin pérdida (usar `rem`, sin alturas fijas en texto). `prefers-reduced-motion`: sin animaciones.
- Sin dependencia exclusiva del color; mensajes dinámicos en regiones `aria-live`.
- No verificado: contraste real en navegador ni lector de pantalla (no hay implementación aún); validar con Playwright `browser_snapshot` + axe.

## 6. Pantalla de inicio (única por ahora)
Contenido (sin funcionalidades clínicas inventadas):
1. `h1` "Bienvenido a DentApp"; subtítulo (ink-muted): "Sistema para consultorios dentales. Laboratorios, archivos y administración estarán disponibles aquí."
2. Tarjeta outlined "Estado del servicio" con la comprobación `GET /api/v1/health`, ejecutada al abrir y con botón "Comprobar de nuevo" (text button):
   - Cargando: progress-bar + "Comprobando conexión con el servidor…" (`role="status"`).
   - OK: icono check + "Conectado al servidor" (color success + texto); opcional hora de la última comprobación.
   - Error: icono + "No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo." + **Reintentar** (`role="alert"`); timeout sugerido 8 s; no mostrar URL ni stack.
3. Layout: contenido en una columna máx. 720 px centrada en 1280; tarjeta a ancho completo en 360. Sin menú lateral hasta que existan módulos.
Pendiente de producto: logo/isotipo (usar solo texto hasta que exista), textos finales, qué devuelve /health (solo se usa el código HTTP).

## Verificación sugerida (QA, no realizada)
Capturas 360/768/1280 de los 3 estados, `browser_snapshot`, consola sin errores, tab-order y foco visible, Network sin peticiones a dominios externos (fuentes).
