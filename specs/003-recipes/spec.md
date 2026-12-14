# Feature Specification: Recetas caseras con ingredientes

**Feature Branch**: `003-recipes`

**Created**: 2026-12-14

**Status**: Aprobada (2026-12-14)

**Input**: User description: "Recetas caseras con ingredientes (función 3 de Digestario), según las
decisiones de la entrevista (15 preguntas, 2026-12-13/14)."

**Cambios en la spec 2**: esta función amplía los datos que se piden y guardan de Open Food Facts
(lista estructurada de ingredientes) y añade dos acciones del usuario que pueden provocar una
consulta. Afecta a FR-016, FR-019, FR-023 y FR-024 de `specs/002-barcode-scanning/spec.md`
(ver FR-024 a FR-028 de esta especificación).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Crear una receta (Priority: P1)

Quiero guardar una vez un plato que cocino a menudo ("Lentejas de casa"), con su lista de
ingredientes, para no tener que describirlo cada vez que lo como.

**Why this priority**: Sin recetas guardadas no hay nada que elegir en una toma; es la base de la
función.

**Independent Test**: Crear una receta con ingredientes escritos a mano, con cantidades y sin
ellas, cerrar y reabrir la app y comprobar que la receta y sus ingredientes siguen igual.

**Acceptance Scenarios**:

1. **Given** el diario, **When** pulso "Recetas" en la cabecera, **Then** veo la lista de mis
   recetas activas, ordenada por nombre, con "Nueva receta"; si no hay ninguna, un texto lo
   indica.
2. **Given** "Nueva receta", **When** escribo el nombre, añado al menos un ingrediente y guardo,
   **Then** la receta aparece en la lista.
3. **Given** el formulario de receta, **When** escribo un ingrediente, **Then** se me sugieren
   primero los ingredientes de mi catálogo y después los alimentos de mi historial de tomas.
4. **Given** un ingrediente de la receta, **When** le pongo una cantidad, **Then** puedo elegir
   la unidad (g, ml o unidades); la cantidad es opcional.
5. **Given** el formulario de receta, **When** escribo el peso final cocinado en gramos o unas
   notas, **Then** se guardan con la receta; ambos son opcionales.
6. **Given** el formulario de receta, **When** quito un ingrediente, **Then** la receta se guarda
   con los demás en el orden en que se añadieron. No hay controles para reordenarlos (decisión
   del usuario del 2026-12-14, tras probar las flechas en el móvil).
7. **Given** el formulario de receta sin nombre o sin ningún ingrediente, **When** intento
   guardar, **Then** la app indica qué falta y no guarda.
8. **Given** una receta activa "Lentejas de casa", **When** intento guardar otra receta llamada
   "lentejas  de CASA", **Then** la app indica que ya existe una receta con ese nombre y no
   guarda.

---

### User Story 2 - Anotar un plato de receta en una toma (Priority: P1)

Quiero elegir una de mis recetas al anotar lo que como, para que la toma diga "Lentejas de
casa, ración normal" y guarde de qué estaba hecho el plato ese día.

**Why this priority**: Es el uso diario de la función y lo que aprovechará el análisis.

**Independent Test**: Anotar una toma con una receta, editar después la receta y comprobar que
la toma conserva los ingredientes de cuando se anotó.

**Acceptance Scenarios**:

1. **Given** el formulario de una toma, **When** escribo el nombre de un alimento, **Then** las
   sugerencias incluyen mis recetas activas, marcadas como "Receta".
2. **Given** una sugerencia de receta, **When** la elijo, elijo la ración y guardo la toma,
   **Then** el alimento queda enlazado a la receta y la toma guarda una copia de sus
   ingredientes, cantidades, peso final y desgloses de Open Food Facts de ese momento.
3. **Given** un nombre que no es una receta, **When** guardo la toma, **Then** el alimento se
   guarda suelto, como en la función 1.
4. **Given** una toma guardada con una receta, **When** edito la receta (nombre, ingredientes,
   cantidades), **Then** la toma no cambia.
5. **Given** el diario, **When** veo un día con un plato de receta, **Then** ocupa una línea
   con su nombre, su ración y la marca "Receta", sin la lista de ingredientes.
6. **Given** la pantalla de una toma con un plato de receta, **When** despliego el plato,
   **Then** veo los ingredientes copiados, con su cantidad si la tienen, y en los productos
   escaneados su desglose de Open Food Facts con la atribución.
7. **Given** un plato desplegado cuya receta sigue activa, **When** pulso "Ver receta", **Then**
   se abre la receta con un aviso de que editarla no cambia esta toma.

---

### User Story 3 - Ajustar un plato solo en una toma (Priority: P2)

Un día hago las lentejas sin ajo o con chorizo. Quiero que esa toma refleje lo que comí de
verdad sin cambiar la receta.

**Why this priority**: Si la toma no refleja lo comido, el análisis podría relacionar un síntoma
con un ingrediente que ese día no estaba; no es imprescindible para empezar a usar recetas.

**Independent Test**: Anotar un plato, quitarle un ingrediente y añadirle otro en esa toma, y
comprobar que la receta y las demás tomas no cambian.

**Acceptance Scenarios**:

1. **Given** un plato de receta desplegado en una toma, **When** quito un ingrediente y guardo,
   **Then** la copia de esa toma ya no lo tiene y la receta sigue igual.
2. **Given** un plato de receta desplegado, **When** añado un ingrediente (escrito, sugerido o
   escaneado) y guardo, **Then** la copia de esa toma lo incluye y la receta sigue igual.
3. **Given** un plato ajustado, **When** lo veo en el diario o en la toma, **Then** lleva además
   la marca "modificado".
4. **Given** un plato ajustado, **When** dejo sus ingredientes iguales que la copia original de
   la receta, **Then** la marca "modificado" se mantiene (se registra que se tocó, no se compara).
5. **Given** un plato de receta, **When** intento quitarle todos los ingredientes, **Then** la
   app no lo permite: queda al menos uno.

---

### User Story 4 - Productos escaneados como ingredientes (Priority: P1)

Quiero escanear un producto envasado (tomate frito de bote) como ingrediente de una receta y que
se sepa de qué está hecho, porque puede llevar algo (cebolla, azúcar) que no aparece en mi
lista.

**Why this priority**: Los productos envasados son compuestos; sin su desglose, el análisis no
vería los ingredientes escondidos dentro.

**Independent Test**: En el móvil de pruebas, añadir a una receta un producto escaneado con lista
de ingredientes en Open Food Facts, uno sin ella y uno sin conexión; comprobar el desglose,
"desglose no disponible" y "Volver a consultar".

**Acceptance Scenarios**:

1. **Given** el formulario de receta, **When** pulso "Escanear" en un ingrediente, **Then** se
   abre el escáner de la función 2 y su panel ofrece "Añadir a la receta" en lugar de "Añadir a
   la toma".
2. **Given** un producto escaneado con lista estructurada en Open Food Facts, **When** lo añado a
   la receta, **Then** es un solo ingrediente, con mi nombre para ese código o, si no tengo, el
   de Open Food Facts, y puedo desplegar su desglose: cada ingrediente del producto en orden,
   con su porcentaje si Open Food Facts lo da, sus subingredientes debajo y la atribución "Datos
   de Open Food Facts (ODbL)".
3. **Given** un producto guardado en el móvil antes de esta función (sin lista estructurada) y
   las consultas activadas, **When** lo añado a una receta, **Then** la app lo consulta una vez
   para obtener el desglose.
4. **Given** las consultas desactivadas, **When** añado un producto sin desglose guardado,
   **Then** no hay ninguna conexión y el ingrediente queda con "Desglose no disponible".
5. **Given** que la consulta falla o no hay conexión, **When** añado el producto, **Then** el
   ingrediente se añade igualmente con su nombre y código, "Desglose no disponible" y "Volver a
   consultar"; no hay reintentos automáticos.
6. **Given** un producto que Open Food Facts conoce pero sin lista estructurada, **When** lo
   añado, **Then** el ingrediente muestra "Desglose no disponible" y, si existe, el texto de
   ingredientes; nunca "Sin ingredientes".
7. **Given** el mismo código escaneado en dos recetas, **When** veo el catálogo, **Then** hay un
   solo ingrediente para ese código.
8. **Given** una toma guardada con un producto sin desglose, **When** más tarde consigo el
   desglose con "Volver a consultar" en la receta, **Then** esa toma no cambia; las tomas
   siguientes copian el desglose nuevo.

---

### User Story 5 - Desactivar, reactivar y eliminar recetas (Priority: P2)

Quiero quitar de la vista las recetas que ya no hago sin perder lo que dicen mis tomas pasadas, y
poder recuperarlas o eliminar las que creé por error.

**Why this priority**: Mantiene limpias la lista y las sugerencias; no es necesario para el
primer uso.

**Independent Test**: Desactivar una receta usada en tomas y otra sin usar; comprobar que
desaparecen de la lista y las sugerencias, que las tomas siguen enlazadas, que se pueden
reactivar y que solo la no usada se puede eliminar.

**Acceptance Scenarios**:

1. **Given** una receta activa, **When** pulso "Desactivar" y confirmo, **Then** desaparece de
   la lista y de las sugerencias, y las tomas que la usan no cambian.
2. **Given** la lista de recetas, **When** abro "Desactivadas", **Then** veo las recetas
   desactivadas con "Reactivar".
3. **Given** una receta desactivada, **When** pulso "Reactivar", **Then** vuelve a la lista y a
   las sugerencias.
4. **Given** una receta desactivada cuyo nombre ya usa una receta activa, **When** pulso
   "Reactivar", **Then** la app pide cambiarle el nombre antes de reactivarla.
5. **Given** una receta desactivada que no usa ninguna toma, **When** pulso "Eliminar
   definitivamente" y confirmo, **Then** desaparece sin posibilidad de deshacerlo.
6. **Given** una receta desactivada que usa alguna toma, **When** miro sus acciones, **Then**
   "Eliminar definitivamente" no está disponible y la app explica que la usan tomas guardadas.
7. **Given** un plato de una toma cuya receta está desactivada, **When** lo despliego, **Then**
   veo sus ingredientes copiados, pero no "Ver receta".

---

### User Story 6 - Gestionar el catálogo de ingredientes (Priority: P3)

Quiero corregir una errata en un ingrediente ("cebola") una sola vez para todas mis recetas, y
quitar de las sugerencias los ingredientes que ya no uso.

**Why this priority**: Mejora la calidad del catálogo; las recetas funcionan sin esta pantalla.

**Independent Test**: Renombrar un ingrediente usado en dos recetas y en tomas pasadas; comprobar
que cambia en las recetas y no en las tomas.

**Acceptance Scenarios**:

1. **Given** la lista de recetas, **When** abro "Ingredientes", **Then** veo los ingredientes
   activos de mi catálogo ordenados por nombre, con cuántas recetas activas usan cada uno.
2. **Given** un ingrediente, **When** lo renombro, **Then** el nombre cambia en todas las recetas
   que lo usan y no cambia en ninguna toma guardada.
3. **Given** un nombre que ya tiene otro ingrediente activo, **When** intento renombrar uno con
   ese nombre, **Then** la app lo indica y no lo cambia.
4. **Given** un ingrediente, **When** lo desactivo, **Then** deja de aparecer en las sugerencias,
   las recetas que lo usan lo conservan y lo muestran con la marca "desactivado".
5. **Given** "Desactivados" en Ingredientes, **When** pulso "Reactivar", **Then** vuelve a las
   sugerencias (pidiendo otro nombre si choca con uno activo).
6. **Given** un ingrediente desactivado que no usa ninguna receta ni ninguna toma, **When** pulso
   "Eliminar definitivamente" y confirmo, **Then** desaparece; si lo usa alguna, la app explica
   dónde y no lo permite.

---

### User Story 7 - El borrado completo incluye las recetas (Priority: P1)

Quiero que el borrado completo elimine también mis recetas, mi catálogo de ingredientes y los
desgloses de productos, porque revelan lo que como.

**Why this priority**: Cada función nueva que guarda datos debe quedar cubierta por el borrado
completo en la misma entrega (constitución).

**Independent Test**: Crear recetas (activas y desactivadas), ingredientes y tomas con platos;
hacer el borrado completo y comprobar que no queda nada.

**Acceptance Scenarios**:

1. **Given** recetas activas y desactivadas, ingredientes, tomas con platos y productos con
   desglose, **When** hago el borrado completo, **Then** no queda ninguna receta, ningún
   ingrediente, ninguna copia de plato ni ningún desglose.

---

### Edge Cases

- En una toma se cambia el nombre de un plato de receta por otro texto: el alimento deja de
  estar enlazado a la receta, se descarta su copia de ingredientes y se guarda suelto.
- En una toma se sustituye un plato por otra receta: se descarta la copia anterior y se copia la
  receta nueva.
- Al editar una toma ya guardada (hora, ración, notas), la copia de sus platos no se rehace a
  partir de la receta actual.
- La misma receta dos veces en una toma: cada plato tiene su propia copia y sus propios ajustes.
- El mismo ingrediente dos veces en una receta (por ejemplo, aceite en dos pasos): se permite;
  cada aparición tiene su cantidad.
- Cantidad cero, negativa o no numérica: se rechaza con explicación; vacía significa "sin
  cantidad".
- Peso final cero, negativo o no numérico: se rechaza; vacío significa "sin peso".
- Un ingrediente desactivado sigue en una receta y se anota esa receta: la toma lo copia
  igualmente.
- Se renombra un ingrediente con código de barras: el nombre nuevo pasa a ser mi nombre para ese
  código (función 2), y viceversa.
- Escribo sobre el nombre de un producto escaneado en el formulario de receta (también tras
  "Añadir sin nombre"): conserva su código y, al guardar, lo escrito pasa a ser mi nombre para
  ese código y el del ingrediente, como en las tomas (función 2, FR-014). Elegir una sugerencia
  sí lo sustituye por ese ingrediente (decisión del usuario del 2026-12-14).
- La lista estructurada de Open Food Facts trae ingredientes sin identificar o porcentajes
  ausentes: se muestran tal como vienen, sin porcentaje.
- La respuesta de "Volver a consultar" llega después de salir de la receta: se guarda en el
  móvil, pero no cambia ninguna toma.
- Un alimento escaneado suelto en una toma (función 2) no tiene ingredientes copiados: sigue
  igual que hoy.
- El borrado completo se interrumpe: los datos de esta función se recuperan igual que el resto
  (función 1).

## Requirements *(mandatory)*

### Functional Requirements

**Recetas**

- **FR-001**: El diario DEBE tener en su cabecera un acceso "Recetas" que abra la lista de
  recetas activas ordenadas por nombre, con "Nueva receta", "Desactivadas" e "Ingredientes".
- **FR-002**: Una receta DEBE tener nombre (obligatorio), al menos un ingrediente (en el orden en que se
  añaden; no se reordenan), peso final cocinado en gramos (opcional) y notas (opcional). NO tiene foto,
  pasos, categoría ni número de raciones.
- **FR-003**: NO DEBE haber dos recetas activas con el mismo nombre normalizado (sin distinguir
  mayúsculas, tildes ni espacios repetidos, como las sugerencias de la función 1).
- **FR-004**: Cada ingrediente de una receta DEBE poder llevar una cantidad positiva opcional con
  unidad g, ml o unidades.
- **FR-005**: Editar una receta NO DEBE alterar ninguna toma guardada.

**Catálogo de ingredientes**

- **FR-006**: Los ingredientes DEBEN formar un catálogo compartido: un mismo ingrediente puede
  estar en varias recetas.
- **FR-007**: Al añadir a una receta (o a un plato de una toma) un ingrediente con un nombre que
  no está en el catálogo, DEBE darse de alta automáticamente.
- **FR-008**: Al escribir un ingrediente, las sugerencias DEBEN mostrar primero los ingredientes
  activos del catálogo y después los alimentos del historial de tomas, sin los ocultos de la
  función 1. Elegir uno del historial lo da de alta en el catálogo.
- **FR-009**: Un código de barras DEBE corresponder como mucho a un ingrediente del catálogo; su
  nombre es mi nombre para ese código o, si no hay, el de Open Food Facts (función 2, FR-011).
  Renombrar ese ingrediente actualiza mi nombre para el código.
- **FR-010**: Una pantalla "Ingredientes" DEBE permitir renombrar, desactivar, reactivar y
  eliminar definitivamente ingredientes del catálogo. Renombrar cambia el nombre en todas las
  recetas y en ninguna toma guardada. NO DEBE haber dos ingredientes activos con el mismo nombre
  normalizado.

**Desactivar y eliminar**

- **FR-011**: Recetas e ingredientes NO DEBEN eliminarse al quitarlos de la vista: se
  desactivan ("Desactivar"), tras confirmación. Lo desactivado no aparece en las listas
  principales ni en las sugerencias, y se puede reactivar desde "Desactivadas" /
  "Desactivados".
- **FR-012**: Reactivar una receta o un ingrediente cuyo nombre ya usa uno activo DEBE pedir
  antes un nombre nuevo.
- **FR-013**: "Eliminar definitivamente" DEBE estar disponible solo para lo desactivado que no
  usa ninguna toma guardada (y, en un ingrediente, tampoco ninguna receta). En otro caso, la app
  explica por qué no se puede. Eliminar no se puede deshacer y pide confirmación.
- **FR-014**: Los textos NO DEBEN llamar "eliminar" a desactivar.

**Platos de receta en las tomas**

- **FR-015**: Las sugerencias del nombre de un alimento en una toma DEBEN incluir las recetas
  activas, marcadas como "Receta". Elegir una enlaza el alimento a la receta; la ración se elige
  como en la función 1.
- **FR-016**: Al guardar una toma, cada plato de receta DEBE guardar una copia propia de: nombre
  de la receta, ingredientes en orden (nombre, cantidad, unidad, código si lo tiene y referencia
  al ingrediente del catálogo), peso final y, para los productos escaneados, el texto de
  ingredientes, los alérgenos, las trazas y el desglose de Open Food Facts de ese momento. La
  copia de Open Food Facts DEBE guardarse separada de los datos del usuario.
- **FR-017**: La copia de una toma DEBE conservar la referencia al ingrediente del catálogo
  aunque este se renombre o desactive, para que una función posterior pueda aplicarle
  información del catálogo.
- **FR-018**: En la pantalla de la toma, cada plato de receta DEBE poder desplegarse para ver su
  copia y quitar o añadir ingredientes solo en esa toma; DEBE quedar al menos uno. Un plato
  ajustado lleva la marca "modificado".
- **FR-019**: En el diario, un plato de receta DEBE ocupar una línea con nombre, ración y la
  marca "Receta" (y "modificado" si se ajustó), sin la lista de ingredientes.
- **FR-020**: Un plato desplegado cuya receta sigue activa DEBE ofrecer "Ver receta", que abre
  la receta indicando que editarla no cambia esa toma.
- **FR-021**: En un plato desplegado, los productos escaneados DEBEN ofrecer "Ver producto"
  (ficha de la función 2).

**Productos escaneados y desglose de Open Food Facts**

- **FR-022**: Cada ingrediente de una receta, y los que se añaden a un plato en una toma, DEBEN
  ofrecer "Escanear" con el escáner de la función 2. El panel del escáner DEBE decir "Añadir a la
  receta" o "Añadir al plato" según desde dónde se abrió.
- **FR-023**: Un producto escaneado DEBE ser un único ingrediente que se puede desplegar para ver
  su desglose: los ingredientes que da Open Food Facts en orden, con el porcentaje si lo da, los
  subingredientes debajo de su ingrediente y la atribución "Datos de Open Food Facts (ODbL)". Sin
  desglose, DEBE mostrarse "Desglose no disponible" y el texto de ingredientes si existe; nunca
  "Sin ingredientes". El porcentaje es aproximado ("≈ 6,5 %", con un decimal); si es mayor que 0 pero
  redondea a 0 se muestra "< 0,1 %", y si es exactamente 0 no se muestra porcentaje, para no
  dar a entender que no lo contiene (decisión del usuario del 2026-12-14).

**Consultas a Open Food Facts (amplía la spec 2)**

- **FR-024**: Cada consulta DEBE pedir también la lista estructurada de ingredientes del
  producto, enviando solo el código de barras y la identificación de la app (spec 2, FR-016).
- **FR-025**: La lista estructurada DEBE guardarse con el resto de datos del producto, separada
  de los datos del usuario y marcada como de Open Food Facts (spec 2, FR-023).
- **FR-026**: Al añadir a una receta o a un plato un producto cuyo dato guardado no tiene lista
  estructurada porque se consultó antes de esta función, la app DEBE consultarlo una vez si las
  consultas están permitidas (aviso aceptado e interruptor activado). Si no lo están, no DEBE
  haber ninguna conexión. Esta consulta nace de la acción del usuario (spec 2, FR-019) y es la
  única excepción a no volver a pedir un producto guardado (spec 2, FR-024).
- **FR-027**: Si la consulta falla o no hay conexión, el ingrediente DEBE añadirse igualmente con
  "Desglose no disponible" y la receta DEBE ofrecer "Volver a consultar" en ese ingrediente. NO
  DEBE haber reintentos automáticos ni consultas en segundo plano.
- **FR-028**: Conseguir más tarde el desglose de un producto NO DEBE cambiar las copias de las
  tomas ya guardadas.

**Textos, logs y borrado**

- **FR-029**: Todos los textos nuevos DEBEN estar en los ficheros de traducción y respetar las
  palabras prohibidas.
- **FR-030**: Los nombres de recetas e ingredientes, las cantidades, las notas y los códigos NO
  DEBEN escribirse en los logs.
- **FR-031**: El borrado completo DEBE eliminar también las recetas (activas y desactivadas), el
  catálogo de ingredientes, las copias de los platos en las tomas (incluida su copia de Open Food
  Facts) y las listas estructuradas de ingredientes guardadas, con la misma recuperación ante
  interrupciones que el resto de datos.

### Key Entities *(include if feature involves data)*

- **Receta**: plato casero del usuario: nombre, peso final cocinado opcional, notas, estado
  (activa o desactivada, con la fecha) y fechas de creación y modificación.
- **Ingrediente**: elemento del catálogo compartido: nombre, código de barras opcional (como
  mucho un ingrediente por código) y estado (activo o desactivado).
- **Ingrediente de receta**: aparición de un ingrediente en una receta: posición, cantidad y
  unidad opcionales.
- **Alimento de una toma** (de la función 1): gana una referencia opcional a la receta, la copia
  del peso final de la receta y la marca "modificado".
- **Ingrediente copiado de un plato**: copia, dentro de un alimento de una toma, de un ingrediente
  en el momento de anotarlo: posición, nombre, cantidad, unidad, código y referencia al
  ingrediente del catálogo. No cambia al editar la receta o el catálogo.
- **Copia de Open Food Facts de un ingrediente copiado**: texto de ingredientes, alérgenos,
  trazas, desglose y fecha de consulta del producto en el momento de anotarlo. Separada de los
  datos del usuario.
- **Desglose de un producto de Open Food Facts**: lista estructurada de ingredientes de un
  producto guardado: posición, identificador normalizado, texto, porcentaje estimado opcional y
  subingredientes. Forma parte de los datos de Open Food Facts (función 2).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Crear una receta de 5 ingredientes escritos con ayuda de las sugerencias lleva
  menos de 2 minutos.
- **SC-002**: Anotar una toma con un plato de receta lleva lo mismo que anotar un alimento
  suelto: elegir la sugerencia, la ración y guardar, sin pasos adicionales.
- **SC-003**: El 100 % de las tomas guardadas conservan sus ingredientes copiados tras editar,
  desactivar o renombrar la receta o los ingredientes; nunca hay una toma con referencias a una
  receta o un ingrediente que ya no existen.
- **SC-004**: Con una receta de 20 ingredientes y productos con desglose de 30 elementos, abrir
  la receta o desplegar el plato muestra el contenido en menos de 1 segundo.
- **SC-005**: Durante el uso de la función, la app no hace ninguna conexión salvo las consultas
  a Open Food Facts que provoca el usuario (escanear, añadir un producto sin desglose, "Volver a
  consultar"); con las consultas desactivadas, ninguna.
- **SC-006**: Tras el borrado completo no queda ninguna receta, ingrediente, copia de plato ni
  desglose.
- **SC-007**: Un día con un año de datos que incluya platos de receta sigue cargándose en el
  mismo tiempo que exigía la función 1.

## Assumptions

- La ración de un plato de receta es pequeña, normal o grande, como en la función 1; las
  cantidades y el peso final se guardan pero no se usa ningún cálculo con ellos en esta función.
- La lista estructurada de ingredientes de Open Food Facts existe para muchos productos, pero no
  para todos; su formato exacto, qué campos trae y con qué frecuencia se revisarán en la
  planificación.
- Los productos guardados en el móvil antes de esta función no se vuelven a consultar por sí
  solos: solo al usarlos como ingrediente (FR-026) o con "Actualizar datos" en la ficha.
- Los ingredientes añadidos solo en una toma (US3) también se dan de alta en el catálogo, para
  que tengan referencia.
- Una toma solo puede tener ajustes en platos de receta; los alimentos sueltos siguen como en la
  función 1.
- El aspecto definitivo de las pantallas se revisará más adelante; esta versión prioriza el
  comportamiento.
- **Fuera de alcance**: etiquetado de componentes (gluten, lactosa, fructosa, fructanos…) y su
  relación con los identificadores de Open Food Facts, que irá en una especificación propia;
  recetas dentro de recetas; "Guardar como receta nueva" desde una toma; cálculos con gramos,
  nutrientes o raciones; foto, pasos, categoría o raciones que salen; relación de los alimentos
  sueltos de las tomas con el catálogo; análisis (función 4) y exportación o informe (función 5),
  que deberán incluir las recetas cuando se especifiquen.
