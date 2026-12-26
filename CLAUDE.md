# DentApp — Web

Contexto compartido entre Claude en VS Code y el proyecto DentApp en claude.ai. Kevin escribe en español: responde, comenta el código, escribe textos de interfaz y commits en español.

## Producto
- Sistema para consultorios dentales (asistentes, doctores y, más adelante, pacientes): agenda, pacientes, historia clínica, plan de tratamiento y presupuestos, consentimientos, laboratorios, archivos, pagos, mensajería por WhatsApp y reportes.
- La web se centra en laboratorios, archivos y administración; la agenda es la prioridad de la app móvil. Todo debe ser responsivo (mínimo 360 px).
- Clínica en Totonicapán, Guatemala: moneda quetzal (Q), DPI, número de colegiado, zona `America/Guatemala`.
- Proyecto desde cero, independiente de SIPAE y Ventas Intelecto (no copiar código ni convenciones de ellos).
- Prototipo visual aprobado por el cliente el 2026-11-26. **Solo se programa lo que tiene requisitos aprobados**; si algo no está definido, pregunta antes de inventarlo.
- Requisitos aprobados en [`docs/requisitos.md`](docs/requisitos.md) (idéntico en los tres repos). **Antes de programar cada módulo, propón sus criterios de aceptación y espera la aprobación de Kevin.**

## Repositorios
- `DentApp-FrontEnd` (este): web en Angular.
- `DentApp-BackEnd`: API REST NestJS 11 + Prisma 7 + PostgreSQL 16, prefijo `/api/v1`.
- `DentApp-Mobil` (aparte): Flutter 3.22.3 / Dart 3.4.4 + ObjectBox. Versión fija: no usar APIs ni paquetes que exijan Dart 3.5+.
- Portal de pacientes (web + móvil): fase posterior.

## Stack
Angular 22.3 standalone con signals (sin SSR), Angular Material 22.3 (tema M3), TypeScript, SCSS, Vitest + jsdom, ESLint (angular-eslint). Node 22 (`.nvmrc`), npm 10. La web pasó de Flutter Web a Angular el 2026-12-01; el móvil sigue en Flutter.

## Comandos
```bash
npm ci
npm start                          # http://localhost:8080 (único origen que permite el CORS del backend)
# En local `public/config.json` apunta a la API en http://localhost:3001/api/v1 (el 3000 lo usa otro servicio de esta Mac)
npm run lint -- --max-warnings=0   # igual que CI
npm run test:ci                    # pruebas sin watch
npm run build                      # dist/dentapp-web/browser
```
CI (`.github/workflows/ci.yml`): `npm ci`, lint sin warnings, `test:ci`, build y `npm audit --omit=dev --audit-level=high`. Deja todo eso en verde antes de abrir un PR.

## Estructura
- `src/app/core/`: configuración en tiempo de ejecución (`public/config.json` → `apiUrl`, validación fail-secure: fuera de localhost solo `https`) y servicio de health.
- `src/app/shared/`: componentes reutilizables (`dentapp-state` para carga/error/vacío/éxito, iconos SVG).
- `src/app/core/auth/`: `AuthService` (estado en signals), `authInterceptor`, guards, `InactividadService`. `core/http/`: `Api` (cliente con la URL validada), errores de API → textos (`mensajeError`), timeout de 15 s. `core/usuarios`, `core/auditoria`: servicios de la API.
- `src/app/shared/`: además `campo` (campo de formulario con etiqueta/error/mostrar contraseña), `aviso` (banner icono+texto), `dialogos/` (confirmar genérico, contraseña temporal, inactividad).
- `src/app/features/<pantalla>/`: una carpeta por pantalla (`inicio`, `acceso`, `cuenta` —datos, contraseña, sesiones, apariencia—, `administracion`, `sistema`).
- `public/`: `config.json`, fuentes Roboto locales, favicon.
- `docs/design/design-system.md`: sistema de diseño (tokens, layout, estados, accesibilidad). Síguelo en toda pantalla nueva.

## Auth (módulo Auth y usuarios)
- Access token **solo en memoria** (signal de `AuthService`); el refresh token va en cookie HttpOnly `dentapp_rt`. Nunca tokens, códigos ni claves en storage, consola ni URL. `localStorage` solo guarda `dentapp.dispositivoId` (UUID, no secreto).
- `withCredentials: true` únicamente en `/auth/mfa/activacion`, `/auth/mfa/verificacion`, `/auth/refresh`, `/auth/logout` y `POST /agenda/google/conexion` (el navegador no guarda la cookie entre orígenes sin él); el resto de llamadas no lo usa.
- Interceptor: añade `Bearer` a la API; **solo** ante 401 `SESION_INVALIDA` renueva (single-flight por pestaña + `navigator.locks('dentapp-refresh')`; si otra pestaña ya renovó, reutiliza su token) y reintenta **una vez**. Nunca refresca en `/auth/login`, `/auth/mfa/*` ni `/auth/refresh`; un 401 `PASSWORD_ACTUAL_INCORRECTA`/`CODIGO_INVALIDO` jamás expulsa. 403 `CAMBIO_PASSWORD_REQUERIDO` → cambio obligatorio.
- `BroadcastChannel('dentapp-auth')`: comparte el token renovado y propaga el cierre de sesión a las demás pestañas.
- Arranque: `sesionGuard` restaura la sesión por cookie; red caída o 5xx va a `/sin-conexion` (no a login). Cada carga completa hace un `POST /auth/refresh`: sin cookie responde 401 `SESION_INVALIDA` (esperado en la pantalla de login) y el API lo limita a 10 por minuto (429, igual que el login); al recargar muchas veces seguidas (pruebas con Playwright) aparece el 429, no es una carrera.
- Rutas: públicas `/iniciar-sesion`, `/mfa/*`, `/sin-conexion`; `/cambiar-password-temporal` (única permitida con contraseña temporal); protegidas por `sesionGuard`: `/`, `/cuenta/*`; `/administracion/usuarios*` (DOCTOR, ENCARGADA); `/administracion/agenda/*` (DOCTOR, ENCARGADA); `/administracion/bitacora` (solo DOCTOR). Ocultar en el menú es comodidad: el API revalida.
- `?volver=` solo con rutas internas conocidas (`rutaInternaSegura`). Textos de error: siempre por `mensajeError`, nunca el `mensaje` crudo del servidor.
- Seguridad de despliegue: build sin scripts inline (`inlineCritical: false`), verificado con CSP estricta `script-src 'self'`; las cabeceras que debe poner el servidor (CSP, HSTS, nosniff, Referrer-Policy, Permissions-Policy, no-store en `index.html` y `config.json`) están en el README. Modo local = `npm start` en 8080.
- Cierre de sesión: se limpia lo local primero y luego se revoca en el servidor; si falla por red/5xx, el login ofrece reintentar. El portapapeles con secretos se intenta vaciar a los 60 s.
- Aviso de inactividad a los 28 min (cuenta regresiva de 2 min por tiempo real) y latido máximo cada 5 min; la actividad se comparte entre pestañas por `BroadcastChannel`.

## Agenda: configuración (solo web de administración)
- La agenda en sí es solo móvil; la web solo configura. `/administracion/agenda/{horario,doctores,bloqueos,sillones,montos,catalogos}` (DOCTOR y ENCARGADA; ítem «Agenda» del menú, `core/navegacion.ts`). `AgendaShell` carga `GET /agenda/configuracion` una vez (`AgendaConfigStore`) y las pestañas lo comparten; tras guardar se llama `recargar()`.
- `core/agenda/AgendaService` (contrato: `DentApp-BackEnd/docs/api/agenda.md` §4): solo los **bloqueos** llevan `opId` (UUID v4; en DELETE va en la query; `revalidar` lleva además `versionEsperada`) y el `id` del cliente al crear; la pantalla los conserva con `Intencion` (se reutilizan al reintentar con el mismo contenido y se renuevan al editar o tras un éxito). Horarios, sillones, montos y catálogos **no** llevan `opId` (el servidor rechaza campos desconocidos) y su DELETE solo lleva `versionEsperada`. Todo comando envía `X-Dispositivo-Id`; las escrituras llevan `versionEsperada` (409 `VERSION_DESACTUALIZADA` → banner «Cargar los datos nuevos»). Textos de error en `errores-agenda.ts`.
- Horas: `mat-select` cada 15 min en 12 h con a. m./p. m. (`shared/util/horas.ts`), nunca `type="time"`. Dinero: centavos enteros y texto «Q 1,234.50» (`shared/util/moneda.ts`), el API recibe «200.00». Fechas de bloqueos en `America/Guatemala` (`instanteLocal`).
- Campos con tope de longitud: `<dentapp-campo [maxlength] [contador]>` muestra «n/máx» (visual) y avisa «Máximo N caracteres.» al llegar al tope. Los formularios de alta (`<form (ngSubmit)>` con `FormsModule`) llaman a `NgForm.resetForm()` tras guardar; si no, el campo vacío conserva el error «Escribe un nombre.». El interruptor (`mat-slide-toggle`) tiene anillo de foco propio en `styles.scss`.
- Pestaña «Google» (`/administracion/agenda/google`): solo **importación única** de los eventos de Google como bloqueos (sin espejo DentApp→Google; contrato `DentApp-BackEnd/docs/api/agenda.md` §15). Flujo: `POST /conexion` (única llamada con `withCredentials`; la web solo navega a una URL `https://accounts.google.com`) → regreso `?resultado=&motivo=&aviso=` (listas cerradas, se limpian de la URL) → `PUT /calendarios` (modo `POR_DOCTOR|CLINICA`) inicia la importación → sondeo de `GET /` cada 5 s en PENDIENTE/EN_CURSO → `TERMINADA` («Importación completada el …», el servidor revoca el permiso; sin volver a importar). Reintentar solo en FALLIDA con conexión; si quedó a medias por `DESCONECTADA` se vuelven a elegir calendarios (el PUT reanuda). Estilo v2: «Conectar con Google» es la única acción rellena.
- Sillones y catálogos se desactivan, nunca se borran; «Otro» es fijo al final. Las pantallas con formulario usan `sinGuardarGuard` (¿Salir sin guardar?, también `beforeunload`). Un 409 de versión en una acción puntual recarga el store, cierra el diálogo y avisa (`ejecutarOConflicto`). Utilidades de prueba en `src/testing/`.

## Expediente del paciente (web, W1a)
- Rutas bajo `sesionGuard`: `/pacientes` (buscador; ítem «Pacientes» del menú para todo el personal) y `/pacientes/:id/{datos|historia|notas|citas|plan|cuenta}` + `/historia/versiones` (solo DOCTOR, `rolGuard`). `plan` y `cuenta` los implementa W1b (sección siguiente); sin pestaña de archivos (decisión del CTO: solo foto de perfil). Especificación: `docs/design/expediente.md` (sección «Decisiones del CTO» prevalece); contrato: `docs/api/lanzamiento.md` §3–§4.
- `core/pacientes/`: `PacientesService`, `HistoriaService`, `NotasService` (HTTP tipados), `ExpedienteStore` (perfil en memoria compartido por las pestañas; `limpiar()` al salir), `expediente.util` (permisos por rol, DPI, teléfono, saldo, piezas FDI), `historia-esquema` (formulario 1 como tabla; límites replicados de `historia-v1.ts` del backend), `errores-expediente`, `notas-validacion`.
- Roles (comodidad de UI; el API revalida y el 403 solo es respaldo con mensaje): DOCTOR edita historia y escribe notas/adendas y ve versiones; ENCARGADA y ASISTENTE leen historia y notas; los tres editan perfil, tutores y foto. DPI: DOCTOR/ENCARGADA lo ven completo; ASISTENTE lo recibe enmascarado y **nunca se desenmascara ni se reenvía**; la asistente solo puede registrarlo si el paciente no tiene DPI.
- Tutores: `PUT /tutores` reemplaza la lista y borra el DPI de los tutores que no lo traen; por eso la ASISTENTE (que solo ve tutores con DPI enmascarado) no puede editar tutores si alguno tiene DPI.
- Comandos: `PATCH /pacientes/:id` lleva `opId` (se reutiliza si se reintenta el mismo contenido) y `X-Dispositivo-Id`; el resto de escrituras del expediente van sin `opId` (usan `versionEsperada` o id de cliente). 409 `VERSION_DESACTUALIZADA` conserva lo escrito y «Recargar» trae la versión nueva sin borrar el borrador. Notas: texto/piezas solo 24 h (`editable`), después adenda; la visibilidad «Compartida» solo por el diálogo de confirmación (`confirmado: true`). Límites reales del DTO: búsqueda ≥ 3 caracteres, adenda ≤ 2 000, comentario ≤ 4 000, detalle de antecedente ≤ 300.
- Foto: se pide `GET /archivos/:id/contenido` (no la URL prefirmada) y se muestra como `data:` URL, porque la CSP solo permite `img-src 'self' data:`. Nada de datos de pacientes en consola, storage ni URL (el texto de búsqueda tampoco); los títulos de pestaña no llevan el nombre.
- Pruebas: `vitest.config.ts` sube `testTimeout` a 20 s (Material en jsdom supera los 5 s por defecto bajo carga en la Mac de desarrollo). Foto: solo se muestran blobs `image/jpeg|png`. Un `DPI_DUPLICADO` solo revela el nombre del otro paciente a DOCTOR/ENCARGADA.
- Cualquier `<form (ngSubmit)>` necesita `FormsModule` (sin él el envío recarga la página); `matInput` necesita `MatInputModule` (sin él falla en ejecución, no en compilación).

## Plan, Cuenta y Catálogo de tratamientos (web, W1b)
- Rutas: `/pacientes/:id/plan` y `/cuenta` (todo el personal) y `/administracion/tratamientos` (DOCTOR y ENCARGADA; ítem «Tratamientos» del menú). Código: `core/pacientes/{plan,cuenta,tratamientos}.service`, `plan.models`, `plan.util` (permisos por rol `permisosPlan`, dinero con signo, montos de línea), `cuenta.util`, `errores-plan`; UI en `features/pacientes/{plan,plan-dialogos,linea-dialogo,cuenta,abono-dialogo}` y `features/administracion/tratamientos/`. Compartidos nuevos: `dentapp-monto-campo` (Q, `inputmode=decimal`, 2 decimales) y `shared/util/errores-campos.ts` (`ponerErrores`).
- Contrato real = código de la rama `feat/b2-plan` (aún sin fusionar; si el contrato difiere, manda el código). Diferencias detectadas: los topes llegan como 422 `MONTO_INVALIDO` (no `CARGO_TRATAMIENTO_MAXIMO`/`PAGO_MONTO_MAXIMO`; se aceptan ambos); nombre de tratamiento ≤ 80 (el diseño decía 100); el abono responde con el comando de agenda (`entidades.pagos[0].id`); el PDF se nombra `plan-{fecha}.pdf` sin datos del paciente.
- Reglas: monto del abono **sin tope por saldo y de cualquier monto hasta Q 20,000 por pago** (también la ASISTENTE); cargo de tratamiento ≤ Q 150,000; precio/descuento de una línea solo DOCTOR/ENCARGADA y con motivo (3–200) si el precio ≠ catálogo o hay descuento; líneas editables solo con plan PROPUESTO/ACEPTADO y línea PENDIENTE; Corregir y Reactivar solo DOCTOR/ENCARGADA; reemplazar un comprobante existente solo DOCTOR/ENCARGADA. Medios: enum `MedioPago` (EFECTIVO, TRANSFERENCIA, DEPOSITO, TARJETA, OTRO); referencia obligatoria salvo efectivo (≤ 60). Fecha de pago: no futura y ≤ 60 días atrás (se envía el instante: ahora si es hoy, mediodía de Guatemala si no). Todo en centavos enteros; el cliente solo previsualiza `precio − descuento`, los totales los da el API.
- Comandos: todos con `opId` (UUID v4) y `X-Dispositivo-Id`; el `opId` (y el `id` del plan/abono) se reutiliza al reintentar el mismo contenido (`Intencion`) y se renueva tras `OP_ID_EN_USO` o un éxito. 409 de versión/transición/línea → se recarga la lista de planes y se avisa. Cada comando devuelve el `Plan` completo, que reemplaza al anterior.
- Huecos del backend (pendientes, la UI los rodea): (1) no hay lista de doctores para la ASISTENTE (`/agenda/configuracion` es solo de gestores) → solo DOCTOR/ENCARGADA crean planes y eligen «realizada por»; (2) el catálogo `MOTIVO_RECHAZO_PLAN` es solo de gestores → solo ellos rechazan; (3) las filas de `estado-cuenta` no traen el id del pago ni si tiene comprobante → el comprobante solo se adjunta justo al registrar el abono (no hay «Ver comprobante», «Registrar pago a cargo» ni «Anular pago» por fila).
- PDF: `GET /planes/:id/pdf` como blob; solo se descarga si el tipo es `application/pdf`; la URL del blob se libera a los 10 s.

## Portal del paciente (web, W3)
- Rutas bajo `/portal/*` y `/p/:slug*` (públicas `/p/:slug`, `/p/:slug/registro`, `/portal/entrar`, `solicitar-borrado`, `eliminar-cuenta`, `cuenta-eliminada`, `sin-conexion`; con sesión: `/portal` inicio, `acceso`, `avisos`, `mi-cuenta`, y con paciente/clínica elegidos `citas`, `apartar`, `citas/:id/comprobante`, `mis-datos`, `historia`, `evolucion`, `plan`, `estado-de-cuenta`; `cambiar-password` es la única permitida con contraseña temporal). Especificación: `docs/design/portal.md` («Decisiones del CTO» prevalece); contrato: `docs/api/lanzamiento.md` §6–§9 (si difiere, manda el código de `DentApp-BackEnd/src/modules/portal`). Código: `core/portal/*`, `features/portal/*`, utilidades de prueba en `src/testing/portal.ts`.
- **Sesión del paciente separada de la del personal**: `PortalSesionService` (otro token en memoria, cookie HttpOnly `dentapp_prt` con Path `/api/v1/portal/auth`, `BroadcastChannel('dentapp-portal')`, `navigator.locks('dentapp-portal-refresh')`) y `portalInterceptor`. `withCredentials` solo en `/portal/auth/login|refresh|logout`. `auth.interceptor.ts` ignora `/portal/*` (una línea); `app.ts`/`app.html` no pintan el encabezado ni el «Cargando…» del personal en `/portal` y `/p` (`esPortal`), porque nadie llama a `AuthService.iniciar()` ahí y el estado `cargando` no termina nunca.
- El mensaje `sesion` del `BroadcastChannel` lleva el `sub` (cuenta) del token: si no coincide con el de la pestaña, se limpia lo local (sesión y avisos) y se vuelve a `/portal/entrar`. Toda carga asíncrona del portal descarta respuestas viejas (`crearCarga`, turnos en `portal-apartar` y `portal-comprobante`, generación en `PortalNotificacionesService`); una cita apartada pasada sin resolver aparece en «Próximas».
- Solo un 401 `SESION_INVALIDA` renueva y reintenta una vez; `PASSWORD_ACTUAL_INCORRECTA` y `CREDENCIALES_INVALIDAS` nunca renuevan ni cierran la sesión. 403 `CAMBIO_PASSWORD_REQUERIDO` → cambio obligatorio. Inactividad: aviso a los 28 min, cierre a los 30; latido máximo cada 5 min (`GET /portal/cuenta`).
- El `enlaceId` activo (paciente + clínica) vive **solo en memoria** (nada de datos de salud ni ids en storage/URL); con varios enlaces (tutores) el selector de `PortalLayout` y `PortalInicio` obliga a elegir (`portalContextoGuard`). Los títulos de pestaña no llevan datos del paciente. 404 uniforme = «no encontrado» (sin distinguir causa); 429 sin `Retry-After` = espera de 30 s con cuenta regresiva (`crearEspera`); todo texto de error sale de `portal-errores.ts` por código (nunca el `mensaje` del servidor). Fechas dd/mm/aaaa y 12 h a. m./p. m. en `America/Guatemala`.
- Citas: la cita apartada nace SOLICITADA y no se confirma sola; una apartada cuya hora ya pasó se muestra «Pendiente de confirmar por la clínica» (nunca vencida ni cancelada) y no admite comprobante. Comprobante: JPEG/PNG ≤ 5 MB validado en el cliente (tipo, tamaño y firma) y multipart con nombre fijo; la vista previa es una URL `data:` (la CSP solo permite `img-src 'self' data:`, no `blob:`). `opId`/`id` de la cita se reutilizan al reintentar el mismo contenido (`Intencion`).
- Huecos del backend (la UI los rodea): (1) no existe `GET /planes/:id/pdf` del portal → sin botón «Descargar PDF»; (2) `/portal/notificaciones` y `/leidas` son del bloque B5 (no están en `main`): `PortalNotificacionesService` está aislado, falla en silencio y la pantalla de avisos dice «No tienes avisos» ante un 404; (3) no hay endpoint que entregue las versiones de términos/privacidad: se envían las constantes `TERMINOS_VERSION`/`PRIVACIDAD_VERSION` (`'1'`, igual al default del servidor) y los textos/enlaces legales están pendientes de negocio; (4) los componentes `SaldoResumen`/`DineroTexto`/`EstadoVista` citados en el brief no existen: se reutilizan `dentapp-state`, `dentapp-aviso`, `dentapp-campo`, `dentapp-monto-campo` y las utilidades de `core/pacientes`.

## Reglas
- **KISS**: la solución más simple que cumpla el requisito; reutiliza Angular Material antes de crear componentes propios.
- **OWASP Top 10** e ISO 27001/27799 aplicables (son datos de salud): sin secretos en el código ni en `config.json`, sin datos de pacientes en consola ni en mensajes de error, sin `innerHTML` con datos sin sanear.
- **Estilo minimalista, paleta dental** (sistema de diseño v2, ver sección siguiente). Usa los tokens `var(--dentapp-*)`; no colores sueltos.
- **100 % offline en ejecución**: nada de CDN ni Google Fonts; fuentes e iconos van empaquetados.
- Accesibilidad WCAG 2.2 AA: etiquetas visibles, foco visible, estado nunca indicado solo por color.
- Mantén el override `sass-embedded` 1.97.0: la Mac de desarrollo usa macOS 12 (ver README para la condición de retiro).

## Despliegue (decidido por Kevin el 2026-12-17)
Render Static Site (`render.yaml`: reescritura SPA a `index.html`, CSP estricta con `connect-src` solo a `https://api.<DOMINIO>`, HSTS, `no-store` en `index.html`/`config.json`) detrás de Cloudflare; elegido sobre Cloudflare Pages por usar el mismo proveedor y flujo que la API. `npm run build:render` = `ng build` + `scripts/generar-config.mjs`, que escribe `config.json` desde `API_URL` (falla si no es https). `<DOMINIO>` pendiente: se sustituye en `render.yaml` antes de aplicar el Blueprint. Guía: `DentApp-BackEnd/docs/despliegue.md`.

## Sistema de diseño v2 y temas (2026-12-17, pedido de Kevin)
- Minimalista: botones **outline por defecto** (`mat-stroked-button`, borde y texto `primary`); **una sola acción rellena** (`mat-flat-button`) por pantalla o diálogo, la que completa la tarea. Cancelar/terciarias en texto (`mat-button`). Acciones secundarias de tabla: `class="btn-neutro"`; destructivas en pantalla: `class="btn-peligro"` (outline `error`); el relleno `error` solo dentro del diálogo de confirmar. Densidad `0`, tarjetas sin sombra con borde `divider`, filas de tabla de 56 px, 44 px de área táctil.
- Temas **Sistema (por defecto) / Claro / Oscuro** en Cuenta → Apariencia (`/cuenta/apariencia`, `mat-radio-group`, cambio inmediato). Preferencia solo en el dispositivo: `localStorage['dentapp.tema']` = `sistema|claro|oscuro`; nunca va al servidor y no se borra al cerrar sesión. `public/tema.js` (externo, CSP `script-src 'self'`) fija `data-tema` en `<html>` antes de pintar; `core/tema/tema.service.ts` lo mantiene (cambios en vivo, otras pestañas, anuncio «Tema oscuro activado.»).
- Tokens en `styles.scss`: `--dentapp-*` definidos con `light-dark(claro, oscuro)`; `color-scheme: light dark` en `html` y `html[data-tema='claro'|'oscuro']` lo fuerza. `mat.theme` con `theme-type: color-scheme` y los roles `--mat-sys-*` se enlazan a los tokens. Primario: `#0B7480` claro, `#5CC0CD` oscuro; fondo `#F4F8F8` / `#0D1B1F`; superficie `#FFFFFF` / `#14262B`. Estado nunca solo por color; texto sobre avisos siempre `ink`.
- Nombres semánticos alias: `--dentapp-text`, `--dentapp-text-muted`, `--dentapp-border-control`, `--dentapp-surface-alt` (= `primary-container`).

## Mantener el contexto
Cuando se tome una decisión de producto o arquitectura (nueva pantalla o módulo, cambio de stack, regla de negocio, versión fijada), actualiza este `CLAUDE.md` en el mismo commit que la implementa. Si la decisión afecta al backend o al móvil, actualiza también el `CLAUDE.md` de ese repo. Mantenlo corto: lo que se deduce del código no va aquí.

## Flujo de trabajo
Decidido por Kevin el 2026-12-02:
- Al terminar cada tarea: commit en una rama nueva (nunca directo a `main`), push y PR. Commits y PR en español.
- Cuando cambie una decisión de producto o arquitectura, un comando o una dependencia, actualiza este `CLAUDE.md` en el mismo commit.
- Kevin autoriza mergear cada PR cuando su CI está en verde y la revisión independiente lo aprobó. Force-push, despliegues y push directo a `main` siguen necesitando su aprobación explícita.
