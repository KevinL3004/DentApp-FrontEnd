# UI web: inicio (dashboard) y pantallas de acceso

Estado: propuesta de diseño, no implementada ni probada con usuarios. Base: `docs/design/design-system.md` (tokens `--dentapp-*`, `dentapp-state`, `mat-card` outlined). Sustituye la §6 de ese documento (hoy `inicio.ts` solo muestra el estado del servicio; ese chequeo pasa al pie, ver 1.7).

## 1. Inicio (`/`, ruta protegida, título "Inicio · DentApp")

### 1.1 Datos
`GET /inicio/resumen` (una sola llamada, al abrir y con "Actualizar"). Campos: usuario, clinica, hoy (con proximasCitas máx. 5), pendientes, finanzas? (opcional), pacientes, semana[7].
Regla: **un bloque ausente en la respuesta no se renderiza** (la UI no decide permisos; el API ya filtra por rol). Así `finanzas` aparece solo si viene.

### 1.2 Encabezado (no es tarjeta)
- `h1`: saludo por hora local del navegador: 05:00-11:59 "Buenos días", 12:00-18:59 "Buenas tardes", 19:00-04:59 "Buenas noches" + tratamiento + nombre. Ejemplo: "Buenos días, Dra. Pérez". Tratamiento: DOCTOR con "Dr./Dra." solo si el API entrega el género/título; si no, solo el nombre ("Buenos días, Ana"). Asistentes: solo nombre.
- Línea secundaria (ink-muted): "{nombre de clínica} · {fecha larga}", p. ej. "Clínica Sonrisa · miércoles 30 de diciembre de 2026" (`Intl` es-GT, zona America/Guatemala).
- A la derecha (≥768): botón text "Actualizar" con icono refresh; debajo/junto, "Actualizado a las 08:14" (ink-muted 14 px).

### 1.3 Orden de tarjetas (prioridad = lo que exige acción hoy)
1. **Citas de hoy** (ancho completo): 3 cifras en fila (Pendientes / Atendidas / Canceladas, con total "N citas hoy") + lista "Próximas citas" (máx. 5): hora (`h:mm a. m.`), paciente, motivo, chip de estado (texto + icono, no solo color), sillón si viene. Cada fila es enlace a la cita en la agenda. Pie: enlace "Ver agenda completa" (`/agenda`).
2. **Pendientes por atender**: hasta 3 filas, cada una enlace con contador (badge con texto): "Comprobantes por revisar" (portal > comprobantes), "Solicitudes de acceso al portal" (portal-admin), "Trabajos de laboratorio pendientes" (laboratorio). Contador 0 → fila atenuada con "Al día" (check) y sigue siendo enlace.
3. **Finanzas** (solo si `finanzas`): "Cobrado hoy", "Cobrado este mes", "Saldo pendiente total", valores `Q 1,250.00` (`Intl` es-GT, moneda GTQ; cifras con `font-variant-numeric: tabular-nums`). Enlace "Ver pagos".
4. **Pacientes**: "Nuevos este mes" y "Pacientes activos". Enlace "Ver pacientes" (`/pacientes`).
5. **Citas de la semana** (gráfico, ver 1.6).

### 1.4 Responsive (breakpoints del sistema 360 / 768 / 1280)
- 360-767: una columna en el orden de 1.3; tarjetas a ancho completo; cifras de "Citas de hoy" en 3 columnas compactas (si el texto se desborda a 200 %, apilar). Botón "Actualizar" pasa a línea propia, alto 48 px.
- 768-1279: cuadrícula de 2 columnas (`gap` 16 px); "Citas de hoy" y "Citas de la semana" ocupan 2 columnas; Pendientes + Finanzas/Pacientes en 1 columna cada una.
- ≥1280: contenido `max-width: var(--dentapp-content-max)` (1120 px), 3 columnas: "Citas de hoy" 2 col + "Pendientes" 1 col; fila 2: Finanzas, Pacientes, (vacío si no hay finanzas → Pacientes y Semana se reacomodan con `grid auto-fit minmax(280px,1fr)`); Semana a 2 col.
- Implementación sugerida: CSS grid con `repeat(auto-fit, minmax(280px, 1fr))`, sin alturas fijas; sin scroll horizontal.

### 1.5 Qué ve cada rol (decide el API; la UI solo oculta lo ausente)
| Bloque | DOCTOR | ASISTENTE_ENCARGADA | ASISTENTE |
|---|---|---|---|
| Citas de hoy / semana / pacientes | sí | sí | sí |
| Pendientes (3 filas) | solo las que el API envíe | todas | solo las que el API envíe |
| Finanzas | por definir con negocio (supuesto: DOCTOR y ENCARGADA) | por definir | no |
Supuesto declarado: reglas de arriba son propuesta; confirmar con el dueño qué roles ven finanzas. Si un pendiente no viene, su fila no se muestra (no se muestra "0").

### 1.6 Gráfico "Citas de la semana"
- Barras verticales simples en HTML/CSS (sin librería): 7 columnas, etiqueta de día abreviado ("lun", "mar"…) + cifra encima de cada barra (no depender de tooltip). Barra de hoy con borde 2 px `--dentapp-primary` y etiqueta "hoy"; resto `--dentapp-primary` al 55 % o `--dentapp-primary-container` con borde (contraste de objeto >= 3:1 contra la superficie).
- Altura proporcional al máximo de la semana; máx. 0 → todas las barras mínimas 4 px y texto "Sin citas esta semana".
- Accesible: el contenedor es `role="img"` con `aria-label` resumen ("Citas de la semana: lunes 4, martes 6, …") y, **además**, una `<table>` visualmente oculta (`.cdk-visually-hidden`) con columnas Día / Citas; alternativa visible: botón text "Ver como tabla" que alterna la tabla (`aria-expanded`). Sin animaciones (respeta `prefers-reduced-motion`).

### 1.7 Pie
Estado del servicio actual (`HealthService`) baja a una línea discreta al final: "Conectado al servidor" / "Sin conexión" con icono. Si el resumen falla por red, ya no hace falta repetirlo arriba.

### 1.8 Estados
Usar `dentapp-state` (un único host estable, foco en `tabindex -1`).
- **Cargando**: skeleton por tarjeta (bloques `--dentapp-divider`, sin shimmer si `prefers-reduced-motion`); región con `role="status"` `aria-busy="true"` y texto oculto "Cargando tu resumen…". El saludo se puede mostrar ya con el nombre del token si existe.
- **Error**: `dentapp-state` kind error, título "No se pudo cargar el resumen", mensaje "Revisa tu conexión e inténtalo de nuevo.", botón **Reintentar** (devuelve foco al host). 401/sesión expirada → flujo normal de login; 403 → `sin-acceso`. Sin detalles técnicos.
- **Vacío (sin citas hoy)**: dentro de "Citas de hoy": icono neutro + "No hay citas para hoy" + botón tonal "Agendar una cita" (solo si el rol puede crear). Cifras en 0 siguen visibles.
- **Parcial**: si una tarjeta no tiene datos, se omite; nunca tarjeta vacía.
- **Éxito de refresco**: texto "Actualizado a las HH:mm" en `aria-live="polite"`.

### 1.9 Accesibilidad (WCAG 2.2 AA)
- Un solo `h1` (saludo); cada tarjeta con `h2`; secciones como `<section aria-labelledby>`.
- Cada tarjeta/fila-enlace es un `<a>` real (no `div` clicable), nombre accesible completo ("Comprobantes por revisar: 3"), área >= 44 px de alto, foco `3px solid var(--dentapp-focus)`.
- Estados de cita: icono + texto (Pendiente, Atendida, Cancelada); colores solo de `--dentapp-warning|success|error` y sus `-bg`.
- Cifras grandes 28/36 w500; resto 16/14 según escala. Soporta zoom/texto 200 %.
- No verificado: contraste y lector de pantalla reales (pendiente de implementación + Playwright `browser_snapshot` + axe).

### 1.10 Tokens
Solo los existentes: `--dentapp-surface|bg|border|divider|ink|ink-muted|primary|primary-container|success(-bg)|warning(-bg)|error(-bg)|space-*|radius-md|focus`. Tarjeta = `mat-card` outlined, radio 12, sin sombra. No se crean colores nuevos.

## 2. Pantallas de acceso

Todas con la misma tarjeta `.acceso__tarjeta` de `login.ts` (reutilizar estilos, `dentapp-campo`, `dentapp-aviso`, `dentapp-state`). Un `h1` por pantalla, un solo botón relleno.

### 2.1 Login del personal (`/iniciar-sesion`)
Añadir bajo el campo contraseña, alineado a la derecha, enlace text "¿Olvidaste tu contraseña?" → `/recuperar-password`. Aplica al personal (no al portal de pacientes).
Tras el login, si el dispositivo no es de confianza se pide el código de verificación (flujo MFA actual) con casilla nueva en `mfa-verificar`: "Confiar en este dispositivo durante 90 días" (marcada por defecto no; recomendar sin marcar en equipos compartidos; ayuda: "No la marques en computadoras compartidas.").

### 2.2 Recuperar contraseña (`/recuperar-password`, título "Recuperar contraseña · DentApp")
- `h1` "Recuperar contraseña". Texto: "Escribe el correo de tu cuenta y te enviaremos un enlace para crear una contraseña nueva."
- Campo "Correo electrónico" (`type=email`, `autocomplete=email`, requerido; error "Escribe un correo válido."). Botón relleno "Enviar enlace"; enlace text "Volver a iniciar sesión".
- Enviando: botón `aria-disabled` + progress-bar, texto "Enviando…".
- Éxito **siempre genérico** (exista o no el correo): `dentapp-state` success, título "Revisa tu correo", mensaje "Si el correo corresponde a una cuenta, te enviamos un enlace para restablecer tu contraseña. El enlace vence en 30 minutos. Revisa también la carpeta de spam." + botón "Volver a iniciar sesión". Foco al título.
  (30 minutos: vida real del token del API.)
- Errores: red → "No se pudo enviar. Inténtalo de nuevo." con reintento; demasiados intentos (429) → "Hiciste muchas solicitudes. Espera unos minutos e inténtalo de nuevo." Nunca revelar si el correo existe.

### 2.3 Restablecer contraseña (`/restablecer-password?token=...`; el token se lee y se quita de la URL con `replaceUrl`)
- `h1` "Crear contraseña nueva". Campos: "Contraseña nueva" y "Confirmar contraseña nueva" (mostrar/ocultar con botón de nombre accesible, `autocomplete=new-password`).
- Reglas visibles, reutilizando el patrón de `cambio-password.ts`: "Mínimo 12 caracteres. Una frase larga es mejor… No uses tu nombre ni tu correo." + contador "Longitud: N de 12 como mínimo." Errores: "Usa al menos 12 caracteres.", "Máximo 128 caracteres.", "Las contraseñas no coinciden." (en `aria-live` polite, texto bajo el campo).
- Botón relleno "Guardar contraseña nueva".
- Estados: validando enlace al abrir (cargando "Comprobando el enlace…"); **enlace inválido/expirado** → `dentapp-state` error, título "El enlace ya no es válido", mensaje "Puede haber vencido o ya se usó. Pide uno nuevo.", botón "Pedir un enlace nuevo" (→ 2.2); **éxito** → state success "Contraseña actualizada" + "Ya puedes iniciar sesión con tu contraseña nueva." + botón relleno "Ir a iniciar sesión". Error de política del API (p. ej. contraseña comprometida) → texto bajo el campo, sin borrar lo escrito. Aviso adicional en éxito: "Cerramos tus sesiones abiertas por seguridad." (solo si el API las revoca).

### 2.4 Mis sesiones: "Dispositivos de confianza" (`features/cuenta/mis-sesiones.ts`)
Nueva sección bajo la lista de sesiones, `h2` "Dispositivos de confianza".
- Texto: "En estos dispositivos no se te pide el código de verificación hasta por 90 días. Quita un dispositivo si ya no lo usas o si lo perdiste."
- Lista (`<ul>`): por elemento, icono (computer / smartphone) + tipo en texto ("Web" / "Móvil"), descripción (p. ej. "Chrome en macOS"), "Último uso: 28 dic 2026, 15:40", "Vence: 25 mar 2027", botón text "Quitar" con `aria-label` "Quitar dispositivo Chrome en macOS". Si es el dispositivo actual, chip "Este dispositivo".
- "Quitar": `mat-dialog` de confirmación: título "¿Quitar este dispositivo?", cuerpo "La próxima vez que inicies sesión desde ahí se te pedirá el código de verificación.", botones "Cancelar" / "Quitar" (relleno). Éxito: snackbar "Dispositivo quitado."; error: "No se pudo quitar. Inténtalo de nuevo."
- Vacío: "No tienes dispositivos de confianza." Cargando/ error: `dentapp-state` (Reintentar).

## 3. Verificación pendiente (QA)
Capturas 360/768/1280, árbol de accesibilidad, tab-order, contraste real, lector de pantalla, Network sin dominios externos. Ninguna realizada.
