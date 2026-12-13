# Digestario

Diario de alimentos y molestias digestivas para Android. Ayuda a ver **posibles asociaciones**
entre lo que se come y el malestar, para comentarlas con un médico o dietista.

> **Aviso:** Digestario no diagnostica, no trata ni recomienda dietas. Las asociaciones que
> muestra son orientativas y no indican causa. Consulta siempre a un profesional sanitario.
> No retires el gluten de tu dieta antes de las pruebas de celiaquía sin consultar al médico.

## Estado

Dos funciones implementadas:

- **Diario manual** (`specs/001-manual-diary`): tomas y síntomas, días sin molestias, edición y
  eliminación de registros, aviso inicial y borrado completo de todos los datos, con la base
  de datos cifrada en el dispositivo.
- **Escaneo de códigos de barras** (`specs/002-barcode-scanning`): lector propio en el
  dispositivo (EAN-13, EAN-8, UPC-A y UPC-E), cámara a pantalla completa con linterna y un
  panel con el resultado; consulta a Open Food Facts con aviso previo y opción de
  desactivarla; nombres propios para cada código, ficha de producto y entrada manual del código.

Todavía no hay recetas, análisis ni exportación.

- **Fase actual:** uso personal y portfolio.
- **Objetivo posterior:** publicación en Google Play.
- **Plataforma de la v1:** solo Android.

## Privacidad

- **Local-first:** los datos se guardan solo en el dispositivo. Sin cuentas, servidor ni
  sincronización.
- **Cifrado:** base de datos cifrada con SQLCipher; la clave se genera en el dispositivo y se
  guarda en el almacenamiento seguro del sistema.
- **Sin terceros:** sin publicidad, analítica ni envío automático de informes de error.
- **Red mínima:** la única conexión externa es la consulta a Open Food Facts, que envía solo
  el código de barras y la identificación de la app. Se pide conformidad antes de la primera
  consulta y se puede desactivar en Ajustes.
- **Control total:** el usuario puede exportar y borrar todos sus datos.
- **Sin copias en la nube sin cifrar:** la base de datos queda fuera de la copia automática
  de Android.

## Funciones previstas

1. Registro manual de comidas y síntomas, con almacenamiento cifrado y borrado completo de
   todos los datos.
2. Escaneo de códigos de barras.
3. Recetas con ingredientes.
4. Análisis de posibles asociaciones, mostrando siempre los recuentos.
5. Informe PDF y exportación.

## Tecnología

- React Native + Expo, TypeScript en modo estricto.
- `expo-sqlite` con SQLCipher y `expo-secure-store`.
- Lector de códigos propio (`modules/barcode-scanner`): CameraX y
  [zxing-cpp](https://github.com/zxing-cpp/zxing-cpp), sin ML Kit ni servicios de Google, que
  envían telemetría. `npm run check:android-deps` comprueba que la compilación de publicación
  no los incluye.
- Requiere una compilación de desarrollo propia: SQLCipher no funciona en Expo Go.

## Puesta en marcha

### Requisitos

- Node.js (LTS reciente) y npm.
- **JDK 17** (por ejemplo, Microsoft Build of OpenJDK 17). Es la versión que usan Expo SDK 58
  y React Native; el Java que trae Android Studio es más reciente y no sirve como `JAVA_HOME`.
- [Android Studio](https://developer.android.com/studio), que incluye el SDK de Android y el
  emulador. Desde su asistente, instala el SDK y crea un dispositivo virtual.
- Variables de entorno en Windows:
  - `ANDROID_HOME` = `%LOCALAPPDATA%\Android\Sdk`
  - `JAVA_HOME` = carpeta de instalación del JDK 17
  - Añadir `%ANDROID_HOME%\platform-tools` al `PATH`.
- **CMake 4.1.2** desde el SDK Manager de Android Studio (pestaña *SDK Tools*, marcando
  *Show Package Details*). El CMake por defecto (3.22.1) no admite rutas de más de 260
  caracteres en Windows y la compilación nativa falla. El plugin
  `plugins/with-android-cmake.js` lo configura solo al generar `android/`; si está en otra
  carpeta, indícala en la variable `ANDROID_CMAKE_DIR`.

La app usa SQLCipher, que **no funciona en Expo Go**: hace falta una compilación de desarrollo
propia, que se genera en local.

### Comandos

```powershell
npm install
npm run android    # compila e instala la compilación de desarrollo (emulador o móvil por USB)
npm start          # arranca el servidor de desarrollo para la compilación ya instalada
npm run check      # tipos, lint, formato y pruebas
npm test           # solo las pruebas (Jest con el preset de Android)
```

Para no enviar telemetría de las herramientas de Expo, define `EXPO_NO_TELEMETRY=1`.

El escáner necesita un móvil real: la cámara del emulador no sirve para leer códigos. Con el
móvil conectado por USB y la depuración USB activada, `adb reverse tcp:8081 tcp:8081` le da
acceso al servidor de desarrollo. Tras cambiar código nativo (`modules/`), hay que volver a
compilar e instalar.

## Desarrollo

El proyecto sigue Spec-Driven Development con [Spec Kit](https://github.com/github/spec-kit)
y TDD: las pruebas se escriben antes que el código y no se modifican para hacerlas pasar.

- Principios del proyecto: [`.specify/memory/constitution.md`](.specify/memory/constitution.md)
- Guía para el asistente de desarrollo: [`CLAUDE.md`](CLAUDE.md)

Flujo por función: especificar → planificar → tareas → implementar.

Nunca se usan datos de salud reales en el código, las pruebas, las capturas ni los logs;
solo datos ficticios.

## Fuentes de datos

Datos de productos de [Open Food Facts](https://world.openfoodfacts.org/), disponibles bajo la
[Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/1-0/).

## Licencia

Pendiente de decidir.
