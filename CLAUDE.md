# Digestario

Diario de alimentos y molestias digestivas. Ayuda a ver **posibles asociaciones** entre lo
que se come y el malestar, para comentarlas con un médico o dietista.

- **Fase actual:** uso personal y portfolio.
- **Objetivo posterior:** publicación en Google Play. Diseñar desde el principio pensando en ello.
- **Plataforma de la v1:** solo Android. iOS y web quedan fuera.

## Reglas innegociables

1. **Local-first.** Los datos del usuario se guardan solo en el dispositivo. Sin backend, cuentas ni sincronización en la v1.
2. **Cifrado.** Base de datos cifrada con SQLCipher. Clave aleatoria generada en el dispositivo y guardada con `expo-secure-store`; nunca en el código ni en el repositorio.
3. **Sin terceros.** Sin publicidad, analítica ni envío automático de informes de error.
4. **Red mínima.** La única llamada externa permitida es la consulta a Open Food Facts, enviando el código de barras y la identificación de la app (`User-Agent`).
5. **Sin diagnósticos.** La app no diagnostica, no trata ni recomienda dietas. Usar "posible asociación"; nunca "eres intolerante" ni "causa".
6. **Control del usuario.** Debe poder exportar y borrar todos sus datos.
7. **Datos ficticios.** Nunca usar registros reales en código, pruebas, capturas, logs o conversaciones con el asistente.
8. **Sin copias en la nube no cifradas.** Desactivar o excluir la base de datos de la copia automática de Android.

Si una tarea exige saltarse alguna regla, parar y preguntar.

## Stack

- React Native + Expo, TypeScript en modo estricto.
- `expo-sqlite` con `useSQLCipher: true` (config plugin).
- Códigos de barras con un módulo propio (CameraX + ZXing), leídos en el dispositivo. No usar
  `expo-camera` ni ML Kit: envían telemetría a Google.
- `expo-secure-store` para la clave; bloqueo biométrico opcional con `expo-local-authentication`.
- Compilación de desarrollo propia: **SQLCipher no funciona en Expo Go**.
- Usar la versión estable de Expo y consultar la documentación de esa versión antes de usar una API.
- No añadir dependencias sin justificarlo, y revisar si envían datos fuera.

## Flujo de trabajo: Spec-Driven Development (Spec Kit)

- Principios → especificar → planificar → tareas → implementar.
- Una especificación por función. No programar una función sin especificación aprobada.
- Antes de escribir o rehacer una especificación, entrevistar al usuario con `grill-me`
  (preguntas por rondas con respuesta recomendada). No decidir por él el alcance ni las reglas.
- La especificación manda: si cambia el comportamiento, se actualiza primero.
- Cada criterio de aceptación debe poder comprobarse.

Orden previsto:

1. Registro manual de comidas y síntomas (con almacenamiento cifrado) y borrado completo de todos los datos.
2. Escaneo de códigos de barras.
3. Recetas con ingredientes.
4. Análisis de posibles asociaciones.
5. Informe PDF y exportación.

Cada función nueva que guarde datos debe quedar cubierta por el borrado completo en la misma entrega.

## Reglas de dominio

- **Entidades:** alimento, receta, ingrediente de receta, registro de consumo, evento de síntoma, factor (estrés, sueño, medicación, menstruación).
- **Síntoma:** tipo, hora de inicio, intensidad 0-10, duración y notas.
- **Días sin molestias:** deben poder registrarse. Un día sin datos no es un día sin síntomas.
- **Recetas:** las raciones se calculan sobre el peso final cocinado.
- **Histórico:** cada registro guarda una copia de ingredientes y valores; editar una receta no altera el pasado.
- **Fechas:** guardar en UTC junto con la zona horaria local.
- **Componentes:** etiquetar ingredientes (lactosa, gluten, fructosa, fructanos...). "Desconocido" es distinto de "no contiene".
- **Análisis:** comparar frecuencia de síntomas con y sin cada componente, en ventanas configurables, con un mínimo de repeticiones. Mostrar siempre los recuentos.
- **Gluten:** avisar de que no se retire de la dieta antes de las pruebas de celiaquía sin consultar al médico.

## Fuentes de datos

- **Open Food Facts:** licencia ODbL. Mostrar atribución y guardar sus datos en tablas separadas, sin mezclarlos con otras fuentes. Respetar los límites de uso y cachear en el dispositivo. Siempre permitir la entrada manual.
- **BEDCA / USDA FoodData Central:** pendiente. No importar datos sin revisar antes sus condiciones.

## Convenciones

- Código e identificadores en inglés. Interfaz, especificaciones y documentación en castellano.
- Textos de interfaz en ficheros de traducción (euskera más adelante).
- Lógica de dominio en TypeScript puro, separada de la interfaz y del almacenamiento.
- Cambios de esquema siempre mediante migraciones versionadas.
- No escribir datos de salud en logs.

## Pruebas

- **TDD obligatorio:** escribir las pruebas antes que el código, a partir de los criterios de
  aceptación; ejecutarlas y comprobar que fallan; después, el código mínimo para que pasen, y
  refactorizar en verde.
- **No alterar las pruebas para que pasen:** prohibido debilitar aserciones, cambiar valores
  esperados, saltar, desactivar o borrar pruebas, o simular la unidad probada. Si una prueba
  parece incorrecta, parar y preguntar; si el fallo viene de la especificación, actualizarla primero.
- Obligatorias para cálculos de nutrientes y raciones, análisis, migraciones, cifrado, exportación y borrado.
- Antes de dar una tarea por terminada: tipos, lint y pruebas en verde.
- Cámara y cifrado se verifican además en un dispositivo o emulador Android.

## Antes de publicar en Google Play

Revisar las condiciones vigentes en ese momento:

- Declaración de apps de salud y formulario de seguridad de los datos.
- Política de privacidad y requisitos del RGPD.
- Si la finalidad declarada o el análisis de asociaciones la convierten en producto sanitario (MDCG 2019-11). Cuidar los textos no basta por sí solo.
- Prueba cerrada exigida a cuentas personales de desarrollador.
- Marca y dominio del nombre "Digestario".

## Pendiente de decidir

- Identificador del paquete Android (no se puede cambiar tras publicar): en uso
  `io.github.jlalonsoredon.digestario`; confirmarlo antes de la primera publicación.
- Licencia del repositorio y si será público.
- Versión mínima de Android.

## Memoria del proyecto

Al empezar, tener en cuenta el estado y las decisiones. Al cerrar una fase o decidir algo,
actualizar `docs/MEMORIA.md`.

@docs/MEMORIA.md
