# Feature Specification: Escaneo de códigos de barras con Open Food Facts

**Feature Branch**: `002-barcode-scanning`

**Created**: 2026-12-12

**Status**: Draft

**Input**: User description: "Escaneo de códigos de barras con consulta a Open Food Facts (función 2 de Digestario), según las decisiones de la entrevista (16 preguntas, 2026-12-12)."

**Revisión 2026-12-12**: escáner a pantalla completa con el resultado en un panel que sube desde
abajo, linterna y entrada manual que aparece cuando hace falta (segunda entrevista, 14
preguntas). Cambian US1, US2, US3, US4, FR-003, FR-007, FR-021 y FR-022; se añaden US7 y
FR-034 a FR-040.

**Ampliación 2026-12-14 (spec 3, recetas)**: las consultas piden y guardan también la lista
estructurada de ingredientes, y añadir a una receta un producto guardado sin ella provoca una
consulta (con los mismos permisos). Ver FR-024 a FR-028 de `specs/003-recipes/spec.md`, que
amplían FR-016, FR-019, FR-023 y FR-024 de esta especificación.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Escanear un producto al anotar una toma (Priority: P1)

Quiero escanear el código de barras de un producto envasado mientras anoto una toma, para no
tener que escribir su nombre y que quede enlazado a ese producto.

**Why this priority**: Es el objetivo de la función: anotar productos envasados más rápido y
con un nombre fiable.

**Independent Test**: En el móvil de pruebas, crear una toma, escanear varios envases reales y
comprobar que cada alimento recibe el nombre del producto y lo guarda con su ración (con datos
ficticios en el diario).

**Acceptance Scenarios**:

1. **Given** el formulario de una toma nueva o en edición, **When** pulso "Escanear" en un
   alimento, **Then** se abre la cámara a pantalla completa con un recuadro guía, la linterna y
   "Cancelar" (US7).
2. **Given** el escáner abierto, **When** enfoco un código EAN-13 válido, **Then** el móvil
   vibra brevemente, la lectura se pausa y sube desde abajo un panel con el resultado (US7).
3. **Given** el panel de un producto que Open Food Facts conoce, **When** pulso "Añadir a la
   toma", **Then** el escáner se cierra, el alimento recibe el nombre (en castellano si existe)
   en lugar del que tuviera escrito, puedo editarlo y elijo la ración como siempre.
4. **Given** un alimento rellenado por escaneo, **When** guardo la toma, **Then** la toma
   conserva una copia del nombre y la referencia al código; si más tarde cambian los datos del
   producto, la toma no cambia.
5. **Given** el escáner abierto, **When** enfoco un código QR u otro que no sea EAN-13, EAN-8,
   UPC-A o UPC-E, **Then** el escáner lo ignora y sigue buscando.
6. **Given** que es la primera vez que escaneo, **When** pulso "Escanear", **Then** la app
   explica en una línea para qué es la cámara (leer el código, sin guardar ni enviar imágenes)
   antes de que Android pida el permiso.
7. **Given** que denegué el permiso de cámara, **When** pulso "Escanear", **Then** veo "Sin
   permiso de cámara", un botón para abrir los ajustes de Android y "Escribir el código", sin
   que se vuelva a lanzar el diálogo si Android ya no lo permite.

---

### User Story 2 - Escribir el código a mano (Priority: P1)

Si la cámara no está disponible o no consigue leer un código, quiero escribir el número para
obtener el mismo resultado que al escanearlo.

**Why this priority**: Garantiza que la función sirve en cualquier móvil y con cualquier
código, aunque la cámara falle.

**Independent Test**: Escribir códigos válidos y con el dígito de control erróneo, y comprobar
que solo los válidos se buscan.

**Acceptance Scenarios**:

1. **Given** el botón "Escribir el código" (tras 10 segundos sin lectura, en el panel de un
   código no encontrado o sin cámara), **When** lo pulso e introduzco un EAN-13 válido,
   **Then** el resultado es el mismo que si lo hubiera escaneado.
2. **Given** que escribo un código con el dígito de control erróneo, **When** confirmo,
   **Then** la app indica que el código no es válido y no hace ninguna consulta.
3. **Given** que escribo un código de longitud no admitida (ni 8, 12 ni 13 dígitos, o un UPC-E
   no válido), **When** confirmo, **Then** la app lo rechaza con una explicación.

---

### User Story 3 - Decidir sobre la única conexión de la app (Priority: P1)

Quiero saber qué se envía al consultar un código y poder negarme o desactivarlo, porque es la
única vez que la app se conecta a internet.

**Why this priority**: Es un principio innegociable (red mínima y control del usuario) y la
condición para hacer cualquier consulta.

**Independent Test**: Con datos borrados, escanear un código y comprobar el aviso; rechazarlo y
comprobar que no hay ninguna conexión; activar después el ajuste y comprobar que sí la hay.

**Acceptance Scenarios**:

1. **Given** que nunca he respondido al aviso de consultas, **When** escaneo o escribo un código
   que no está guardado en el móvil, **Then** antes de consultar la app explica que solo se
   envía el código de barras (y la identificación de la app) a Open Food Facts, que su servidor
   ve mi conexión, y me pide conformidad.
2. **Given** el aviso, **When** acepto, **Then** se hace la consulta y el aviso no vuelve a
   aparecer.
3. **Given** el aviso, **When** lo rechazo, **Then** no se hace ninguna conexión, las consultas
   quedan desactivadas, sube el panel de consultas desactivadas (puedo añadir el alimento sin
   nombre y escribirlo) y el aviso no vuelve a aparecer.
4. **Given** las consultas desactivadas, **When** escaneo un código que ya está guardado en el
   móvil, **Then** se usan esos datos sin conexión; si no está, el panel lo indica y puedo
   añadir el alimento sin nombre.
5. **Given** Ajustes, **When** activo o desactivo las consultas, **Then** el cambio se aplica a
   la siguiente consulta.
6. **Given** que hice el borrado completo, **When** vuelvo a consultar un código, **Then** el
   aviso aparece de nuevo.
7. **Given** Ajustes, **When** abro "Fuentes de datos", **Then** veo que los datos de productos
   vienen de Open Food Facts, su licencia (ODbL), el enlace a su web, qué se envía al consultar
   y que la app guarda en el móvil los productos escaneados hasta el borrado completo.

---

### User Story 4 - Productos desconocidos, fallos y mis nombres (Priority: P2)

Si un producto no está en Open Food Facts, no hay conexión o prefiero otro nombre, quiero
escribirlo yo y que la app lo recuerde la próxima vez que escanee ese código.

**Why this priority**: Sin esto, los productos que no están en la base de datos obligarían a
escribir siempre lo mismo; además define qué pasa cuando la red falla.

**Independent Test**: Escanear un código desconocido (o sin red), escribir un nombre, guardar,
volver a escanear el mismo código y comprobar que se propone mi nombre sin conexión.

**Acceptance Scenarios**:

1. **Given** que Open Food Facts no conoce el producto, **When** llega la respuesta, **Then** el
   panel indica que no lo tiene, muestra en grande el código leído con "Comprueba que coincide
   con el número bajo las barras" y ofrece "Volver a escanear", "Añadir sin nombre" y "Escribir
   el código"; si añado sin nombre y lo escribo en el formulario, al guardar la toma ese nombre
   queda recordado para el código.
2. **Given** que no hay red, la consulta tarda más de 10 segundos o el servidor falla, **When**
   ocurre, **Then** el panel indica el código y que no se ha podido consultar, y ofrece
   "Reintentar", "Añadir sin nombre" y "Volver a escanear"; no hay reintentos automáticos ni
   consultas pendientes para más tarde.
3. **Given** una consulta en marcha, **When** pulso "Cancelar" antes de que llegue la respuesta,
   **Then** la respuesta no cambia ningún alimento.
4. **Given** un nombre de Open Food Facts, **When** lo cambio y guardo la toma, **Then** mi
   nombre queda recordado para ese código y se propone en adelante en lugar del suyo.
5. **Given** un código con mi nombre, **When** en otra toma lo cambio por otro, **Then** se
   recuerda el último.
6. **Given** que elijo una sugerencia del historial, **When** guardo, **Then** el alimento no
   queda enlazado a ningún código: el enlace solo se crea al escanear o escribir un código.

---

### User Story 5 - Ver la ficha de un producto (Priority: P2)

Quiero ver los datos de un producto escaneado (ingredientes, alérgenos, trazas) y poder
actualizarlos, sabiendo de dónde vienen.

**Why this priority**: Da valor a los datos guardados y cumple la atribución de la licencia;
no es imprescindible para anotar.

**Independent Test**: Abrir la ficha de un alimento escaneado, comprobar sus datos, la
atribución y "Sin información" donde falte algo; actualizarla con y sin consultas activadas.

**Acceptance Scenarios**:

1. **Given** un alimento enlazado a un código, **When** pulso "Ver producto", **Then** veo una
   ficha de solo lectura con el código, mi nombre si le puse uno, y de Open Food Facts el
   nombre, la marca, la cantidad, los ingredientes, los alérgenos y las trazas, con la
   atribución "Datos de Open Food Facts (ODbL)".
2. **Given** un dato que falta, **When** veo la ficha, **Then** pone "Sin información" y nunca
   "No contiene".
3. **Given** la ficha y las consultas activadas, **When** pulso "Actualizar datos", **Then** se
   consulta de nuevo y la ficha muestra los datos nuevos; las tomas pasadas no cambian.
4. **Given** las consultas desactivadas, **When** pulso "Actualizar datos", **Then** la app
   indica que están desactivadas y no hace ninguna conexión.
5. **Given** un código sin datos de Open Food Facts, **When** abro su ficha, **Then** veo el
   código y mi nombre, e indica que Open Food Facts no tiene datos guardados.

---

### User Story 6 - El borrado completo incluye los productos (Priority: P1)

Quiero que el borrado completo elimine también los productos escaneados, mis nombres para
códigos y mi respuesta al aviso, porque revelan lo que como.

**Why this priority**: Cada función nueva que guarda datos debe quedar cubierta por el
borrado completo en la misma entrega (constitución).

**Independent Test**: Escanear productos, nombrar códigos y aceptar el aviso; hacer el borrado
completo y comprobar que no queda nada y que el aviso vuelve a aparecer.

**Acceptance Scenarios**:

1. **Given** productos guardados, nombres propios y el aviso aceptado, **When** hago el borrado
   completo, **Then** no queda ningún producto, ningún nombre propio ni ninguna respuesta al
   aviso.
2. **Given** que eliminé todas las tomas de un producto (sin borrado completo), **When** vuelvo
   a escanear su código, **Then** se usan los datos y mi nombre guardados, sin conexión.

---

### User Story 7 - Escáner a pantalla completa con el resultado en un panel (Priority: P1)

Quiero ver el resultado de la lectura sin salir de la cámara, comprobar el código leído y decidir
si lo añado a la toma o vuelvo a escanear, porque a veces se lee un código equivocado (por
ejemplo, en un bote curvo).

**Why this priority**: Una lectura errónea pasaba inadvertida hasta ver "no encontrado" en el
formulario; el panel permite comprobarla y repetirla al momento.

**Independent Test**: En el móvil de pruebas, escanear un producto conocido, uno desconocido,
uno con nombre propio, sin red y con las consultas desactivadas; comprobar cada panel y sus
botones, la linterna, el botón "Escribir el código" a los 10 segundos y lo que llega al
formulario.

**Acceptance Scenarios**:

1. **Given** el escáner abierto, **Then** la cámara ocupa toda la pantalla con un recuadro guía
   en el centro; arriba están la linterna y "Cancelar"; abajo no hay nada mientras busca y no
   hay texto de consejo.
2. **Given** el escáner abierto, **When** pasan 10 segundos sin leer ningún código, **Then**
   aparece abajo "Escribir el código".
3. **Given** el escáner abierto, **When** pulso la linterna, **Then** se enciende, y al pulsar de
   nuevo se apaga; al abrir el escáner empieza apagada y al cerrarlo se apaga; si el móvil no
   tiene flash, el icono no aparece.
4. **Given** un producto que Open Food Facts conoce, **When** sube el panel, **Then** veo el
   nombre (en castellano si existe), la marca y la cantidad si las hay, el código leído y "Datos
   de Open Food Facts (ODbL)", con "Añadir a la toma" y "Volver a escanear"; sin imagen ni
   puntuación.
5. **Given** el panel de un producto, **When** lo deslizo hacia arriba, **Then** se convierte en
   la ficha completa con ingredientes, alérgenos y trazas ("Sin información" donde falte).
6. **Given** un código con mi nombre, **When** sube el panel, **Then** el título es mi nombre,
   con la marca y la cantidad si el producto está guardado en el móvil, sin ninguna conexión.
7. **Given** las consultas desactivadas y un código sin datos guardados ni nombre mío, **When**
   sube el panel, **Then** veo el código y que las consultas están desactivadas, con "Añadir sin
   nombre" y "Volver a escanear", sin ninguna conexión.
8. **Given** el panel abierto, **Then** la lectura está pausada; **When** pulso "Volver a
   escanear" o lo cierro deslizándolo hacia abajo, **Then** el panel se cierra y la lectura se
   reanuda.
9. **Given** un panel con "Añadir sin nombre", **When** lo pulso, **Then** el escáner se cierra y
   el alimento queda enlazado al código con el nombre que tuviera, para escribirlo.
10. **Given** el escáner abierto, **When** pulso "Cancelar", **Then** vuelvo al formulario sin
    cambios en el alimento.
11. **Given** que nunca he respondido al aviso de consultas, **When** leo un código que hay que
    consultar, **Then** el aviso aparece sobre la cámara; si acepto, se consulta y sube el panel
    con el resultado; si lo rechazo, sube el panel de consultas desactivadas.
12. **Given** el formulario de la toma, **Then** bajo los alimentos no aparecen "Buscando…",
    mensajes de consulta ni "Reintentar"; siguen "Escanear" y, en los enlazados, "Ver producto".

---

### Edge Cases

- El mismo código se escanea en dos alimentos de la misma toma: cada alimento queda enlazado.
- Un producto tiene nombre solo en otro idioma: se muestra ese nombre; sin ningún nombre, el
  alimento queda vacío para escribirlo.
- El producto no tiene marca, cantidad, ingredientes, alérgenos o trazas: "Sin información".
- La respuesta llega después de cancelar el escáner o de pulsar "Volver a escanear": se guarda en
  el móvil, pero no cambia ningún alimento ni abre ningún panel.
- Se pulsa "Escanear" de nuevo en un alimento ya enlazado: el enlace pasa al código nuevo.
- Se borra a mano todo el nombre de un alimento escaneado: no se puede guardar vacío (regla de
  la función 1); el enlace se mantiene mientras el alimento exista.
- Open Food Facts rechaza por exceso de consultas: se trata como un fallo del servidor
  ("Reintentar").
- La cámara la está usando otra app o no existe: mensaje y "Escribir el código" desde el
  principio.
- La linterna no se puede encender (por ejemplo, la usa otra app): el escáner sigue leyendo.
- Se gira el móvil con el escáner abierto: el escáner sigue funcionando o se reinicia sin
  perder el formulario.
- El borrado completo se interrumpe: los datos de productos se recuperan igual que el resto
  (función 1).

## Requirements *(mandatory)*

### Functional Requirements

**Escaneo**

- **FR-001**: Cada alimento del formulario de toma, al crear y al editar, DEBE ofrecer
  "Escanear".
- **FR-002**: El escáner DEBE leer EAN-13, EAN-8, UPC-A y UPC-E e ignorar cualquier otro tipo
  de código.
- **FR-003**: Al leer un código válido, el escáner DEBE vibrar brevemente, pausar la lectura y
  mostrar el panel de resultado (FR-036). Una apertura del escáner devuelve como mucho un código
  al alimento. Un código solo cuenta como leído cuando se obtiene igual en dos lecturas válidas
  seguidas: una lectura errónea puede cumplir el dígito de control por casualidad.
- **FR-004**: La lectura DEBE hacerse por completo en el dispositivo; ni la cámara ni el lector
  pueden enviar datos, imágenes ni estadísticas a ningún sitio.
- **FR-005**: Las imágenes de la cámara NO DEBEN guardarse.
- **FR-006**: El permiso de cámara DEBE pedirse al pulsar "Escanear" por primera vez, tras una
  línea que explique su uso. Si se deniega, el escáner muestra el motivo, un acceso a los
  ajustes de Android y "Escribir el código". La función NO DEBE pedir otros permisos
  (micrófono, almacenamiento, ubicación).

**Entrada manual**

- **FR-007**: El escáner DEBE ofrecer "Escribir el código" cuando lleve 10 segundos sin leer
  ningún código, en el panel de un código no encontrado y desde el principio si no hay cámara o
  permiso de cámara.
- **FR-008**: La app DEBE validar la longitud y el dígito de control de EAN-13, EAN-8, UPC-A y
  UPC-E antes de usar un código escrito; un código no válido se rechaza con explicación y sin
  consulta.
- **FR-009**: Un código escrito válido DEBE producir el mismo resultado que uno escaneado.
- **FR-010**: Los códigos UPC-A y UPC-E DEBEN tratarse como el mismo producto que su
  equivalente EAN-13 (mismo número normalizado).

**Resolución del nombre**

- **FR-011**: Al recibir un código, la app DEBE proponer el nombre en este orden: mi nombre para
  ese código; si no hay, el nombre de Open Food Facts guardado en el móvil (en castellano si
  existe); si no hay datos guardados, consultar a Open Food Facts (si está permitido).
- **FR-012**: El nombre propuesto DEBE poder editarse; la ración se elige como en la función 1.
- **FR-013**: Al guardar una toma, cada alimento escaneado DEBE guardar una copia del nombre y
  la referencia al código. Cambiar después los datos del producto o mis nombres NO DEBE alterar
  las tomas guardadas.
- **FR-014**: Al guardar una toma, el nombre de cada alimento enlazado DEBE quedar recordado como
  mi nombre para el código (sustituyendo al anterior) si difiere del de Open Food Facts, si no
  hay datos de Open Food Facts o si el código ya tenía un nombre mío. Si coincide con el de Open
  Food Facts y no había nombre mío, no se guarda ninguno.
- **FR-015**: Elegir una sugerencia del historial NO DEBE enlazar el alimento con ningún código.
  Los nombres de productos escaneados aparecen en las sugerencias como cualquier alimento.

**Consulta a Open Food Facts**

- **FR-016**: La única conexión de red de la app DEBE ser la consulta de un producto a Open Food
  Facts, enviando solo el código de barras y la identificación de la app
  (`Digestario/<versión> (https://github.com/jlalonsoredon/digestario)`), y pidiendo solo los
  campos que se guardan.
- **FR-017**: Antes de la primera consulta DEBE mostrarse el aviso de consultas (qué se envía, a
  quién, que su servidor ve la conexión) con aceptar y rechazar. Aceptar permite consultar;
  rechazar desactiva las consultas. En ningún caso se vuelve a mostrar, salvo tras el borrado
  completo.
- **FR-018**: Ajustes DEBE tener un interruptor para activar o desactivar las consultas, que
  refleje la respuesta al aviso. Con las consultas desactivadas no DEBE haber ninguna conexión.
- **FR-019**: Cada consulta DEBE nacer de una acción del usuario (escanear, escribir un código,
  "Reintentar" o "Actualizar datos"). NO DEBE haber reintentos automáticos, consultas en
  segundo plano ni consultas pendientes.
- **FR-020**: Una consulta sin respuesta en 10 segundos DEBE darse por fallida.
- **FR-021**: Si Open Food Facts no conoce el producto, el panel DEBE decirlo y permitir añadir el
  alimento sin nombre. Si la consulta falla (sin red, tiempo agotado, error o rechazo del
  servidor), DEBE decirlo y ofrecer "Reintentar" y añadir sin nombre (FR-036).
- **FR-022**: Una respuesta que llega después de cancelar el escáner o de pulsar "Volver a
  escanear" NO DEBE cambiar ningún alimento ni abrir ningún panel.

**Datos guardados**

- **FR-023**: De cada producto consultado se DEBEN guardar, separados de los datos del usuario y
  marcados como de Open Food Facts: código, nombre (y el nombre en castellano si existe), marca,
  cantidad, texto de ingredientes, alérgenos, trazas y fecha de consulta. Ningún campo es
  obligatorio. NO se guardan nutrientes ni imágenes.
- **FR-024**: Los datos de un producto NO DEBEN caducar ni volver a pedirse salvo con
  "Actualizar datos"; se conservan aunque ningún registro use ya el código.
- **FR-025**: Mis nombres para códigos DEBEN guardarse aparte de los datos de Open Food Facts.
- **FR-026**: Todos estos datos DEBEN guardarse en la base de datos cifrada del dispositivo.

**Ficha de producto**

- **FR-027**: Un alimento enlazado DEBE ofrecer "Ver producto", que abre una ficha de solo
  lectura con el código, mi nombre si existe, los datos de Open Food Facts y la atribución
  "Datos de Open Food Facts (ODbL)".
- **FR-028**: Un dato ausente DEBE mostrarse como "Sin información", nunca como "No contiene".
- **FR-029**: La ficha DEBE ofrecer "Actualizar datos", sujeto al aviso y al interruptor de
  consultas; actualizar no altera las tomas guardadas.

**Escáner a pantalla completa y panel de resultado**

- **FR-034**: La cámara DEBE ocupar toda la pantalla con un recuadro guía en el centro (solo
  orienta: se lee en toda la imagen); arriba, la linterna y "Cancelar"; abajo, solo "Escribir el
  código" en los casos de FR-007. Sin texto de consejo.
- **FR-035**: La linterna DEBE empezar apagada en cada apertura, encenderse y apagarse al
  pulsarla y apagarse al cerrar el escáner. Si el móvil no tiene flash, NO DEBE mostrarse. NO
  DEBE pedir permisos nuevos y un fallo al encenderla no impide leer.
- **FR-036**: Tras una lectura, un panel DEBE subir desde abajo con una de estas variantes:
  - **Encontrado** (datos de Open Food Facts, guardados o recién consultados): nombre (en
    castellano si existe), marca y cantidad si las hay, código y "Datos de Open Food Facts
    (ODbL)"; "Añadir a la toma" y "Volver a escanear".
  - **Mi nombre**: igual, con mi nombre como título y sin consulta.
  - **No encontrado**: "Open Food Facts no tiene este código", el código en grande y "Comprueba
    que coincide con el número bajo las barras"; "Volver a escanear", "Añadir sin nombre" y
    "Escribir el código".
  - **Fallo de consulta**: el código y el motivo; "Reintentar", "Añadir sin nombre" y "Volver a
    escanear".
  - **Consultas desactivadas**: el código y que están desactivadas; "Añadir sin nombre" y
    "Volver a escanear".
  Mientras se consulta, el panel muestra el código y "Buscando…". Sin imagen ni puntuación.
- **FR-037**: El panel DEBE abrirse con la altura justa para la información básica y sus
  botones, y el de un producto DEBE poder deslizarse hacia arriba hasta la ficha completa
  (contenido de FR-027 y FR-028), que se puede desplazar. Deslizarlo hacia abajo lo recoge y,
  recogido, lo cierra; el botón Atrás hace lo mismo. Para lectores de pantalla, la barra del
  panel es también un botón "Ver la ficha completa" / "Ver menos".
- **FR-038**: Con el panel abierto, la lectura DEBE estar pausada. "Volver a escanear" o cerrar
  el panel deslizándolo hacia abajo lo cierra y reanuda la lectura.
- **FR-039**: "Añadir a la toma" DEBE cerrar el escáner y dar al alimento desde el que se abrió el
  nombre del panel, sustituyendo el que tuviera, y enlazarlo al código. "Añadir sin nombre" DEBE
  cerrar el escáner y enlazar el alimento al código sin cambiar su nombre. "Cancelar" no cambia
  el alimento.
- **FR-040**: El formulario de la toma NO DEBE mostrar el estado de la consulta ("Buscando…",
  mensajes, "Reintentar"); mantiene "Escanear" y "Ver producto".

**Ajustes y textos**

- **FR-030**: Ajustes DEBE tener una sección "Fuentes de datos" con la procedencia de los datos
  de productos, la licencia ODbL, el enlace a Open Food Facts (que abre el navegador), qué se
  envía al consultar y que los productos escaneados se guardan hasta el borrado completo.
- **FR-031**: Todos los textos nuevos DEBEN estar en los ficheros de traducción y respetar las
  palabras prohibidas (sin "causa", "intolerante", etc.).
- **FR-032**: Los códigos, nombres y datos de productos NO DEBEN escribirse en los logs.

**Borrado completo**

- **FR-033**: El borrado completo DEBE eliminar también los datos de productos, mis nombres para
  códigos y la respuesta al aviso de consultas, con la misma recuperación ante interrupciones
  que el resto de datos.

### Key Entities *(include if feature involves data)*

- **Producto de Open Food Facts**: datos de un código tal como los dio Open Food Facts: código
  normalizado, nombre, nombre en castellano, marca, cantidad, ingredientes, alérgenos, trazas y
  fecha de consulta. Se guarda separado de los datos del usuario. Uno por código.
- **Nombre propio de código**: nombre que el usuario da a un código; manda sobre el de Open Food
  Facts. Uno por código; guarda el último.
- **Alimento de una toma** (de la función 1): gana una referencia opcional al código con el que
  se rellenó. Conserva su propia copia del nombre.
- **Preferencia de consultas**: si el usuario ha respondido al aviso y si las consultas están
  activadas.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: En el móvil de pruebas, con buena luz y envases en buen estado, al menos 9 de cada
  10 códigos se leen en menos de 3 segundos desde que se enfocan.
- **SC-002**: Con conexión, desde la lectura hasta ver el nombre del producto en el panel pasan menos de
  5 segundos en al menos 9 de cada 10 productos conocidos por Open Food Facts.
- **SC-003**: Volver a escanear un código ya guardado muestra el nombre en menos de 1 segundo y
  sin ninguna conexión.
- **SC-004**: Durante el uso de la función, la app no hace ninguna conexión salvo las consultas
  a Open Food Facts que el usuario provoca; con las consultas desactivadas, ninguna. Ninguna
  parte de la app publicada incluye componentes que envíen estadísticas o diagnósticos a
  terceros.
- **SC-005**: El 100 % de los códigos escritos con el dígito de control erróneo se rechazan sin
  consulta.
- **SC-006**: Tras el borrado completo no queda ningún producto, nombre propio ni respuesta al
  aviso.
- **SC-007**: Una persona que use el escáner por primera vez completa una toma con un producto
  escaneado en menos de 1 minuto, incluido el permiso y el aviso.

## Assumptions

- El usuario dispone de un móvil Android para verificar el escáner con códigos reales; la
  cámara del emulador no sirve para ello.
- Se usará la API vigente de Open Food Facts para leer un producto, sin cuenta; su límite de
  consultas (del orden de 15 por minuto) no se alcanza con un uso manual.
- La identificación enviada usa la dirección del repositorio y puede cambiarse en una versión
  posterior; se revisará antes de publicar, junto con la visibilidad del repositorio.
- La versión mínima de Android sigue pendiente; esta función no la fija.
- El panel deslizado hasta la ficha completa no incluye "Actualizar datos", que sigue en "Ver
  producto" del formulario.
- La apariencia definitiva del escáner y del panel se revisará más adelante; esta versión
  prioriza el comportamiento.
- **Fuera de alcance**: nutrientes, imágenes, puntuaciones o valoraciones del producto, aportar
  o corregir productos en Open Food Facts, escaneo continuo (varios productos por apertura),
  una lista de productos escaneados, clasificación de componentes a partir de los alérgenos
  (función de análisis), recetas y exportación.
