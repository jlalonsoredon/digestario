# Constitución de Digestario

Digestario es un diario de alimentos y molestias digestivas para Android. Ayuda a ver
**posibles asociaciones** entre lo que se come y el malestar, para comentarlas con un médico
o dietista. Fase actual: uso personal y portfolio. Objetivo posterior: publicación en Google
Play; todo diseño DEBE tenerlo en cuenta desde el principio.

## Principios fundamentales

### I. Local-first y red mínima (INNEGOCIABLE)

- Los datos del usuario DEBEN guardarse solo en el dispositivo. La v1 NO DEBE tener backend,
  cuentas ni sincronización.
- NO DEBE incluirse publicidad, analítica ni envío automático de informes de error.
- La única llamada de red permitida es la consulta a Open Food Facts, enviando solo el código
  de barras y la identificación de la app (`User-Agent`). Cualquier otra conexión saliente
  está prohibida.
- Toda dependencia nueva DEBE justificarse y revisarse para confirmar que no envía datos
  fuera del dispositivo.

**Justificación:** son datos de salud. No enviarlos a ningún sitio es la forma más sencilla y
verificable de protegerlos y de simplificar el formulario de seguridad de datos de Google Play.

### II. Cifrado y protección de los datos (INNEGOCIABLE)

- La base de datos DEBE estar cifrada con SQLCipher (`expo-sqlite` con `useSQLCipher: true`).
- La clave DEBE ser aleatoria, generarse en el dispositivo y guardarse con `expo-secure-store`.
  NUNCA puede aparecer en el código, en el repositorio ni en logs.
- La base de datos DEBE excluirse de la copia automática de Android (o desactivarse dicha
  copia): no se admiten copias en la nube sin cifrar.
- NO DEBEN escribirse datos de salud en logs.
- El bloqueo biométrico (`expo-local-authentication`) es opcional para el usuario.

**Justificación:** el dispositivo puede perderse o copiarse; los datos deben ser ilegibles
fuera de la app.

### III. Sin diagnósticos (INNEGOCIABLE)

- La app NO DEBE diagnosticar, tratar ni recomendar dietas.
- Los textos DEBEN hablar de "posible asociación". Están prohibidas expresiones como "eres
  intolerante", "causa" o equivalentes.
- Todo resultado de análisis DEBE mostrar los recuentos en que se basa.
- Cuando el análisis implique al gluten, la app DEBE avisar de que no se retire de la dieta
  antes de las pruebas de celiaquía sin consultar al médico.

- Cuidar los textos NO basta para que la app quede fuera de la categoría de producto
  sanitario: el análisis de posibles asociaciones puede bastar para que lo sea. Antes de
  publicar se DEBE revisar la clasificación según MDCG 2019-11 con la finalidad declarada y
  las funciones reales de la app, y cualquier cambio en el análisis DEBE reevaluarse.

**Justificación:** evita daños al usuario y reduce el riesgo de que la app se considere
producto sanitario (MDCG 2019-11), aunque no lo elimina; por eso la clasificación se revisa
expresamente antes de publicar.

### IV. Control del usuario sobre sus datos

- El usuario DEBE poder exportar todos sus datos.
- El usuario DEBE poder borrar todos sus datos de forma completa e irreversible.
- Ambas funciones DEBEN cubrirse con pruebas automatizadas.

**Justificación:** los datos son del usuario; además lo exigen el RGPD y Google Play.

### V. Solo datos ficticios (INNEGOCIABLE)

- NUNCA se usan registros reales en código, pruebas, capturas, logs, especificaciones ni
  conversaciones con el asistente. Solo datos inventados.

**Justificación:** impide filtraciones accidentales de datos de salud a través del repositorio
o de herramientas externas.

### VI. Integridad de los datos de dominio

- **Entidades:** alimento, receta, ingrediente de receta, registro de consumo, evento de
  síntoma y factor (estrés, sueño, medicación, menstruación).
- **Síntoma:** tipo, hora de inicio, intensidad 0-10, duración y notas.
- **Días sin molestias:** DEBEN poder registrarse explícitamente. Un día sin datos NO es un
  día sin síntomas.
- **Recetas:** las raciones se calculan sobre el peso final cocinado.
- **Histórico inmutable:** cada registro guarda una copia de ingredientes y valores; editar
  una receta o un alimento NO DEBE alterar registros pasados.
- **Fechas:** se guardan en UTC junto con la zona horaria local.
- **Componentes:** los ingredientes se etiquetan (lactosa, gluten, fructosa, fructanos...).
  "Desconocido" es un valor distinto de "no contiene" y NO DEBE confundirse con él.
- **Análisis:** compara la frecuencia de síntomas con y sin cada componente, en ventanas de
  tiempo configurables y con un mínimo de repeticiones antes de mostrar una posible asociación.

**Justificación:** un análisis honesto exige distinguir ausencia de dato, ausencia de síntoma
y ausencia de componente.

### VII. La especificación manda

- Se sigue Spec-Driven Development: principios → especificar → planificar → tareas →
  implementar.
- Una especificación por función. NO se programa ninguna función sin especificación aprobada.
- Si cambia el comportamiento, primero se actualiza la especificación y después el código.
- Cada criterio de aceptación DEBE poder comprobarse.

**Justificación:** mantiene el alcance controlado y deja trazabilidad para revisión y
portfolio.

### VIII. Desarrollo guiado por pruebas y calidad verificable (INNEGOCIABLE)

- Se sigue TDD con el ciclo rojo-verde-refactorizar:
  1. Las pruebas se escriben **antes** que el código de producción, a partir de los criterios
     de aceptación de la especificación.
  2. Se ejecutan y DEBE comprobarse que fallan (rojo) por el motivo esperado.
  3. Solo entonces se escribe el código mínimo para que pasen (verde).
  4. Se refactoriza manteniendo todas las pruebas en verde.
- NO se escribe código de producción sin una prueba que falle y lo justifique.
- Las pruebas NO DEBEN alterarse para conseguir que pasen. Está prohibido debilitar
  aserciones, cambiar los valores esperados, saltar, desactivar, marcar como pendientes o
  borrar pruebas, o simular (mock) la unidad que se está probando.
- Si una prueba es incorrecta, se DEBE parar y explicar el motivo. Solo puede cambiarse con
  aprobación explícita del responsable del proyecto y, si el fallo viene de la especificación,
  se actualiza primero la especificación (principio VII).
- Las pruebas son obligatorias en especial para: cálculos de nutrientes y raciones, análisis,
  migraciones, cifrado, exportación y borrado.
- Una tarea solo está terminada con tipos, lint y pruebas en verde.
- Cámara y cifrado DEBEN verificarse además en un dispositivo o emulador Android.
- La lógica de dominio DEBE ser TypeScript puro, separada de la interfaz y del almacenamiento,
  para poder probarse de forma aislada.
- Los cambios de esquema DEBEN hacerse siempre mediante migraciones versionadas y probadas.

**Justificación:** escribir la prueba primero obliga a concretar el comportamiento esperado, y
mantenerla intacta garantiza que el código cumple ese comportamiento y no al revés. Los
errores en cálculos, migraciones o borrado afectan directamente a la fiabilidad y la
privacidad de los datos del usuario.

## Restricciones técnicas y fuentes de datos

- **Plataforma de la v1:** solo Android. iOS y web quedan fuera de alcance.
- **Stack:** React Native + Expo (versión estable), TypeScript en modo estricto, `expo-sqlite`
  con SQLCipher, `expo-camera` para códigos de barras y `expo-secure-store` para la clave.
- **Compilación:** se usa una compilación de desarrollo propia, porque SQLCipher no funciona
  en Expo Go.
- **Documentación:** antes de usar una API de Expo se consulta la documentación de la versión
  estable en uso.
- **Convenciones:** código e identificadores en inglés; interfaz, especificaciones y
  documentación en castellano. Los textos de interfaz van en ficheros de traducción
  (euskera previsto más adelante).
- **Open Food Facts:** licencia ODbL. La app DEBE mostrar la atribución, guardar sus datos en
  tablas separadas sin mezclarlos con otras fuentes, respetar sus límites de uso y cachear en
  el dispositivo. Siempre DEBE poder introducirse un alimento a mano.
- **BEDCA / USDA FoodData Central:** NO se importan datos sin revisar antes sus condiciones de
  uso.

## Flujo de trabajo y control de calidad

- **Orden previsto de funciones:**
  1. Registro manual de comidas y síntomas (con almacenamiento cifrado) y borrado completo
     de todos los datos.
  2. Escaneo de códigos de barras.
  3. Recetas con ingredientes.
  4. Análisis de posibles asociaciones.
  5. Informe PDF y exportación.
- **Borrado desde el inicio:** cada función nueva que guarde datos DEBE quedar cubierta por el
  borrado completo (y sus pruebas) en la misma entrega, no en una posterior.
- **Orden de las tareas:** en cada `tasks.md`, las tareas de prueba de una función DEBEN ir
  antes que las de implementación que cubren, y la implementación depende de que esas pruebas
  existan y fallen.
- **Revisión de cumplimiento:** cada plan (`/speckit-plan`) DEBE pasar la comprobación de
  esta constitución antes de generar tareas, y cada revisión de código DEBE verificarla.
- **Antes de publicar en Google Play** se revisan las condiciones vigentes de: declaración de
  apps de salud y formulario de seguridad de los datos; política de privacidad y RGPD;
  clasificación como producto sanitario (MDCG 2019-11); prueba cerrada exigida a cuentas
  personales de desarrollador; marca y dominio del nombre "Digestario".
- **Decisiones pendientes** (DEBEN resolverse antes de publicar): identificador del paquete
  Android (no se puede cambiar tras publicar), licencia del repositorio y si será público, y
  versión mínima de Android.

## Gobernanza

- Esta constitución prevalece sobre cualquier otra práctica del proyecto. `CLAUDE.md` es la
  guía de desarrollo en el día a día y DEBE mantenerse coherente con ella.
- Si una tarea exige saltarse algún principio, se DEBE parar y preguntar al responsable del
  proyecto antes de continuar. No se admiten excepciones implícitas.
- **Enmiendas:** se documentan en este fichero con su informe de impacto, las aprueba el
  responsable del proyecto y, si afectan a funciones ya especificadas, se actualizan antes
  las especificaciones afectadas.
- **Versionado semántico:** MAYOR para eliminar o redefinir principios de forma incompatible;
  MENOR para añadir principios o secciones, o ampliar materialmente su contenido; PARCHE para
  aclaraciones y correcciones de redacción.
- **Cumplimiento:** toda especificación, plan y revisión de código DEBE comprobar estos
  principios; cualquier complejidad o dependencia añadida DEBE justificarse.

**Versión**: 1.2.0 | **Ratificada**: 2026-12-05 | **Última enmienda**: 2026-12-05
