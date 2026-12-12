# Investigación: Escaneo de códigos de barras (especificación 2)

Hechos comprobados el 2026-12-12 en `node_modules`, en los repositorios Maven y en la
documentación de Open Food Facts. Lo que se dedujo sin probar se marca como tal.

## R1. Motor de lectura: sin ML Kit

- **Decisión**: módulo local de Expo en Kotlin con CameraX y **zxing-cpp**
  (`io.github.zxing-cpp:android`, Apache-2.0).
- **Motivo**: `expo-camera` 58 lee con ML Kit (`com.google.mlkit:barcode-scanning`), que
  depende de `com.google.android.datatransport` y componentes de Firebase y, según Google,
  envía diagnósticos y analítica con un identificador por instalación sin forma de
  desactivarlo. `react-native-vision-camera` usa también ML Kit. Ambos incumplen el principio I.
- **zxing-cpp**: su POM solo depende de `androidx.camera:camera-core` y `kotlin-stdlib`; no
  declara permisos; lleva librerías nativas para las cuatro ABIs de la app (~0,7-0,9 MB por
  ABI). Lee directamente un `ImageProxy` de CameraX (`zxingcpp.BarcodeReader.read`) y permite
  limitar los formatos a `EAN_13`, `EAN_8`, `UPC_A`, `UPC_E` (FR-002).
- **Versión**: **3.1.1** (camera-core 1.5.2, Kotlin 2.3). La 3.2.x se compiló con metadatos de
  Kotlin 2.4 y el proyecto usa Kotlin 2.2 (React Native 0.88): probablemente no compila
  (deducido, no probado). **Confirmado (T001, 2026-12-12)**: 3.1.1 compila con Kotlin 2.2 y el módulo queda en el APK.
- **Confirmar la lectura (2026-12-12)**: en el móvil, un mismo producto devolvió a veces
  códigos EAN-13 distintos del real con dígito de control válido (de 2 a 13 cifras distintas),
  y Open Food Facts respondía "no encontrado". Se acepta un código solo cuando sale igual en
  dos lecturas válidas seguidas. Quitar `tryHarder` hacía la lectura más lenta y aun así se
  coló un error repetido en dos imágenes seguidas (se parecen demasiado): se mantiene
  `tryHarder` y se sube `minLineCount` de 2 a 4 (líneas de la misma imagen que deben coincidir).
- **Alternativas descartadas**: `com.google.zxing:core` 3.5.4 (Java puro, en mantenimiento,
  peor con códigos girados o borrosos y obliga a convertir YUV a mano); ML Kit en cualquier
  forma.

## R2. Cámara: CameraX

- **Decisión**: `camera-camera2`, `camera-lifecycle` y `camera-view` en la misma versión que
  `camera-core` que arrastre zxing-cpp (1.5.2), con `LifecycleCameraController` y `PreviewView`,
  como en el ejemplo oficial de zxing-cpp.
- **Compatibilidad**: minSdk de CameraX (23) por debajo del de la app (24); compileSdk 37 lo
  cubre. CameraX es la capa de Google para unificar cámaras de fabricantes distintos; es la
  misma que usa `expo-camera`.
- **Dependencias transitivas**: androidx, kotlinx-coroutines, guava listenablefuture,
  auto-value y dagger; ninguna de Play Services, Firebase ni `datatransport`.
- **Verificación obligatoria**: una prueba de compilación (`gradlew :app:dependencies` para
  `releaseRuntimeClasspath`) falla si aparece `mlkit`, `play-services`, `firebase` o
  `datatransport` (SC-004).

## R3. Módulo local de Expo

- `modules/barcode-scanner/` con `expo-module.config.json`; la autovinculación de Expo busca en
  `./modules` sin configuración.
- Vista nativa `ScannerView : ExpoView` con:
  - evento `onBarcode` → `{ text, format }` (formato `EAN_13`, `EAN_8`, `UPC_A` o `UPC_E`);
  - evento `onError` → `{ code: 'camera_unavailable' }`;
  - prop `active` (para detener el análisis tras la primera lectura, FR-003).
- `LifecycleOwner`: la actividad de React Native (`appContext.currentActivity`). La cámara se
  libera en `OnViewDestroys` y al separarse la vista de la ventana.
- Ninguna imagen se guarda: cada fotograma se analiza y se cierra (`image.use { … }`, FR-005).
- El manifiesto del módulo declara `CAMERA` y `uses-feature android.hardware.camera`
  `required="false"`; ningún otro permiso (FR-006).
- En Jest, el envoltorio JS del módulo se sustituye con `jest.mock`: la vista nativa no existe
  en Node.

## R4. Validación y normalización de códigos (dominio puro)

- Dígito de control GS1 (módulo 10 con pesos 3 y 1) para EAN-13, EAN-8 y UPC-A; UPC-E se
  valida expandiéndolo a UPC-A (sistema numérico 0 o 1).
- Normalización (FR-010): UPC-A → `0` + 12 dígitos; UPC-E → UPC-A → EAN-13; EAN-8 se queda en
  8 dígitos (Open Food Facts lo guarda así).
- **Entrada manual de 8 dígitos**: puede ser EAN-8 o UPC-E. Se interpreta como EAN-8 si su
  dígito de control es correcto; si no, como UPC-E si lo es; si no, se rechaza. El escáner no
  tiene esta ambigüedad porque informa del formato.
- 12 dígitos = UPC-A; 13 = EAN-13; cualquier otra longitud o carácter no numérico se rechaza.

## R5. Open Food Facts

- API v3 (la v2 está en desuso): `GET /api/v3/product/{código}?fields=…`; lectura sin cuenta.
- Límite: 15 lecturas de producto por minuto por IP; por encima, 503 → `failed: server`.
- Código desconocido: 404 con `result.id = product_not_found` → `not_found`.
- Entorno de pruebas: `world.openfoodfacts.net` con usuario y contraseña públicos `off`/`off`.
  Solo se usaría a mano; las pruebas automáticas no usan red (`fetch` simulado).
- Licencias: base de datos ODbL; contenido DbCL; imágenes CC BY-SA (no se usan).
- Campos: todos opcionales; `product_name_es`, `ingredients_text_es` e `ingredients_text`
  faltan a menudo.

## R6. Red en React Native

- `fetch` permite fijar `User-Agent` por petición (React Native solo pone el suyo si no hay
  uno). `AbortSignal.timeout(10000)` existe en RN 0.88 (FR-020).
- La versión de la app para el `User-Agent` sale de `expo-constants` (ya instalada).
- No se añade ninguna librería de red ni de estado de conexión: sin red, `fetch` falla y se
  trata como `failed: network`.

## R7. Permiso de cámara y vibración

- `PermissionsAndroid.request(CAMERA)` devuelve `granted`, `denied` o `never_ask_again`;
  `check()` lee el estado sin preguntar; `Linking.openSettings()` abre los ajustes de la app.
- Vibración: `Vibration.vibrate(50)` de React Native; el permiso `VIBRATE` ya está.
- Sin dependencias nuevas para ninguna de las dos cosas.

## R8. Enlace "Fuentes de datos"

- El enlace a Open Food Facts se abre con `Linking.openURL` en el navegador del sistema: la
  conexión la hace el navegador, no la app.

## R9. Panel de resultado (revisión 2026-12-12, US7)

- **Decisión**: panel propio en `src/components/bottom-sheet.tsx` con `Animated` y
  `PanResponder` de React Native: se coloca sobre la cámara, se abre a la altura medida de su
  cabecera (información básica y botones), se arrastra hasta casi toda la pantalla para la
  ficha completa (con `ScrollView`) y hacia abajo se recoge o se cierra (`onDismiss` =
  "Volver a escanear", FR-037, FR-038). Atrás (`BackHandler`) recoge y luego cierra. La regla
  de a qué posición va al soltar es una función pura (`settleSheet`) probada aparte.
- **Descartado tras probarlo en el móvil**: el `BottomSheet` de `@expo/ui` (Material 3). En
  Android solo tiene media altura y altura completa, no se ajusta al contenido, y recortaba las
  vistas de React Native (título cortado a lo ancho; código, botones e ingredientes sin
  mostrar). `@gorhom/bottom-sheet` exigiría Reanimated y Gesture Handler (dependencias nuevas).
- **Pruebas**: el panel se prueba solo (posiciones, Atrás, botón accesible); en las pruebas de
  la pantalla y del panel de resultado se sustituye por una vista que muestra cabecera y
  contenido y expone `onDismiss`.

## R10. Linterna (revisión 2026-12-12, FR-035)

- **Decisión**: prop `torch` en la vista nativa → `LifecycleCameraController.enableTorch()`;
  evento `onReady { hasFlash }` con `cameraInfo.hasFlashUnit()` cuando la cámara está lista.
  Errores de `enableTorch` ignorados (la lectura sigue).
- **Permisos**: CameraX enciende el flash a través de la cámara ya abierta; no hace falta
  `android.permission.FLASHLIGHT` ni ningún otro permiso (se comprueba en T050).
- **Apagado**: la pantalla empieza con `torch = false` y la cámara se libera al desmontar la
  vista, lo que apaga el flash.

## Dependencias nuevas

| Dependencia | Dónde | Motivo | ¿Envía datos? |
|---|---|---|---|
| `io.github.zxing-cpp:android` 3.1.1 | Gradle del módulo | Lectura de códigos en el dispositivo | No (sin dependencias de red ni permisos) |
| `androidx.camera:camera-camera2`, `-lifecycle`, `-view` (1.5.x) | Gradle del módulo | Vista previa y fotogramas | No (comprobado en sus dependencias; se vuelve a comprobar en la compilación) |

Ninguna dependencia nueva de JavaScript.
