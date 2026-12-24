# UI del expediente del paciente (personal) — Lanzamiento

Sigue `docs/diseno/ui-sistema-v2.md` (v2): minimalista, outline por defecto, **una sola acción rellena por pantalla/diálogo**, tokens semánticos (`bg, surface, surface-alt, text, text-muted, border, divider, primary, success, warning, error, focus`), claro/oscuro/sistema, sin sombra en tarjetas, ≤ 3 bloques visibles en 360 px. Contrato: `docs/api/lanzamiento.md` §3–§5. Criterios: PE-*, PT-*, matriz G. Solo especificación; no se tocó código ni Figma. Contrastes: se heredan de v2 (verificados allí); lo demás *No verificado* (sin capturas ni lector de pantalla).
Roles: **D** = DOCTOR, **E** = ENCARGADA, **A** = ASISTENTE. Textos en español de Guatemala (Q 1,250.00; fechas `dd/mm/aaaa`).

## 0. Reglas transversales

**Breakpoints:** 360 (1 columna, pestañas con scroll horizontal, acciones en barra inferior fija o menú), 768 (1 columna ancha, formularios 560 px), 1280 (cabecera fija + contenido ≤ 960 px; plan y estado de cuenta usan tabla).
**Jerarquía de botones** (v2 §3): outline = normal; relleno = única acción que completa la tarea (Guardar historia, Registrar abono, Aceptar plan…); texto = Cancelar/Cerrar/Ver más; destructivo outline `error`, relleno `error` solo en el diálogo de confirmación. Máx. 2 botones por fila de tabla/lista; resto en «Más acciones» (`mat-menu` / `PopupMenuButton`).
**Dinero:** siempre string del API mostrado `Q 1,250.00`, alineado a la derecha, tipografía de cifras tabulares (`font-variant-numeric: tabular-nums`); el cliente no calcula totales (los da el API); saldo positivo = «Debe», negativo = «A favor» (texto, no solo color).
**Errores comunes (mensajes):**
| Respuesta | Mensaje (aviso `error-bg`, `role=alert`) | Acción |
|---|---|---|
| 403 `ACCESO_DENEGADO` / rol | «Tu rol no permite esta acción.» (no se muestra el control si el rol ya se conoce; el 403 es respaldo) | Cerrar |
| 404 | «No encontramos este paciente. Puede que ya no esté disponible.» | Volver al buscador |
| 409 `VERSION_DESACTUALIZADA` | «Otra persona modificó esto mientras lo editabas. Recarga para ver los cambios; tu texto se conserva abajo.» | **Recargar** (outline) conserva el borrador local en pantalla |
| 422 genérico | «Revisa los campos marcados.» + mensaje por campo | — |
| 429 | «Demasiados intentos. Espera un momento.» | Reintentar |
| 5xx / red caída (web) | «No se pudo cargar. Intenta de nuevo.» | Reintentar (outline) |
| 503 `ARCHIVO_NO_DISPONIBLE` | «La imagen no está disponible por ahora.» | Reintentar |
**Sin conexión (solo móvil):** pantallas del expediente son solo en línea (PE-17, RN-PE-06): **nada clínico se guarda en el teléfono**. Estado único `SinConexionExpediente` (componente `EstadoVista`, icono `cloud_off_outlined`): «Necesitas conexión para ver {la historia | las notas | el plan | el estado de cuenta}.» + botón outline «Reintentar». El **perfil** muestra los datos personales del caché de agenda (nombre, celular, edad) con aviso `surface-alt` «Sin conexión: mostrando datos básicos» y las demás pestañas muestran el estado anterior. Los botones de escritura quedan `aria-disabled` con ayuda «Necesitas conexión». Si la conexión cae durante un envío: no reintento silencioso salvo `opId` (mismo `opId` ⇒ resultado original); mensaje «No se pudo guardar. Tus datos siguen aquí; reintenta cuando haya conexión.» El borrador vive solo en memoria (no persistir texto clínico).
**Web sin conexión:** ya existe `/sin-conexion`; en el expediente se usa aviso inline + Reintentar.
**Carga:** `role=status` «Cargando…» (no se muestra si < 300 ms); esqueleto solo en lista de notas y estado de cuenta. **Vacío:** icono 40 px + frase + una acción outline (si el rol puede). **Éxito:** snackbar 5 s («Historia guardada.», «Abono registrado.»).
**Guardado con versión:** todo formulario mantiene `versionEsperada`; «Salir sin guardar» usa `sinGuardarGuard` (web) / `PopScope` + diálogo «¿Descartar cambios?» (móvil).
**Privacidad en pantalla (móvil):** `FLAG_SECURE` en historia y notas (propuesta del diseño §5.2; bloquea capturas). Los textos clínicos no van en `title`/`aria-label` de listas, ni en notificaciones, ni en logs. Auditoría de lectura la hace el API; la UI solo evita recargar innecesariamente (una petición por pestaña, caché en memoria de la pantalla, se descarta al salir).
**Accesibilidad común (WCAG 2.2 AA):** foco visible `focus` 3 px offset 2 (≥ 3:1); orden de foco = visual; objetivos ≥ 44 px web / 48 px móvil (2.5.8); todo icono con texto o `aria-label`/`Semantics`; estado nunca solo por color (icono + texto); cada campo con `<label>` visible (no solo placeholder); errores enlazados con `aria-describedby` y foco al primer campo inválido al enviar; mensajes dinámicos en `aria-live` (`status` éxito, `alert` error); `h1` único por pantalla; tablas con `<th scope>` y `<caption>` oculto; tamaño de texto 200 % sin pérdida (reflow 320 px); sin gestos obligatorios (arrastrar) — siempre alternativa por botón (2.5.7). Texto sobre fondos de aviso: `text`; el semántico solo en icono/borde.

## 1. Navegación y rutas

**Web (Angular, rutas propuestas, todas bajo `sesionGuard`, lazy `loadComponent`, `title: '… · DentApp'`):**
```
/pacientes                         Buscador (lista)
/pacientes/:id                     Expediente (cabecera + pestañas) → redirige a /datos
  /pacientes/:id/datos             Perfil
  /pacientes/:id/historia          Historia clínica (D edita; E/A leen)
  /pacientes/:id/historia/versiones   Historial de versiones (solo D)
  /pacientes/:id/notas             Notas de evolución
  /pacientes/:id/archivos          Fotos y archivos
  /pacientes/:id/plan              Planes (lista) → /plan/:planId detalle
  /pacientes/:id/cuenta            Estado de cuenta
  /pacientes/:id/citas             Citas del paciente (existente/ligadas a agenda)
/administracion/tratamientos       Catálogo (D, E)
```
La pestaña activa es un `mat-tab-nav-bar` con `routerLink` (cada pestaña = URL, el botón Atrás funciona). Pestañas visibles según rol: A no ve «Historia ▸ versiones»; **todas** ven Datos, Historia (lectura), Notas, Archivos, Plan, Cuenta, Citas. Catálogo: entrada «Tratamientos» en el menú de administración, visible solo para D y E.
**Móvil (go_router):** `/pacientes/:id` ya existe (`FichaPacientePage`): pasa a ser el expediente con `TabBar` (scrollable) con las mismas pestañas; subrutas `/pacientes/:id/{datos|historia|notas|archivos|plan|cuenta}`, `/pacientes/:id/plan/:planId`, `/pacientes/:id/editar` (ya existe). Catálogo **no existe en móvil** (administración solo web).
**Entradas:**
1. **Desde la cita** (agenda, móvil `/agenda/citas/:id`): botón texto «Ver expediente» junto al nombre del paciente → `/pacientes/:id/datos`. Atrás regresa a la cita.
2. **Desde el buscador:** móvil `BuscadorPage` (existente, `/agenda/buscar`) con `modo=elegir` mantiene su uso para citas; modo normal abre el expediente. Web `/pacientes`: campo «Buscar paciente» (nombre, celular o DPI), resultados en lista; tocar la fila abre `/pacientes/:id`.
3. **Web Inicio:** tarjeta/acceso «Pacientes» → `/pacientes`. Supuesto: la agenda calendario web no existe aún; cuando exista, su detalle de cita enlazará igual que el móvil.
4. Enlaces profundos: abrir `/pacientes/:id/...` sin sesión → login y regreso (comportamiento existente de `sesionGuard`). Paciente de otra clínica → 404 (mensaje arriba).
**Cabecera del expediente (fija, todas las pestañas):** foto 40 px (o iniciales), nombre completo (`h1`), edad, celular; a la derecha «Saldo: Debe Q x / Sin saldo / A favor Q x» como texto (solo si el perfil lo trae). Debajo, **franja de alertas médicas** (§3). En 360 px la cabecera se colapsa a 2 líneas y no es sticky (para no robar pantalla); la franja de alertas **sí** queda visible al entrar.

## 2. Buscador de pacientes

**Propósito:** ubicar a un paciente y abrir su expediente (o elegirlo al crear cita en móvil).
**Layout:**
```
Web 1280                              Móvil 360
┌ Pacientes            [Nuevo paciente]┐  ┌ Buscar paciente ──────┐
│ [🔍 Nombre, celular o DPI        ]   │  │ [ Nombre, celular o DPI ]│
│ ┌───────────────────────────────┐    │  │ Ana Pérez · 5555-1234   │
│ │ Ana Pérez   5555-1234  34 años│    │  │ DPI •••• •••• •0101     │
│ │ DPI •••• •••• •0101           │    │  │ ─────────────────────── │
│ └───────────────────────────────┘    │  │ [Nuevo paciente]        │
```
**Componentes:** `dentapp-campo` / `TextField` (búsqueda con debounce 300 ms, mín. 2 caracteres), `ListaPacientes` (fila 56 px, tarjeta `surface` + `divider`), `dentapp-state`/`EstadoVista`.
**Acciones:** «Nuevo paciente» (outline; en estado vacío de búsqueda se vuelve la acción, sigue siendo outline). Tocar fila = abrir. Sin acciones por fila.
**Por rol:** igual para D/E/A. **DPI en lista y búsqueda siempre parcial `•••• •••• •0101` para todos** (PE-03); el completo solo en el perfil y solo D y E.
**Estados:** inicial «Escribe al menos 2 letras o un celular para buscar.»; vacío «No encontramos pacientes con “texto”.» + «Nuevo paciente»; carga; error 5xx con Reintentar; sin conexión (móvil): la búsqueda de agenda es local (caché) y sigue funcionando; se muestra aviso «Búsqueda en datos guardados» si el dato es del caché.
**A11y:** `role=search`; resultados en `<ul>` con `aria-live=polite` «N resultados»; fila es un único enlace (nombre + celular + edad como texto accesible; DPI parcial se lee como «DPI terminado en 0101»). Búsqueda por DPI: el texto escrito no se registra en la URL.

## 3. Perfil del paciente (pestaña Datos)

**Propósito:** ver/editar datos personales, tutores, alertas y un resumen económico.
**Layout (móvil 360 apilado; web 1280 dos columnas Datos | Resumen):**
```
[Foto] Ana Pérez · 34 años · 5555-1234              Saldo: Debe Q 450.00
┌ ⚠ Alertas médicas: Alergia a penicilina · Diabetes · Anticoagulantes ┐   (warning-bg)
┌ Datos personales ─────────────────────[Editar]┐ ┌ Resumen ───────────┐
│ DPI 2345 67890 0101 (A: •••• •••• •0101)      │ │ Planes activos: 1   │
│ Correo, ocupación, estado civil, municipio    │ │ [Ver plan] [Ver cuenta]
├ Tutores (solo menores) ───────────────[Editar]┤ └────────────────────┘
│ María Pérez · Madre · 5555-9999               │
```
**Componentes:** `AlertasMedicasFranja` (nuevo), `dentapp-aviso` (warning), tarjeta datos con lista clave-valor (`<dl>`), `FotoPaciente` (nuevo: avatar + «Cambiar foto»), `dentapp-campo`, `mat-select`/`DropdownMenu` de municipio con búsqueda (catálogo `/catalogos/municipios`, agrupado por departamento), `mat-radio` estado civil.
**Acciones:** «Editar datos» (outline, abre formulario inline/pantalla `…/editar`); en el formulario: **Guardar** (relleno), Cancelar (texto). «Cambiar foto» (outline; web: archivo; móvil: cámara/galería). «Editar tutores» (outline) → diálogo/pantalla de lista editable (≤ 3), Guardar relleno. «Ver plan», «Ver cuenta» (texto).
**Por rol:** D, E y A ven y editan todo el perfil (matriz G). **DPI:** D y E completo; **A** recibe `•••• •••• •1234` del API: el campo DPI del formulario de A es de solo lectura enmascarado con ayuda «Solo doctor y encargada ven o cambian el DPI completo» (supuesto: el contrato permite `dpi` en PATCH para P; **duda 1**). Alertas: visibles a todos; la historia define las alertas (el perfil no las edita).
**Alertas:** cada alerta = icono `warning_amber_outlined` + texto (claves del API a etiquetas: `ALERGIA_PENICILINA` → «Alergia a penicilina», etc., diccionario en el cliente; clave desconocida ⇒ texto genérico «Alerta médica» + clave). Si hay alertas: aviso `warning-bg` borde `warning`; sin alertas: texto suave «Sin alertas médicas registradas» (no chip). Si **no hay historia** aún: «Sin historia clínica: no se pueden mostrar alertas» (`surface-alt`).
**Menor / sin fecha de nacimiento:** `esMenor` ⇒ sección Tutores abierta y obligatoria; sin fecha de nacimiento ⇒ aviso `surface-alt` «Falta la fecha de nacimiento» con «Agregar» (PE-05).
**Validaciones del formulario:** DPI 13 dígitos numéricos (acepta espacios al teclear, se envía sin ellos; vacío = quitar con confirmación) → «El DPI debe tener 13 dígitos.»; correo formato válido (opcional); celular 8 dígitos (consistente con alta rápida); ocupación ≤ 100 (supuesto); municipio de la lista («Elige un municipio de la lista.»); fecha de nacimiento no futura; tutor: nombre y celular obligatorios, parentesco obligatorio (Madre, Padre, Tutor legal, Otro), DPI de tutor opcional 13 dígitos; ≤ 3 tutores («Máximo 3 tutores.»). Foto: JPEG/PNG ≤ 5 MB validado en cliente antes de subir.
**Estados:** carga (esqueleto de 3 tarjetas); error; sin conexión móvil: datos del caché + aviso, botones de edición deshabilitados y sin resumen/alertas («Necesitas conexión para ver las alertas y el resumen»).
**Errores específicos:**
- 409 `DPI_DUPLICADO`: «Ya existe un paciente con este DPI: {Nombre Apellido}.» + «Abrir ese expediente» (outline, usa `detalle.paciente.id`).
- 422 `DPI_INVALIDO`: «El DPI no es válido.» · `MUNICIPIO_INVALIDO`: «Elige un municipio válido.» · `TUTOR_REQUERIDO`: «Un menor de edad necesita al menos un tutor. Agrégalo primero.» y se abre la lista de tutores.
- Foto: 422 `ARCHIVO_TIPO_NO_PERMITIDO` «Usa una imagen JPG o PNG.»; 413 `ARCHIVO_MUY_GRANDE` «La imagen supera 5 MB.»; 429 «Hay muchas imágenes en proceso. Intenta en un minuto.»; 503 «El almacenamiento de fotos no está disponible.»
- Orden de guardado de menor sin tutor: la UI hace `PUT /tutores` y luego `PATCH` en un solo «Guardar»; si falla el segundo, conserva ambos borradores.
**A11y:** `<dl>` para datos; DPI enmascarado con `aria-label="DPI terminado en 1234"`; foto con `alt="Foto de {nombre}"` (decorativa si no hay: iniciales `aria-hidden`); la franja de alertas es `role=region aria-label="Alertas médicas"` (no `alert`, para no interrumpir en cada carga); tutores como lista; campos en grupos con `fieldset/legend` (Tutor 1, 2, 3).

## 4. Historia clínica (pestaña Historia)

**Propósito:** formulario estándar PE-08 (6 secciones); solo D edita; versiones consultables por D.
**Layout:** acordeón (`mat-accordion` multi / `ExpansionTile`), una sección abierta a la vez en 360 px: a Motivo de consulta, b Antecedentes médicos, c Alergias, d Medicamentos, e Antecedentes odontológicos, f Hábitos. Cabecera de pestaña: «Actualizada el dd/mm/aaaa por {doctor} · versión N» + botón «Historial de versiones» (texto, solo D).
Fila de antecedente (`FilaAntecedente`, nuevo): etiqueta + `SíNoNoSabe` (control segmentado de 3 opciones: Sí / No / No sabe) + campo «Detalle» que aparece si Sí. Embarazo/lactancia solo si aplica (sexo/edad del paciente: si no hay dato, se muestran con «No aplica»).
**Componentes:** `mat-expansion-panel`, `mat-button-toggle-group` (segmentado, borde `border`) / `SegmentedButton`, `dentapp-campo`, `mat-chip-listbox` para marcas rápidas de medicamentos (anticoagulantes, bifosfonatos, corticoides, insulina), lista dinámica de medicamentos (nombre, dosis, frecuencia).
**Acciones:** D: «Editar historia» (outline) entra a modo edición; en edición: **Guardar historia** (relleno, barra inferior fija en móvil), Cancelar (texto). «Alertas manuales»: `Agregar alerta` (outline) abre diálogo con clave/etiqueta + casilla «Visible para el paciente» (`visiblePaciente`, desmarcada por defecto) y, para quitar, botón por alerta manual (texto destructivo, confirma). Las alertas AUTO se muestran con el texto «Automática» y no se quitan (hay que corregir el dato de origen).
**Por rol:** D edita; **E y A: solo lectura** (sin botones de edición; aviso suave «Solo el doctor edita la historia.»). Versiones: solo D (E/A no ven el botón; si la URL se abre directo: 403 «Solo el doctor puede ver el historial.»). Notas «solo doctores» no aplican aquí.
**Alertas (PE-08c):** se recalculan al guardar; tras guardar se muestra el aviso «Alertas actualizadas: {lista}» solo si cambiaron.
**Estados:** sin historia (`null`): vacío «Todavía no hay historia clínica.» + (D) «Crear historia» (outline); E/A: solo el texto. Carga; error; sin conexión móvil: «Necesitas conexión para ver la historia.» (PE-17). 
**Errores:** 409 `VERSION_DESACTUALIZADA` (mensaje común; **no** se sobrescribe, se ofrece «Recargar» y se muestra el borrador); 422 `FORMULARIO_INVALIDO`: «Revisa los campos marcados.» con el detalle por campo; 403 (si se pierde el rol): «Solo el doctor puede editar la historia.»
**Validaciones:** motivo ≤ 500 con contador «123/500» (`aria-live` solo al acercarse al límite); detalle de texto ≤ 500 (supuesto, ajustar a esquema `HistoriaV1`: **duda 2**); médico de cabecera: nombre ≤ 100, teléfono 8 dígitos; semanas de embarazo 1–42; cantidad de tabaco numérica ≥ 0; fecha de última visita no futura; todo opcional. Guardar con campos vacíos permitido. Cambios sin guardar: guardia de salida.
**Versiones (`/historia/versiones`, solo D):** lista cronológica (versión N, fecha, autor) en tabla/lista; tocar abre el snapshot en solo lectura con aviso «Versión anterior (solo lectura)». Sin «restaurar» (no está en el contrato). Vacío: «Aún no hay versiones anteriores.»
**A11y:** el control Sí/No/No sabe es un `radiogroup` con `aria-labelledby` de la etiqueta del antecedente; el detalle condicionado se anuncia («Detalle, requerido» no: es opcional); errores por campo con `aria-describedby`; acordeón con encabezados `h2`; el estado de sección completa se indica con texto «(2 con Sí)» en el encabezado, no por color.

## 5. Notas de evolución (pestaña Notas)

**Propósito:** línea de tiempo clínica por doctor; edición 24 h; adendas después.
**Layout:** barra de filtros (Pieza FDI `mat-select`, Doctor `mat-select`) + lista cronológica descendente (tarjetas `surface`, sin tarjetas anidadas: la adenda es un bloque con sangría y borde izquierdo `divider`). Tarjeta: fecha atención · doctor · chips de piezas · **etiqueta de visibilidad** (texto con icono: «Equipo», «Solo doctores» con `lock_outline`, «Compartida con el paciente» con `visibility_outlined`) · presión/pulso · comentario · adendas. Botón «Cargar más» (outline) pagina de a 20 con cursor (sin scroll infinito, 2.5.7 y foco predecible).
**Acciones (D, autor):** «Nueva nota» (relleno **solo** si no hay otra acción rellena visible; en la lista es outline y el formulario tiene el relleno «Guardar nota»). Por nota: «Editar» (outline, visible hasta `editableHasta`, con texto «Editable hasta dd/mm hh:mm»); «Agregar adenda» (outline, cuando ya no es editable o siempre; ver abajo); «Más acciones» ▸ «Cambiar visibilidad», «Compartir con el paciente» / «Dejar de compartir». Texto y piezas no se editan pasadas 24 h; **la visibilidad sí siempre** (decisión 3).
**Formulario (diálogo en web, pantalla completa en móvil):** fecha de atención (defecto hoy), cita ligada (opcional, solo ATENDIDAS), piezas FDI (campo con chips; teclado numérico; ayuda «Ej.: 16, 26»), presión sistólica/diastólica, pulso, comentario (≤ 4 000, contador), visibilidad (radio: Equipo [defecto], Solo doctores; **«Compartida» no aparece aquí**: solo por el comando explícito).
**Compartir:** diálogo de confirmación: «Esta nota será visible para el paciente en su portal. ¿Compartirla?» botones Cancelar (texto) y **Compartir** (relleno primario; no destructivo) — `confirmado: true`. Dejar de compartir: «La nota volverá a ser solo para doctores.» (relleno `primary`). Nota COMPARTIDA: «Editar» y «Cambiar visibilidad» deshabilitados con ayuda «Primero deja de compartirla» (409 `NOTA_NO_EDITABLE` motivo COMPARTIDA).
**Adendas:** campo texto (obligatorio, límite como nota: supuesto 4 000, **duda 2**), visibilidad Equipo/Solo doctores; se comparte aparte («Compartir adenda»); aviso «En el portal solo se ve si la nota también está compartida.»
**Por rol:** D ve todas (su tarjeta con acciones solo para su autoría; notas de otros doctores sin acciones, salvo ver). **E y A: solo lectura**; el API no devuelve «Solo doctores» (la UI no sabe que existen: no se muestra «hay notas ocultas», para no filtrar su existencia). Sin botón «Nueva nota». Filtro «Doctor» lista solo autores con notas visibles.
**Estados:** vacío «Todavía no hay notas.» (+ «Nueva nota» solo D); vacío con filtros «Ninguna nota coincide con los filtros.» + «Quitar filtros» (texto); carga (esqueleto 3 tarjetas); error; sin conexión móvil «Necesitas conexión para ver las notas.».
**Errores:** 409 `NOTA_NO_EDITABLE`: «Ya pasaron 24 horas. Agrega una adenda.» (con botón «Agregar adenda») o motivo COMPARTIDA: «Deja de compartir la nota para editarla.»; 409 `VERSION_DESACTUALIZADA` (común); 409 `YA_COMPARTIDA`/`NO_COMPARTIDA`: «La nota ya estaba {compartida | sin compartir}. Actualizamos la lista.» (recarga); 403 al compartir nota de otro doctor: «Solo el autor puede compartir esta nota.»; 422 `PIEZA_INVALIDA`: «Pieza no válida. Usa numeración FDI (11–48, 51–85).»; `CITA_NO_VALIDA`: «Elige una cita atendida de este paciente.»; `VISIBILIDAD_INVALIDA`: «Esa visibilidad no se puede elegir aquí.»; `CURSOR_INVALIDO`: recarga la lista desde el inicio.
**Validaciones:** comentario obligatorio (1–4 000); presión ambas o ninguna (sistólica 50–260, diastólica 30–160, sistólica > diastólica; rangos supuestos de plausibilidad: **duda 2**); pulso 20–250; fecha no futura; pieza FDI = dos dígitos válidos.
**A11y:** la visibilidad es texto + icono (no solo color); cada tarjeta es `<article>` con `h3` = «Nota del dd/mm/aaaa, Dra./Dr. X»; adendas en `<ul>` dentro del `article`; filtros con etiquetas; «Cargar más» anuncia «Se cargaron N notas» con `aria-live=polite` y mantiene el foco en el primer elemento nuevo.

## 6. Archivos y fotos (pestaña Archivos)

**Propósito:** foto del paciente y archivos clínicos de imagen (JPEG/PNG ≤ 5 MB). *Alcance: el contrato de lanzamiento solo expone la **foto de perfil** (`POST /pacientes/:id/foto`) y `GET /archivos/:id/url|contenido`; no hay endpoint para listar archivos clínicos ni subirlos aparte (**duda 3**). Se especifica la pestaña como «Foto» y deja el grid de archivos para cuando exista API.* 
**Layout (lanzamiento):** una tarjeta «Foto del paciente»: imagen 160 px (web) / 120 px (móvil), botones «Cambiar foto» (outline) y, móvil, «Tomar foto» (outline) / «Elegir de la galería» (menú). El resto (comprobantes de pago) se ve en el estado de cuenta (§9).
**Descarga de imagen:** pedir `GET /archivos/:id/url` justo antes de mostrar (expira 5 min); si caduca (error al cargar `<img>`), pedir otra una vez y luego mostrar «No se pudo cargar la imagen» + Reintentar. **Si la prueba con R2 real muestra que la URL no devuelve `no-store`, usar `/contenido`** (contrato §3); la UI no cambia. No cachear en disco (móvil: `Image.memory`/red sin caché persistente; web: `Cache-Control` del API).
**Subida:** elegir → vista previa → «Usar esta foto» (**relleno**) / «Cancelar» (texto); barra de progreso `role=progressbar` con texto «Subiendo… 60 %». Recorte opcional fuera del lanzamiento.
**Por rol:** D, E, A pueden cambiar la foto (matriz G: editar foto). 
**Estados:** sin foto: iniciales sobre `surface-alt` + «Agregar foto»; subiendo; error (ver §3); sin conexión móvil: deshabilitado «Necesitas conexión para subir una foto»; visor: tocar abre ampliada (diálogo con «Cerrar»), pinch-zoom con botones +/− alternativos.
**A11y:** vista previa con `alt` vacío si decorativa en el diálogo de confirmación pero la foto de perfil lleva `alt="Foto de {nombre}"`; progreso anunciado a 25/50/75/100 %; cámara/galería piden permiso con texto previo («La cámara se usa solo para tomar la foto del paciente»); si el permiso se niega: «Permite el acceso en Ajustes» + botón «Abrir ajustes» (texto).

## 7. Plan de tratamiento (pestaña Plan)

**Propósito:** presupuesto/plan por doctor tratante, con líneas, estados y totales; seguimiento hasta COMPLETADO.
**Layout:** lista de planes (tarjeta por plan: doctor, estado como texto + chip solo si PROPUESTO/ACEPTADO/VENCIDO requiere atención, total, saldo, `venceEn`) → detalle:
```
Plan · Dr. Ruiz · [PROPUESTO]  vence 20/06/2027      [Aceptar plan]  [Más acciones ▾]
┌ Líneas ─────────────────────────────────────────────────────────────────────────┐
│ Tratamiento      Pieza  Fecha prog.  Precio  Desc.  A cobrar  Estado     Acciones │
│ Resina oclusal   16     12/01        350.00  50.00  300.00    Pendiente [Realizar][⋯] │
│ Limpieza         —      —            200.00  0.00   200.00    Realizada (05/01)  │
├ Totales: Total Q 500.00 · Descuento Q 50.00 · Realizado Q 200.00 · Pendiente Q 300.00
│          Pagado Q 150.00 · Saldo Q 50.00                                          │
Móvil: cada línea = tarjeta plana (nombre, piezas, monto a cobrar, estado) con «Realizar» y «⋯»; totales en bloque colapsable «Totales» (abierto por defecto).
```
**Componentes:** `mat-table` (1280) / lista de tarjetas (360); `LineaPlanFila` (nuevo); `TotalesPlan` (nuevo, `<dl>`); `SelectorCatalogo` (autocomplete de tratamientos activos, nuevo); `PiezasFdiCampo` (nuevo, compartido con notas); `MontoCampo` (nuevo); diálogos de confirmación existentes (`confirmar.ts` / `showDialog`).
**Acciones y jerarquía (una rellena por estado del plan):**
| Estado | Acción rellena | Outline | Texto / menú |
|---|---|---|---|
| Sin plan | — | «Crear plan» (outline) | — |
| PROPUESTO | **Aceptar plan** | «Agregar tratamiento», «Rechazar plan» | Descargar PDF, Quitar línea, Editar línea |
| ACEPTADO | (la acción de cada línea) | «Agregar tratamiento», «Realizar» por línea | PDF, Editar, Quitar, **Corregir** (D/E) |
| VENCIDO | **Reactivar** (D/E; A no ve el botón) | PDF | — |
| COMPLETADO / RECHAZADO | — | PDF | solo lectura |
«Realizar» por línea: outline en la fila (máx. 2 botones por fila: Realizar + «⋯» con Editar/Quitar/Corregir).
**Crear plan (diálogo/pantalla):** doctor tratante (select, defecto doctor de la cita o usuario D), agregar líneas con `SelectorCatalogo` (búsqueda manual por nombre; PT-03); cada línea: piezas FDI (opcional), fecha programada (opcional), **precio** (copiado del catálogo, editable solo D/E), **descuento** y **monto a cobrar**; `precio − descuento = a cobrar`: al editar descuento se recalcula a cobrar y al editar a cobrar se recalcula descuento (previsualización inmediata en cliente, valor final lo da el API); **motivo del precio/descuento** obligatorio si el precio ≠ catálogo o hay descuento (campo «Motivo» visible solo entonces). Botón **Guardar plan** (relleno), Cancelar (texto).
**Aceptar:** diálogo con radio «¿Cómo aceptó el paciente?» → En persona / Por llamada; **Aceptar plan** (relleno) / Cancelar. **Rechazar:** diálogo con `Motivo` (select del catálogo `MOTIVO_RECHAZO_PLAN`: Precio, Lo pensará, Segunda opinión, Otro) y, si es «Otro», «Detalle» obligatorio; botón **Rechazar plan** (relleno `error`, destructivo en diálogo) / Cancelar (texto). **Realizar línea:** diálogo con «Fecha de realización» (defecto hoy, no futura), «Realizada por» (doctor, defecto tratante) y resumen «Se generará un cargo de Q 300.00»; **Marcar como realizada** (relleno primario). **Corregir (D/E):** diálogo con «Motivo» (obligatorio), fecha opcional y nuevo monto a cobrar opcional; aviso «Se anulará el cargo anterior y se creará otro»; botón **Corregir** (relleno primario). **Quitar línea:** confirmación con motivo (borrado lógico, PT-05), botón destructivo relleno `error` «Quitar».
**Por rol:** D y E: todo. **A:** crea/edita plan **solo con precios de catálogo** (campos precio, descuento y a cobrar en solo lectura con ayuda «Solo doctor o encargada cambian precios»), acepta, rechaza, realiza línea; **no** ve Corregir ni Reactivar ni descuentos. Los controles no autorizados no se muestran; el 403 `ACCION_NO_PERMITIDA` de respaldo: «Tu rol no permite cambiar precios ni aplicar descuentos.»
**Estados:** vacío «Este paciente no tiene plan de tratamiento.» + «Crear plan»; carga; error; sin conexión móvil «Necesitas conexión para ver el plan.»; plan VENCIDO: aviso `warning-bg` «Este plan venció el dd/mm/aaaa. Reactívalo para continuar.» (A: «Pide a la encargada o al doctor que lo reactive.»).
**Errores:** 409 `PLAN_ACTIVO_EXISTE`: «Este paciente ya tiene un plan propuesto o aceptado con este doctor.» + «Abrir ese plan»; 409 `LINEA_NO_EDITABLE`: «La línea ya fue realizada; no se puede editar. Pide una corrección.»; 409 `CARGO_CON_PAGOS`: «El cargo ya tiene pagos. Anula el pago primero (doctor o encargada).»; 409 `VERSION_DESACTUALIZADA` (común, recarga el plan); 409/422 `TRANSICION_INVALIDA`: «El plan cambió de estado. Actualizamos la pantalla.»; 422 por tope: «El monto supera el máximo permitido (Q 150,000.00).» (`CARGO_TRATAMIENTO_MAXIMO`; el valor se lee del mensaje del API, no se codifica).
**Validaciones:** al menos 1 línea; precio ≥ 0 con 2 decimales; 0 ≤ descuento ≤ precio; a cobrar = precio − descuento ≥ 0; motivo ≥ 3 caracteres cuando aplica; fecha realización no futura; piezas FDI válidas y sin duplicados en la misma línea; el mismo tratamiento puede repetirse en piezas distintas.
**PDF:** botón «Descargar PDF» (outline en la barra del plan). Web: abre en pestaña nueva / descarga con nombre `plan-{paciente}-{fecha}.pdf`; móvil: descarga a archivo temporal, **hoja de compartir** (WhatsApp/correo) y borrado del temporal; la UI avisa «El PDF no incluye historia clínica ni notas.» (PT-18). Estados: «Generando PDF…» (`role=status`), error «No se pudo generar el PDF. Reintenta.».
**A11y:** tabla `<table>` con `<caption>` «Líneas del plan», columnas numéricas alineadas a la derecha; el estado de línea siempre con texto («Pendiente», «Realizada el 05/01»); `aria-live` en `TotalesPlan` al cambiar («Total Q 500.00, saldo Q 50.00»); diálogos con foco inicial en el primer campo y retorno del foco al botón que los abrió; campos monetarios con `inputmode=decimal`, etiqueta con unidad «(Q)», no usar `type=number` con rueda; el motivo requerido se enlaza con `aria-required`.

## 8. Catálogo de tratamientos (administración)

**Propósito:** mantener nombres y precios sugeridos usados al armar planes. Solo web.
**Ruta/acceso:** `/administracion/tratamientos` (menú Administración); visible a **D y E**; A no ve la entrada y, por URL, 403 «Solo doctor o encargada administran el catálogo.»
**Layout:** título + «Nuevo tratamiento» (outline) + buscador + tabla (Nombre · Precio sugerido (Q) · Estado · Acciones). Fila 56 px; acciones: «Editar» (neutral outline) y menú «Más acciones» ▸ Desactivar/Activar. Alta/edición en diálogo (560 px): Nombre, Precio sugerido, Activo (toggle, defecto sí). **Guardar** relleno / Cancelar texto. Sin «Eliminar» (PT-01: nunca se borra un tratamiento usado). Desactivar: diálogo «Ya no aparecerá al armar planes nuevos. Los planes existentes no cambian.»; botón relleno `primary` (no destructivo).
**Componentes:** `mat-table`, `dentapp-campo`, `MontoCampo`, `mat-slide-toggle` con etiqueta, `dentapp-state`.
**Estados:** vacío (catálogo inicia vacío, PT-02) «Todavía no hay tratamientos. Agrega el primero.» + «Nuevo tratamiento»; carga; error; filtro sin resultados.
**Errores:** 409 `NOMBRE_DUPLICADO`: «Ya existe un tratamiento con ese nombre.» (marca el campo); 409 `VERSION_DESACTUALIZADA` si aplica (común); 403 rol.
**Validaciones:** nombre obligatorio 2–100 (rango supuesto), único sin importar mayúsculas (lo valida el API); precio ≥ 0, 2 decimales, ≤ tope razonable (lo valida el API).
**Nota de producto:** también hay entrada «Motivos de rechazo del plan» en `administracion/agenda/catalogos` (mecanismo AG-82 existente, nueva clave `MOTIVO_RECHAZO_PLAN`; D/E): reutilizar la pantalla de Catálogos, no crear otra.
**A11y:** tabla con `<caption>` «Tratamientos»; estado Activo/Inactivo en texto; toggle con nombre accesible «Activo»; tras guardar, el foco vuelve a la fila editada y se anuncia «Tratamiento guardado».

## 9. Estado de cuenta (pestaña Cuenta)

**Propósito:** ver cargos, pagos y abonos con saldo acumulado; registrar abonos; adjuntar comprobantes.
**Layout:**
```
Saldo: Debe Q 450.00         [Registrar abono]   [Más acciones ▾]
(Retenido por reservas/anticipos: Q 200.00 — solo D/E)
Fecha     Concepto                 Estado      Monto      Saldo acum.
05/01     Tratamiento: Limpieza    Pendiente   200.00     200.00
06/01     Abono                    Vigente    −150.00      50.00      [Comprobante]
Móvil: lista de tarjetas planas (fecha + concepto + monto, saldo acumulado debajo).
```
**Componentes:** `mat-table`/lista; `SaldoResumen` (nuevo); `dentapp-state`; diálogo `RegistrarAbono`; `ComprobanteAdjunto` (reutiliza `FotoPaciente` de subida/visor).
**Movimientos:** `tipo` CARGO / PAGO / ABONO mostrados como «Cargo», «Pago», «Abono a cuenta»; `cargoTipo` TRATAMIENTO/ANTICIPO/RESERVA/CANCELACION → «Tratamiento», «Anticipo», «Reserva», «Cobro por cancelación»; `estado` en texto (Pendiente, Pagado, Anulado, Retenido); si `cubiertoPorAbono` → texto «Cubierto con abono». Monto: cargos positivos, pagos/abonos con signo «−» y la palabra «Abono». `motivos` (ajuste, exoneración, anulación) **solo D/E**; A no los recibe (no hay columna «Motivo» ni espacio vacío).
**Acciones:** **Registrar abono** (relleno; es la única rellena de la pantalla) abre diálogo: Monto (Q), Fecha de pago (defecto hoy), Medio (efectivo, transferencia, tarjeta, otro: usar los medios del catálogo existente de pagos), Referencia (opcional, requerida para transferencia si así lo exige el catálogo de pagos existente: **duda 4**). **Registrar abono** (relleno) / Cancelar (texto). Fila de pago: «Adjuntar comprobante» (outline, JPG/PNG ≤ 5 MB) y «Ver comprobante» (texto). Pago a cargo concreto se hace con el flujo existente `POST /cargos/:id/pagos` desde la fila del cargo (outline «Registrar pago»), mismas validaciones del módulo de pagos actual. **Anular pago** (D/E, menú ▸ destructivo outline; diálogo con motivo y relleno `error`); A no ve «Anular».
**Por rol:** D, E, A ven el estado de cuenta y registran pago/abono y comprobante; solo D/E ven motivos, retenido y anulan. 
**Estados:** vacío «Todavía no hay movimientos.»; saldo cero «Sin saldo pendiente» (texto suave, sin chip); a favor «A favor Q x» (`success` texto+icono); carga con esqueleto; error; sin conexión móvil «Necesitas conexión para ver el estado de cuenta.» (el saldo de la ficha de agenda, que sí viaja por sync, puede mostrarse como «Saldo guardado en el teléfono» con la fecha de sincronización; **supuesto**: confirmar si se permite o se oculta: **duda 5**).
**Errores/validaciones:** 422 `PAGO_MONTO_MAXIMO`: «El monto máximo por pago es Q 20,000.00.» (valor tomado del mensaje del API); monto > 0, 2 decimales, sin negativos («Ingresa un monto mayor que cero.»); fecha no futura; 409 `REFERENCIA_DUPLICADA`: «Ya existe un pago con esa referencia.»; 413/422 de comprobante: mismos mensajes que la foto (§6); `opId` generado al abrir el diálogo y reutilizado en reintentos (doble clic no duplica; el botón se deshabilita mientras envía). 409 `VERSION_DESACTUALIZADA` si aplica (común). Tras registrar: recarga la lista y anuncia «Abono registrado. Nuevo saldo: Debe Q 300.00.»
**A11y:** tabla con `<caption>` «Movimientos de cuenta», `<th scope=col>`; montos con signo en texto y `aria-label` («menos 150 quetzales»); saldo `aria-live=polite`; estado Anulado con tachado **y** texto; el color del saldo no es el único indicador (Debe/A favor).

## 10. Vista de citas (referencia)
La pestaña Citas (PE-01) reutiliza la lista de citas del paciente de la agenda existente; no se rediseña aquí. Sólo se especifica el enlace Atrás ↔ cita (§1).

## 11. Componentes compartidos nuevos

| Componente (web / móvil) | Uso | Notas |
|---|---|---|
| `ExpedienteShell` / `ExpedientePage` | Cabecera + pestañas + alertas | Pestañas por ruta; saldo y alertas de `perfil` (una petición, cache en memoria) |
| `AlertasMedicasFranja` | Perfil, cabecera, historia | Icono + texto, `warning-bg`; diccionario clave→etiqueta; `visiblePaciente` solo se indica en la edición |
| `FotoPaciente` | Cabecera, perfil, comprobantes | Avatar/iniciales, visor, subida con progreso, URL prefirmada con refresco |
| `PiezasFdiCampo` | Notas, líneas de plan | Chips, validación FDI 11–48 / 51–85 |
| `MontoCampo` | Plan, catálogo, abono | `inputmode=decimal`, Q prefijo, 2 decimales, string al API |
| `DineroTexto` | Todas las pantallas | Formato `Q 1,250.00`, cifras tabulares, Debe/A favor |
| `SiNoNoSabe` | Historia | `radiogroup` segmentado 3 opciones + detalle condicionado |
| `EtiquetaVisibilidad` | Notas/adendas | Texto + icono (Equipo / Solo doctores / Compartida) |
| `SelectorCatalogo` | Plan | Autocomplete de tratamientos activos |
| `TotalesPlan` | Plan, PDF resumen | `<dl>`, `aria-live` |
| `LineaPlanFila` | Plan | Fila (tabla) y tarjeta (móvil) |
| `ConfirmarConMotivo` | Rechazar, quitar, corregir, anular | Extiende `confirmar.ts` con campo motivo obligatorio y botón destructivo/primario |
| `SinConexionExpediente` (móvil; web inline) | Todas las pestañas móviles | Sobre `EstadoVista` (v2 §8), texto parametrizable |
| `ErrorVersion` | Todos los formularios con `versionEsperada` | Aviso 409 + «Recargar» conservando borrador |
| `PaginadorCursor` | Notas | «Cargar más» con `aria-live` |
Reutilizados sin cambio: `dentapp-aviso`, `dentapp-state`/`EstadoVista`, `dentapp-campo`, diálogos `confirmar`, `sinGuardarGuard`, snackbar v2, tema claro/oscuro.

## 12. Dudas de negocio / contrato (no inventadas; supuesto indicado)
1. DPI de la ASISTENTE: ¿puede **escribir** un DPI nuevo (alta) aunque no lo vea completo? Supuesto: sí puede ingresarlo al registrar, no ver ni cambiar el existente.
2. Límites exactos de campos (detalle de historia, adenda, rangos de presión/pulso, ocupación): se usan los del criterio (motivo 500, nota 4 000); el resto son supuestos hasta ver `HistoriaV1`.
3. Archivos: ¿habrá listado/subida de archivos clínicos (radiografías) en el lanzamiento? El contrato solo cubre foto de perfil y comprobante.
4. Medios de pago y obligatoriedad de referencia en el abono: usar los del módulo de pagos actual (no revisados aquí).
5. Móvil sin red: ¿se muestra el saldo que viaja en la ficha de agenda? Supuesto: sí, rotulado «guardado en el teléfono».
6. Etiquetas en español de las claves de alerta del API: pendiente de la lista cerrada de B1.

## Decisiones del CTO sobre las dudas (2026-12-23, prevalecen)
1. DPI y ASISTENTE: puede registrarlo solo si el paciente no tiene DPI; nunca ve ni modifica uno existente. Si el backend no lo permite, manda el backend (la UI oculta el campo).
2. Límites de campos: los de los DTO del backend (`class-validator`) son la fuente; la UI los replica.
3. Archivos: en el lanzamiento solo foto de perfil (y comprobantes en la cuenta). Sin pestaña de archivos clínicos hasta que exista la API.
4. Abono: mismos medios y reglas de referencia que un pago existente (enum `MedioPago` del backend).
5. Móvil sin red: se muestra el saldo local etiquetado «Cobros de agenda» (diseño §1.4); el saldo total solo en línea en «Estado de cuenta».
6. Etiquetas de alertas: mapa de claves → texto en español en el cliente; clave desconocida → se muestra la clave tal cual.
