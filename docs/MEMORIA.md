# Memoria del proyecto

Estado y decisiones de Digestario. Mantener por debajo de 100 líneas.
Actualizar al cerrar cada fase o al tomar una decisión.
**Nunca anotar datos de salud reales, claves ni datos personales.**

Reglas: ver `CLAUDE.md`. Principios: ver `.specify/memory/constitution.md`. No repetirlos aquí.

## Estado actual (2026-12-14)

- [x] Base: `CLAUDE.md`, Spec Kit, constitución 1.2.0, skills, repositorio en GitHub
  (`origin`, `master`), Expo SDK 58 con TS estricto, Expo Router, ESLint, Prettier y Jest;
  compilación de desarrollo local (JDK 17, CMake 4.1.2).
- [x] **Spec 1 (`specs/001-manual-diary`) terminada: 63/63 tareas, 242 pruebas.** Tomas,
  síntomas (en curso y cierre automático a 10 h), días sin molestias, edición y eliminación,
  ir a una fecha, aviso inicial y borrado completo criptográfico; verificado en el emulador.
- [x] **Spec 2 (`specs/002-barcode-scanning`) terminada: 63/63 tareas, 448 pruebas**
  (entrevistas de 16 y 14 preguntas). Escáner propio (zxing-cpp 3.1.1 + CameraX 1.5.2, sin
  ML Kit) con lectura confirmada, pantalla completa, linterna y panel de resultado; aviso y
  ajuste de consultas, nombres propios, ficha y borrado; probado en un realme GT 6. Solo
  permiso `CAMERA`, sin ML Kit ni Play Services, solo Open Food Facts como red, logcat limpio.
- [x] **Spec 3 (`specs/003-recipes`) terminada: 69/69 tareas, 719 pruebas** (entrevista de
  15 preguntas). Recetas, platos ajustados por toma, productos con desglose de Open Food Facts,
  desactivar/reactivar/eliminar y catálogo de ingredientes; recorrido completo en el realme
  con borrado completo, solo Open Food Facts y Metro como red y logcat limpio.

**Siguiente paso:** entrevista (`grill-me`) para la spec 4: componentes (gluten, lactosa…) y análisis de posibles asociaciones, o el catálogo multilingüe.

## Decisiones

| Fecha | Decisión | Motivo |
|---|---|---|
| 2026-12-05 | React Native + Expo, en lugar de Kotlin Multiplatform | Menor curva de aprendizaje y escáner casi listo |
| 2026-12-05 | v1 solo Android | Acotar el alcance |
| 2026-12-05 | Local-first, sin backend | Son datos de salud |
| 2026-12-05 | Spec Kit, sin ECC | Evitar flujos solapados |
| 2026-12-05 | Nombre de trabajo: Digestario | Sin coincidencias en las consultas de marcas hechas (OEPM y EUIPO); no es una garantía |
| 2026-12-05 | TDD obligatorio; no alterar pruebas para que pasen (constitución 1.1.0) | Que el código cumpla la especificación y no al revés |
| 2026-12-05 | Borrado completo en la función 1; cada función nueva lo cubre (1.2.0) | Es un principio obligatorio; no dejarlo para el final |
| 2026-12-05 | Cuidar los textos no basta para no ser producto sanitario (1.2.0) | El análisis de asociaciones puede bastar; revisar MDCG 2019-11 antes de publicar |
| 2026-12-05 | Skills de Expo: quitadas las de métricas, OTA, nube, web e iOS | `eas-observe`, `eas-update(-insights)` y `eas-simulator` envían datos o la app fuera |
| 2026-12-10 | Añadidas `systematic-debugging` y `grill-me` (+ `grilling`) | Depurar por causa raíz; afinar planes antes de especificar |
| 2026-12-10 | Paquete Android `io.github.jlalonsoredon.digestario` | Basado en el usuario de GitHub; confirmar antes de publicar |
| 2026-12-10 | Compilación de desarrollo local con Android Studio, no EAS Build | El código no sale del equipo |
| 2026-12-10 | Plantilla mínima + Expo Router; `react-dom` fijado a la versión de `react` | Pocas dependencias; Expo Router lo arrastra y sin fijarlo npm no resuelve |
| 2026-12-10 | `android.allowBackup: false` desde el inicio; ESLint `no-console` como error | Reglas 8 y de logs de CLAUDE.md |
| 2026-12-10 | Spec 1: ración pequeña/normal/grande; sin factores, componentes ni bloqueo biométrico; borrados sin deshacer | Producto mínimo viable; lo demás va en funciones posteriores |
| 2026-12-10 | Spec 1 reescrita tras entrevista (21 preguntas): tomas con varios alimentos, sugerencias del historial, síntomas en curso con cierre automático a 10 h, borrado escribiendo "BORRAR", aviso inicial | Las decisiones de alcance son del usuario, no del asistente |
| 2026-12-10 | `grill-me` se puede usar sin invocarla; entrevistar antes de cada especificación | La primera versión de la spec 1 se escribió con decisiones no consultadas |
| 2026-12-11 | `expo-file-system` como dependencia directa | Saber si existe el fichero de la BD al recuperar un borrado; módulo oficial, sus APIs de red no se usan |
| 2026-12-12 | Plugin `with-no-data-extraction` y `expo-secure-store` con `configureAndroidBackup: false` | Sus reglas incluían preferencias compartidas en la copia; `allowBackup=false` no cubre la transferencia entre dispositivos (Android 12+) |
| 2026-12-12 | Escáner propio con CameraX + ZXing, sin `expo-camera` ni ML Kit | ML Kit envía telemetría con un identificador de instalación, sin forma de desactivarla |
| 2026-12-12 | Spec 2: aviso y ajuste de consultas, caché sin caducidad conservada, nombres propios por código, sin nutrientes ni imágenes | Decisiones de la entrevista |
| 2026-12-12 | Escáner a pantalla completa con panel propio (`Animated`), linterna, código en dos lecturas iguales y `minLineCount` 4 | Lecturas erróneas con dígito válido (bote curvo); `BottomSheet` de `@expo/ui` recortaba el contenido |
| 2026-12-12 | Pruebas de una migración aplican solo hasta su versión (`migrate(db, { to })`); "BD migrada" se compara con `MIGRATIONS.length` | Que cada migración nueva no rompa las pruebas de las anteriores (decidido por el usuario) |
| 2026-12-12 | Ficha: lista vacía de alérgenos o trazas = "Open Food Facts no indica ninguno" | Distinguirla de "Sin información" sin afirmar que no los contiene |
| 2026-12-14 | Spec 3: receta = un alimento de la toma con copia de ingredientes; catálogo de ingredientes compartido; cantidades y peso final opcionales; ajustes por toma | Decisiones de la entrevista |
| 2026-12-14 | Productos escaneados con lista estructurada de ingredientes de Open Food Facts en tabla propia; se reconsulta una vez al usarlos sin ella | Ver dentro de los compuestos sin mezclar fuentes (amplía la spec 2) |
| 2026-12-14 | Recetas e ingredientes se desactivan (borrado lógico); eliminar definitivamente solo lo no usado | Que las tomas no queden con enlaces rotos; "desactivar" para no engañar sobre lo que se guarda |
| 2026-12-14 | Componentes (gluten, lactosa…) en una especificación propia, antes o junto al análisis | Acotar la spec 3; sus decisiones dependen unas de otras |
| 2026-12-14 | Código sin datos de OFF: "Volver a consultar" también al reabrir; escribir sobre un producto conserva su código | Probado en el móvil: FR-027 no se cumplía y "Añadir sin nombre" perdía el código |
| 2026-12-14 | Ingredientes de receta sin reordenar (quitadas las flechas; orden de alta) | Probado en el móvil: no aportaban (decisión del usuario) |
| 2026-12-10 | No usar `supermemory`, `impeccable`, `web-design-guidelines` | Servicio externo de memoria; guías solo para web |

## Pendiente

- `User-Agent` de Open Food Facts con la URL del repositorio: revisarlo si no es público.
- Licencia y visibilidad del repositorio; dominios; Android mínimo; confirmar el paquete.
- Antes de publicar, revisar permisos de la compilación de publicación: `SYSTEM_ALERT_WINDOW`
  y `VIBRATE` (plantilla de Expo), `USE_BIOMETRIC`/`USE_FINGERPRINT` (`expo-secure-store`).
- Propuesta (2026-12-14): catálogo fijo multilingüe de ingredientes (sugerencias y traducir el
  desglose de OFF); spec propia; revisar taxonomía OFF (ODbL) y BEDCA / USDA; sin red.
- Revisar los comandos `npx … @latest` de la skill `expo-upgrade` (riesgo crítico según Snyk).

## Problemas conocidos y soluciones

- Las rutas tipadas (`.expo/types`) solo se regeneran al arrancar Metro: tras crear una ruta,
  `npm run typecheck` falla hasta ejecutar `npx expo start` una vez.
- Jest en Windows: filtrar con `--testPathPatterns "carpeta"`; una ruta con `/` no coincide.
- `npm audit` avisa de vulnerabilidades moderadas en `glob`/`minimatch` dentro de las
  herramientas de Expo (no en la app). No usar `npm audit fix --force`: rebaja Expo.
- ESLint 9 figura como obsoleto, pero es la versión que exige `eslint-config-expo` 58.
- La compilación nativa falla en Windows con CMake 3.22.1 (rutas de más de 260 caracteres):
  usar CMake 4.1.2 (ninja 1.12). El plugin `plugins/with-android-cmake.js` escribe `cmake.dir`
  en `android/local.properties` al generar `android/` (o `ANDROID_CMAKE_DIR`). También añade
  `-DCMAKE_POLICY_VERSION_MINIMUM=3.5`, porque CMake 4 rechaza el mínimo 3.4.1 de `expo-sqlite`.
- Tras cambiar plugins en `app.json`, regenerar `android/` (`npx expo prebuild --clean`):
  `expo run:android` no lo hace si la carpeta ya existe.
- adb: "unauthorized" si el emulador no ha terminado de arrancar (esperar a
  `sys.boot_completed=1`); si deja de responder, terminar los `adb.exe` y `adb start-server`, y si
  ni así, reiniciar el emulador en frío (`-no-snapshot-load`).
- En el cliente de desarrollo, la burbuja "Tools" tapa "Día siguiente" y pulsar cerca abre el
  menú de desarrollo: pulsar el botón por su descripción.
- `grill-me` solo redirige a la skill `grilling`: hay que tener ambas instaladas.
- Para comprobar que compila sin dispositivo: `android\gradlew.bat :app:assembleDebug`.
- Vista nativa con hijos Android (p. ej. `PreviewView`): `shouldUseAndroidLayout = true` en la
  `ExpoView`; si no, la superficie no se crea y la cámara no llega a configurarse.
- `adb shell input text` no escribe tildes: usar textos ficticios sin tilde en las pruebas manuales.
- realme: logcat guarda ~2,5 min (grabarlo en el PC durante la prueba); tras reconectar, volver
  a autorizar adb, arrancar Metro y hacer `adb reverse tcp:8081 tcp:8081`.
