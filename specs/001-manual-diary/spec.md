# Feature Specification: Diario manual de comidas y síntomas (producto mínimo viable)

**Feature Branch**: `001-manual-diary`

**Created**: 2026-12-10

**Status**: Draft

**Input**: User description: "Primer producto mínimo viable de Digestario: registro manual de comidas y síntomas con almacenamiento cifrado en el dispositivo. El usuario puede anotar qué ha comido (alimento escrito a mano, cantidad aproximada y hora), anotar síntomas digestivos (tipo, hora de inicio, intensidad 0-10, duración y notas) y marcar explícitamente un día sin molestias, sabiendo que un día sin datos no equivale a un día sin síntomas. Puede ver su diario por días y editar o eliminar cada registro. Las fechas se guardan en UTC junto con la zona horaria local. Sin escaneo de códigos de barras, recetas, análisis ni exportación, que irán en funciones posteriores. Incluye el borrado completo de todos los datos."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Anotar lo que he comido (Priority: P1)

Como persona con molestias digestivas, quiero anotar rápidamente cada toma (desayuno, comida,
etc.) con los alimentos y bebidas que he tomado y su ración aproximada, para tener un registro
fiable que revisar después con mi médico o dietista.

**Why this priority**: Sin registro de comidas no hay diario. Es el dato que más se repite al
día y el que más cuesta recordar a posteriori.

**Independent Test**: Se puede probar por sí sola anotando varias tomas en distintos momentos,
cerrando y volviendo a abrir la app, y comprobando que siguen ahí con sus datos.

**Acceptance Scenarios**:

1. **Given** que son las 08:15, **When** creo una toma nueva, **Then** la app propone la hora
   actual y el tipo "desayuno", y puedo cambiar el tipo en un desplegable o dejarlo vacío.
2. **Given** una toma nueva, **When** añado "Café con leche" (ración normal) y "Tostada con
   aceite" (ración grande) y guardo, **Then** la toma aparece en el día de hoy con los dos
   alimentos y sus raciones.
3. **Given** que ya anoté "Yogur natural" otro día, **When** escribo "yog" en el alimento,
   **Then** la app me sugiere "Yogur natural" y puedo elegirlo.
4. **Given** una toma sin ningún alimento, **When** intento guardarla, **Then** la app no la
   guarda y me indica que hace falta al menos un alimento.
5. **Given** que indico una hora futura, **When** intento guardar, **Then** la app no la guarda
   y me indica que la hora no puede ser posterior a la actual.
6. **Given** una toma guardada, **When** cierro la app por completo y la vuelvo a abrir,
   **Then** la toma sigue en su día con los mismos datos.

---

### User Story 2 - Anotar síntomas digestivos (Priority: P1)

Quiero anotar cada molestia digestiva con su tipo, cuándo empezó, su intensidad y notas, y
poder dejarla "en curso" mientras dura, para ver después cuándo y cómo me encuentro mal.

**Why this priority**: Junto con las comidas, es el otro dato imprescindible. Sin síntomas no
habrá nada que relacionar en la función de análisis.

**Independent Test**: Se puede probar por sí sola anotando síntomas de distintos tipos, unos
cerrados y otros en curso, y comprobando cómo se guardan y se muestran.

**Acceptance Scenarios**:

1. **Given** la app abierta, **When** anoto "hinchazón", inicio a las 14:00, intensidad 6 y fin
   a las 16:30, **Then** el síntoma aparece en el día de hoy con una duración de 2 h 30 min.
2. **Given** que aún me duele, **When** guardo el síntoma sin fin, **Then** queda "en curso" y
   más tarde puedo cerrarlo indicando la hora de fin o la duración.
3. **Given** un síntoma en curso que empezó hace más de 10 horas, **When** abro la app,
   **Then** el síntoma aparece cerrado con fin en su inicio más 10 horas y marcado como
   "cerrado automáticamente", y puedo corregir la hora real de fin.
4. **Given** que corrijo la hora de fin de un síntoma cerrado automáticamente, **When** guardo,
   **Then** deja de estar marcado como "cerrado automáticamente".
5. **Given** que elijo el tipo "otro", **When** intento guardar sin describirlo, **Then** la app
   no lo guarda y me pide una descripción breve.
6. **Given** el formulario de síntoma, **When** intento indicar una intensidad fuera de 0-10 o
   una duración de más de 72 horas, **Then** la app no lo permite.
7. **Given** un síntoma que empezó a las 23:00 y duró 3 horas, **When** consulto el diario,
   **Then** aparece en el día en que empezó y no en el siguiente.

---

### User Story 3 - Borrar todos mis datos (Priority: P1)

Quiero poder borrar de una vez todos mis datos de la app, de forma definitiva, para tener el
control total sobre mi información de salud.

**Why this priority**: Es un principio innegociable del proyecto (control del usuario) y debe
existir desde la primera versión que guarde datos.

**Independent Test**: Se puede probar anotando tomas, síntomas y días sin molestias,
borrándolo todo y comprobando que la app queda como recién instalada.

**Acceptance Scenarios**:

1. **Given** datos anotados, **When** elijo "borrar todos mis datos" en los ajustes, **Then** la
   app me explica que el borrado es definitivo y me pide escribir "BORRAR" para confirmar.
2. **Given** la pantalla de confirmación, **When** escribo cualquier otro texto, **Then** el
   botón de borrar no se activa.
3. **Given** que escribo "BORRAR" y confirmo, **When** el borrado termina, **Then** vuelve a
   aparecer el aviso inicial, el diario no muestra ningún registro y no queda ninguna
   sugerencia de alimentos.
4. **Given** que cancelo, **When** vuelvo al diario, **Then** todos los datos siguen intactos.
5. **Given** que el borrado se interrumpe (por ejemplo, la app se cierra a mitad), **When**
   vuelvo a abrir la app, **Then** o bien no se ha borrado nada o bien se ha borrado todo;
   nunca queda un borrado a medias.

---

### User Story 4 - Aviso inicial (Priority: P1)

La primera vez que abro la app quiero entender qué es Digestario y qué no es, y cómo trata mis
datos, antes de empezar a usarla.

**Why this priority**: Refuerza el principio de no hacer diagnósticos y explica la privacidad
desde el primer momento; es requisito para usar el resto de la app.

**Independent Test**: Se puede probar instalando la app y abriéndola por primera vez.

**Acceptance Scenarios**:

1. **Given** la app recién instalada, **When** la abro, **Then** veo un aviso que explica que
   Digestario es un diario personal, que no diagnostica ni recomienda dietas, y que los datos
   se guardan solo en el móvil y cifrados.
2. **Given** el aviso, **When** no lo acepto, **Then** no puedo acceder al diario.
3. **Given** que lo he aceptado, **When** vuelvo a abrir la app, **Then** no se muestra de nuevo
   y puedo consultarlo desde los ajustes.

---

### User Story 5 - Marcar un día sin molestias (Priority: P2)

Quiero indicar expresamente que un día no he tenido molestias, para que ese día cuente como
"sin molestias" y no se confunda con un día en el que simplemente no anoté nada.

**Why this priority**: Es imprescindible para que el análisis posterior sea honesto, pero el
diario ya aporta valor sin ello.

**Independent Test**: Se puede probar marcando un día sin molestias, dejando otro sin datos y
comprobando que el diario los muestra de forma claramente distinta.

**Acceptance Scenarios**:

1. **Given** un día sin síntomas que empezaran ese día, **When** lo marco como "sin molestias",
   **Then** el diario lo muestra como día sin molestias.
2. **Given** un día en el que no he anotado síntomas ni lo he marcado, **When** lo consulto,
   **Then** el diario lo muestra como "sin datos", nunca como "sin molestias".
3. **Given** un día con algún síntoma que empezó ese día, **When** intento marcarlo "sin
   molestias", **Then** la app no lo permite y me explica por qué.
4. **Given** un día marcado "sin molestias", **When** anoto un síntoma que empieza ese día,
   **Then** la app me avisa y, si confirmo, guarda el síntoma y quita la marca; si cancelo, no
   guarda el síntoma.
5. **Given** un síntoma que empezó ayer a las 23:00 y terminó hoy a las 02:00, **When** marco
   hoy como "sin molestias", **Then** la app lo permite.
6. **Given** un día futuro, **When** intento marcarlo, **Then** la app no lo permite.

---

### User Story 6 - Revisar, corregir y eliminar mis registros (Priority: P2)

Quiero ver mi diario día a día en una sola línea de tiempo, moverme entre días y corregir o
eliminar cualquier toma o síntoma que anoté mal.

**Why this priority**: Los errores al anotar son frecuentes; sin poder corregirlos el diario
pierde fiabilidad. Ver el día es además la forma de comprobar lo anotado.

**Independent Test**: Se puede probar anotando registros en varios días, navegando entre ellos,
editando una toma y eliminando un síntoma.

**Acceptance Scenarios**:

1. **Given** registros en varios días, **When** abro el diario, **Then** veo el día de hoy con
   su estado arriba y, debajo, sus tomas y síntomas juntos en una línea de tiempo ordenada por
   hora; y puedo ir al día anterior, al siguiente (sin pasar de hoy) o a una fecha concreta.
2. **Given** una toma guardada, **When** añado un alimento, cambio la ración de otro y guardo,
   **Then** el diario muestra la toma con los cambios.
3. **Given** una toma con un único alimento, **When** quito ese alimento, **Then** la app me
   pregunta si quiero eliminar la toma entera; si cancelo, la toma sigue como estaba.
4. **Given** un síntoma guardado, **When** lo elimino y confirmo, **Then** desaparece del
   diario de forma definitiva.
5. **Given** que pulso eliminar sobre un registro, **When** cancelo la confirmación, **Then** el
   registro sigue intacto.
6. **Given** que cambio la hora de una toma a otro día, **When** guardo, **Then** la toma pasa a
   aparecer en el día nuevo.
7. **Given** una sugerencia mal escrita ("yogurr"), **When** la mantengo pulsada y elijo
   quitarla, **Then** deja de sugerirse y los registros que la usan no cambian.

---

### Edge Cases

- **Cambio de zona horaria**: un registro hecho en otra zona horaria se muestra en el día y la
  hora locales del momento en que se anotó, no recalculados con la zona actual.
- **Cambio de hora (verano/invierno)**: los registros de la hora repetida o saltada se ordenan
  correctamente porque se guardan con su instante exacto y su zona horaria.
- **Medianoche**: una toma anotada a las 00:10 pertenece al nuevo día y se propone como
  "picoteo".
- **Cierre automático sin abrir la app**: si la app no se abre en días, el síntoma en curso se
  cierra al abrirla, igualmente con fin en su inicio más 10 horas.
- **Síntoma en curso y día sin molestias**: un síntoma en curso pertenece al día en que empezó;
  no impide marcar los días siguientes.
- **Sugerencia sin uso**: al eliminar o editar el último registro que usaba un alimento, ese
  alimento deja de sugerirse.
- **Mayúsculas y espacios**: "Yogur natural" y "yogur natural " se consideran la misma
  sugerencia.
- **Texto largo**: la app avisa al acercarse al límite y no permite superarlo.
- **Fallo al guardar** (almacenamiento lleno u otro error): la app avisa de que no se ha podido
  guardar y conserva lo escrito en el formulario para reintentar.
- **App cerrada a mitad de un formulario**: lo no guardado se pierde; lo ya guardado no se
  altera.

## Requirements *(mandatory)*

### Functional Requirements

**Aviso inicial**

- **FR-001**: La primera vez que se abre la app, y tras un borrado completo, la app DEBE mostrar
  un aviso que explique que Digestario es un diario personal, que no diagnostica, no trata ni
  recomienda dietas, y que los datos se guardan solo en el dispositivo y cifrados.
- **FR-002**: El usuario DEBE aceptar el aviso para acceder al diario. El aviso DEBE poder
  consultarse después desde los ajustes.

**Tomas**

- **FR-003**: El usuario DEBE poder anotar una toma con: fecha y hora (obligatoria), tipo
  (opcional), uno o más alimentos (al menos uno) y notas (opcional, hasta 1000 caracteres).
- **FR-004**: El tipo de toma DEBE elegirse en un desplegable entre: desayuno, media mañana,
  comida, merienda, cena y picoteo, o dejarse vacío.
- **FR-005**: Al crear una toma, la app DEBE proponer el tipo según la hora local indicada:
  desayuno 05:00–10:59, media mañana 11:00–12:59, comida 13:00–15:59, merienda 16:00–19:59,
  cena 20:00–23:59 y picoteo 00:00–04:59. La propuesta se actualiza si cambia la hora, salvo
  que el usuario haya elegido el tipo a mano.
- **FR-006**: Cada alimento de una toma DEBE tener un nombre (texto libre, 1-100 caracteres) y
  una ración opcional: pequeña, normal o grande. Las bebidas se anotan como alimentos.
- **FR-007**: La fecha y hora de una toma DEBE proponer por defecto el momento actual y permitir
  cualquier momento pasado; NO DEBE permitir momentos futuros.

**Sugerencias de alimentos**

- **FR-008**: Al escribir el nombre de un alimento, la app DEBE sugerir alimentos ya usados en
  registros del usuario que contengan el texto escrito, sin distinguir mayúsculas, tildes ni
  espacios sobrantes.
- **FR-009**: Las sugerencias DEBEN salir solo de los registros del propio usuario en el
  dispositivo.
- **FR-010**: El usuario DEBE poder quitar una sugerencia con una pulsación larga, sin modificar
  los registros que usan ese alimento.
- **FR-011**: Un alimento DEBE dejar de sugerirse cuando ningún registro lo use.

**Síntomas**

- **FR-012**: El usuario DEBE poder anotar un síntoma con: tipo (obligatorio), fecha y hora de
  inicio (obligatoria, no futura), intensidad de 0 a 10 en números enteros (obligatoria), fin
  (opcional) y notas (opcional, hasta 1000 caracteres).
- **FR-013**: El tipo de síntoma DEBE elegirse de esta lista: dolor abdominal, hinchazón, gases,
  diarrea, estreñimiento, náuseas, vómitos, ardor o reflujo, y otro. Si es "otro", la
  descripción breve (1-60 caracteres) es obligatoria. Cada síntoma tiene un único tipo.
- **FR-014**: El fin de un síntoma DEBE poder indicarse como hora de fin o como duración en
  horas y minutos. La duración resultante DEBE ser mayor que cero y no superar 72 horas.
- **FR-015**: Un síntoma sin fin DEBE quedar "en curso" y mostrarse así en el diario.
- **FR-016**: Cuando un síntoma lleve en curso 10 horas, la app DEBE cerrarlo con fin en su
  inicio más 10 horas y marcarlo como "cerrado automáticamente". El cierre se aplica, a más
  tardar, la siguiente vez que se abre la app.
- **FR-017**: El usuario DEBE poder corregir el fin de un síntoma cerrado automáticamente; al
  hacerlo, la marca de "cerrado automáticamente" desaparece.
- **FR-018**: Un síntoma DEBE pertenecer al día local en que empezó.

**Días sin molestias**

- **FR-019**: El usuario DEBE poder marcar y desmarcar como "sin molestias" un día de hoy o
  anterior; NO DEBE poder marcar un día futuro.
- **FR-020**: La app NO DEBE permitir marcar como "sin molestias" un día que tenga algún síntoma
  que empezó ese día.
- **FR-021**: Al anotar un síntoma que empieza en un día marcado "sin molestias", la app DEBE
  avisar y, solo si el usuario confirma, guardar el síntoma y quitar la marca.
- **FR-022**: El diario DEBE distinguir visualmente tres estados de cada día: con síntomas, sin
  molestias (marcado por el usuario) y sin datos.

**Diario, edición y eliminación**

- **FR-023**: El diario DEBE mostrar un día cada vez: arriba su estado y debajo sus tomas y
  síntomas juntos en una única línea de tiempo ordenada por hora. Empieza por el día de hoy y
  permite ir al día anterior, al siguiente (sin pasar de hoy) y a una fecha concreta.
- **FR-024**: El usuario DEBE poder editar cualquier campo de una toma o síntoma guardado, con
  las mismas validaciones que al crearlo, y añadir, cambiar o quitar alimentos de una toma.
- **FR-025**: Si el usuario quita el último alimento de una toma, la app DEBE preguntarle si
  quiere eliminar la toma entera; una toma nunca puede quedar sin alimentos.
- **FR-026**: El usuario DEBE poder eliminar cualquier toma o síntoma tras una confirmación; la
  eliminación es definitiva y no deja copias del registro eliminado.

**Fechas**

- **FR-027**: Cada registro DEBE guardar su instante en tiempo universal (UTC) junto con la zona
  horaria local en que se anotó, y mostrarse en la hora local de esa zona. El día de un registro
  va de 00:00 a 23:59 en esa hora local.

**Borrado completo**

- **FR-028**: El usuario DEBE poder borrar todos sus datos desde los ajustes, tras una pantalla
  que explique que el borrado es definitivo, escribiendo "BORRAR" para confirmar.
- **FR-029**: El borrado completo DEBE eliminar todas las tomas, síntomas, marcas de días sin
  molestias, sugerencias y la aceptación del aviso, y dejar la app en el mismo estado que tras
  una instalación nueva.
- **FR-030**: El borrado completo DEBE ser atómico: si se interrumpe, no puede quedar un estado
  intermedio con parte de los datos borrados.

**Privacidad y seguridad**

- **FR-031**: Todos los datos del diario DEBEN guardarse solo en el dispositivo y cifrados, de
  forma que no puedan leerse copiando los ficheros de la app fuera de ella.
- **FR-032**: Esta función NO DEBE realizar ninguna conexión de red.
- **FR-033**: Los datos del diario NO DEBEN incluirse en la copia de seguridad automática del
  sistema.
- **FR-034**: Ningún dato del diario (alimentos, síntomas, notas, horas) DEBE aparecer en los
  registros técnicos (logs) de la app.
- **FR-035**: Todos los textos de la interfaz DEBEN estar en castellano y proceder de ficheros de
  traducción.
- **FR-036**: Ningún texto de la app DEBE sugerir diagnósticos, causas ni recomendaciones de
  dieta.

### Key Entities *(include if feature involves data)*

- **Toma (registro de consumo)**: un momento en que el usuario come o bebe. Atributos: instante y
  zona horaria local, tipo (opcional), notas (opcionales) y uno o más alimentos.
- **Alimento de una toma**: cada cosa tomada en una toma. Atributos: nombre (texto libre) y
  ración (pequeña, normal, grande o sin indicar). En esta función no hay catálogo de alimentos;
  el catálogo y sus componentes llegarán en funciones posteriores.
- **Sugerencia de alimento**: un nombre de alimento ya usado por el usuario. Se deriva de sus
  registros; el usuario puede ocultarla.
- **Síntoma (evento de síntoma)**: una molestia digestiva. Atributos: tipo, descripción (solo si
  el tipo es "otro"), instante de inicio y zona horaria local, intensidad 0-10, fin (opcional;
  si falta, está en curso), si fue cerrado automáticamente y notas (opcionales).
- **Día sin molestias**: la afirmación del usuario de que en un día local concreto no tuvo
  molestias. Atributos: día local y momento en que se marcó. Es incompatible con que ese día
  empiece algún síntoma.
- **Aceptación del aviso**: constancia de que el usuario aceptó el aviso inicial y cuándo.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Una persona que use la app por primera vez puede anotar una toma con dos alimentos
  en menos de 30 segundos y un síntoma en menos de 30 segundos, desde la pantalla del diario.
- **SC-002**: El 100 % de los registros guardados siguen presentes y sin cambios tras cerrar y
  reabrir la app, y tras reiniciar el dispositivo.
- **SC-003**: Tras el borrado completo, no queda ningún registro ni sugerencia del usuario
  recuperable desde la app, y la app muestra el aviso inicial como en una instalación nueva.
- **SC-004**: Una copia de los ficheros de la app hecha fuera de ella no permite leer ningún
  alimento, síntoma ni nota en texto claro.
- **SC-005**: Durante el uso de esta función, la app no realiza ninguna conexión de red.
- **SC-006**: En cualquier día del diario, el usuario identifica a simple vista si es un día con
  síntomas, sin molestias o sin datos (comprobable en prueba con usuarios: 9 de cada 10 lo
  identifican correctamente sin ayuda).
- **SC-007**: Con un año de uso diario (unas 1000 tomas y 1000 síntomas), abrir cualquier día del
  diario tarda menos de 1 segundo en un móvil Android de gama media.
- **SC-008**: Ningún síntoma permanece "en curso" más de 10 horas sin quedar cerrado y marcado
  como "cerrado automáticamente" la siguiente vez que se abre la app.

## Assumptions

- **Usuario único**: la app la usa una sola persona en su dispositivo; no hay perfiles ni
  cuentas.
- **Fuera de alcance**: escaneo de códigos de barras, catálogo de alimentos y sus componentes
  (lactosa, gluten...), recetas, repetir una toma anterior, factores (estrés, sueño, medicación,
  menstruación), análisis de posibles asociaciones, exportación, informe PDF, bloqueo
  biométrico, recordatorios, notificaciones y euskera. Llegarán, si se decide, en funciones
  posteriores con su propia especificación.
- **Sin papelera**: eliminar un registro o borrarlo todo es definitivo; no hay deshacer.
- **Edición sin historial**: en esta función los registros no copian datos de otras entidades,
  así que editar un registro reemplaza sus valores. La regla de guardar copia de ingredientes y
  valores se aplicará cuando existan alimentos y recetas reutilizables.
- **Franjas de tipo de toma**: son fijas en esta función; no se configuran en los ajustes.
- **Calendario**: la semana empieza en lunes y las fechas se muestran en formato español
  (dd/mm/aaaa, 24 horas).
- **Plataforma**: solo Android, según la constitución del proyecto.

### Decisiones confirmadas (2026-12-10)

Tomadas con el responsable del proyecto en una entrevista por rondas:

1. Ración pequeña, normal o grande, indicada por alimento.
2. Factores, etiquetado de componentes y bloqueo biométrico fuera de este primer producto.
3. Eliminar un registro y el borrado completo son definitivos, sin deshacer.
4. Comidas agrupadas en tomas con varios alimentos; las bebidas son alimentos.
5. Sugerencias de alimentos solo del historial propio, que se pueden quitar.
6. Tipo de toma propuesto según franjas horarias fijas y cambiable en un desplegable.
7. Notas también en las tomas.
8. Síntomas con un único tipo de la lista más "otro"; pueden quedar en curso y se cierran
   automáticamente a las 10 horas, marcados como tales y corregibles.
9. Día de 00:00 a 23:59 en hora local; registros en cualquier día pasado, nunca en el futuro.
10. Las cuatro reglas del día sin molestias de la historia 5.
11. Diario en una sola línea de tiempo con el estado del día arriba.
12. Borrado completo escribiendo "BORRAR"; vuelve el aviso inicial y se vacían las sugerencias.
13. Aviso inicial obligatorio, consultable después en los ajustes.
14. Límites: alimento 100 caracteres, "otro" 60, notas 1000.
15. Objetivos: toma con dos alimentos y síntoma en menos de 30 s; abrir un día en menos de 1 s.
