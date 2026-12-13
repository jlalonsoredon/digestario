# Tasks: Escaneo de códigos de barras con Open Food Facts

**Input**: Design documents from `/specs/002-barcode-scanning/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/ (storage.md,
off-client.md, scanner.md), quickstart.md

**Tests**: OBLIGATORIAS (constitución VIII, TDD). Cada tarea de prueba se escribe antes que su
implementación, se ejecuta y DEBE fallar por el motivo esperado; después se implementa lo
mínimo para que pase. Las pruebas no se alteran para que pasen. El código Kotlin del módulo no
tiene pruebas automáticas en Jest: se verifica en el móvil real (CLAUDE.md, cámara).

**Organization**: tareas agrupadas por historia de usuario de spec.md. US3 (aviso de consultas)
se hace antes que US1 porque toda consulta depende de ella.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: se puede hacer en paralelo (ficheros distintos, sin dependencias pendientes)
- **[Story]**: historia de usuario de spec.md (US1…US6)
- Códigos de barras de prueba inventados con dígito de control válido; nombres y diario
  ficticios. Ningún código ni nombre de producto en logs (FR-032).

## Path Conventions

Un solo proyecto Expo con un módulo local en `modules/barcode-scanner/`. Código en `src/`,
pruebas junto al fichero, utilidades y respuestas simuladas en `test/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: comprobar pronto que el módulo nativo compila sin telemetría (riesgo principal).

- [x] T001 Crear a mano el módulo local `modules/barcode-scanner/` (sin `npx create-expo-module`): `expo-module.config.json` (solo Android), `index.ts` con `requireNativeView('BarcodeScanner')`, `android/build.gradle` con `io.github.zxing-cpp:android:3.1.1` y `androidx.camera:camera-camera2`, `camera-lifecycle` y `camera-view` 1.5.x (research R1-R3), `AndroidManifest.xml` con `CAMERA` y `uses-feature android.hardware.camera required="false"`, y un `BarcodeScannerModule.kt` con una vista vacía; regenerar `android/` y compilar con `npm run android`. Si zxing-cpp 3.1.1 no compila con Kotlin 2.2, probar 3.0.2 y anotarlo en research R1
- [x] T002 Crear `scripts/check-android-deps.mjs`, que ejecute `gradlew :app:dependencies --configuration releaseRuntimeClasspath` y falle si aparece `mlkit`, `play-services`, `firebase` o `datatransport`; añadir `npm run check:android-deps` y ejecutarlo tras T001 (SC-004, quickstart §2)
- [x] T003 [P] Añadir a `eslint.config.js` una regla `no-restricted-globals` que prohíba `fetch` fuera de `src/network/**` (plan, principio I) y comprobar que `npm run lint` la aplica con un fichero de prueba temporal
- [x] T004 [P] Crear respuestas ficticias de Open Food Facts en `test/fixtures/off/`: producto completo con nombre en castellano, producto sin nombre en castellano ni ingredientes, producto con listas de alérgenos vacías, `product_not_found`, y JSON no válido (contracts/off-client.md)

**Checkpoint**: la app compila con el módulo, la comprobación de dependencias da cero
coincidencias y `npm run check` sigue en verde.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: dominio de códigos, migración 2, cliente de red, repositorios y resolución del
nombre. Bloquea todas las historias.

### Pruebas (escribir primero, deben fallar)

- [x] T005 [P] Pruebas en `src/domain/barcode.test.ts`: dígito de control de EAN-13, EAN-8, UPC-A y UPC-E; normalización (UPC-A → `0`+12, UPC-E → EAN-13, EAN-8 sin cambios); entrada manual de 8 dígitos (EAN-8 primero, luego UPC-E); rechazo de longitudes y caracteres no válidos con `barcode.invalid` (research R4, FR-008, FR-010)
- [x] T006 [P] Pruebas en `src/storage/migrations.test.ts`: la migración 2 sobre una BD v1 con tomas ficticias deja `meal_item.barcode` nulo, crea `off_product` y `barcode_name` (data-model.md) y pone `user_version = 2`; una BD nueva llega a la versión 2
- [x] T007 [P] Pruebas en `src/network/off-client.test.ts` con `fetch` simulado y las respuestas de T004: URL v3 con `fields`, cabecera `User-Agent` exacta y ninguna otra con datos, `found` con campos ausentes → `null` e `ingredients_text_es` preferido, `not_found` en 404, `failed: server` en 503 y JSON no válido, `failed: network` en error de red, `failed: timeout` a los 10 s (temporizadores simulados), sin reintentos (contracts/off-client.md, FR-016, FR-019, FR-020)
- [x] T008 [P] Pruebas en `src/storage/repositories/off-product-repository.test.ts` y `barcode-name-repository.test.ts`: guardar y leer un producto (listas JSON, nulos), sustituir al actualizar con nueva `fetched_at_utc`; leer un nombre propio (contracts/storage.md)
- [x] T009 [P] Pruebas en `src/storage/repositories/app-state-repository.test.ts`: `lookupPreference()` es `null` sin respuesta; `setLookupPreference('enabled'|'disabled')` se guarda y se lee
- [x] T010 [P] Pruebas en `src/domain/product-name.test.ts`: nombre propuesto (`product_name_es` no vacío, si no `product_name`, si no `null`) y decisión de guardar nombre propio (FR-014: difiere, no hay producto, ya existía nombre propio; coincide y no existía → no guardar) comparando nombres normalizados
- [x] T011 Pruebas en `src/services/resolve-barcode.test.ts` (repositorios sobre `node:sqlite`, cliente simulado): orden nombre propio → producto guardado → consulta; sin consulta si `allowNetwork` es falso; un `found` se guarda en `off_product`; `not_found` y `failed` no guardan nada (FR-011, contracts/off-client.md)

### Implementación

- [x] T012 [P] Implementar `src/domain/barcode.ts` y el código de error `barcode.invalid` en `src/domain/errors.ts` (pasa T005)
- [x] T013 [P] Añadir la migración 2 a `src/storage/migrations.ts` (pasa T006)
- [x] T014 [P] Implementar `src/network/off-client.ts` con `fetch` y reloj inyectables, versión de la app desde `expo-constants` (pasa T007)
- [x] T015 [P] Implementar `off-product-repository.ts`, `barcode-name-repository.ts`, las operaciones nuevas de `app-state-repository.ts` y registrarlos en `src/storage/repositories/index.ts` (pasa T008-T009)
- [x] T016 [P] Implementar `src/domain/product-name.ts` (pasa T010)
- [x] T017 Implementar `src/services/resolve-barcode.ts` (pasa T011)

**Checkpoint**: `npm run check` en verde; la app arranca y migra una BD v1 del emulador sin
perder datos.

---

## Phase 3: User Story 3 - Decidir sobre la única conexión de la app (Priority: P1)

**Goal**: aviso de consultas con aceptar y rechazar, interruptor en Ajustes y "Fuentes de
datos".

**Independent Test**: con datos borrados, provocar una consulta y comprobar el aviso;
rechazar → ninguna llamada a `fetch`; activar en Ajustes → sí la hay.

### Pruebas

- [x] T018 [P] [US3] Pruebas RNTL en `src/screens/lookup-notice/index.test.tsx`: texto de qué se envía y a quién; aceptar llama `setLookupPreference('enabled')` y continúa; rechazar llama `setLookupPreference('disabled')` y no continúa (FR-017)
- [x] T019 [P] [US3] Pruebas en `src/services/lookup-gate.test.ts`: con preferencia `null` pide el aviso una vez; `enabled` permite red; `disabled` no la permite y no vuelve a preguntar (FR-017, FR-018)
- [x] T020 [P] [US3] Pruebas RNTL en `src/screens/settings/index.test.tsx` (ampliar): interruptor de consultas refleja y cambia la preferencia; acceso a "Fuentes de datos"
- [x] T021 [P] [US3] Pruebas RNTL en `src/screens/data-sources/index.test.tsx`: procedencia, licencia ODbL, qué se envía, que la caché se guarda hasta el borrado; el enlace llama `Linking.openURL` con la web de Open Food Facts (FR-030)

### Implementación

- [x] T022 [US3] Textos nuevos en `src/i18n/es.ts` (aviso, ajustes, fuentes de datos); comprobar que `es.test.ts` sigue en verde (FR-031)
- [x] T023 [US3] Implementar `src/screens/lookup-notice/` y `src/services/lookup-gate.ts` (pasa T018-T019)
- [x] T024 [US3] Interruptor en `src/screens/settings/index.tsx`, pantalla `src/screens/data-sources/` y ruta `src/app/settings/data-sources.tsx` (pasa T020-T021)

**Checkpoint**: aviso, interruptor y fuentes de datos funcionan en el emulador.

---

## Phase 4: User Story 1 - Escanear un producto al anotar una toma (Priority: P1) 🎯 MVP

**Goal**: botón "Escanear" por alimento, escáner nativo con una lectura y vibración, nombre
rellenado y guardado con la referencia al código.

**Independent Test**: en el móvil, escanear envases reales en una toma y guardarla con datos
ficticios; el alimento guarda copia del nombre y código.

### Pruebas

- [x] T025 [P] [US1] Pruebas en `src/storage/repositories/meal-repository.test.ts` (ampliar): `create`/`update` guardan y devuelven `barcode`; rechazan uno no válido; aplican la regla de `barcode_name` en la misma transacción (FR-013, FR-014); cambiar después `off_product` o `barcode_name` no altera la toma
- [x] T026 [P] [US1] Pruebas RNTL en `src/screens/scanner/index.test.tsx` con el módulo simulado: explicación antes del permiso; `granted` monta la vista; `onBarcode` válido → vibra, `active=false`, devuelve el código normalizado; formato o dígito no válido → se ignora; `denied` y `never_ask_again` → mensaje, "Abrir ajustes" (`Linking.openSettings`) y "Escribir el código"; `onError` → mensaje (FR-002, FR-003, FR-006, FR-007)
- [x] T027 [P] [US1] Pruebas en `src/services/scan-result.test.ts`: canal para devolver el código de la ruta del escáner al formulario que lo pidió (petición con id; cancelar al volver sin código)
- [x] T028 [P] [US1] Pruebas RNTL en `src/components/food-item-input.test.tsx` y `src/screens/meal-form/index.test.tsx` (ampliar): "Escanear" en cada alimento, al crear y al editar; "Buscando…" mientras se resuelve; nombre rellenado y editable; la toma se guarda con `barcode`; escanear de nuevo cambia el código (FR-001, FR-012, FR-013)

### Implementación

- [x] T029 [US1] Implementar `BarcodeScannerView.kt` en el módulo: `PreviewView` + `LifecycleCameraController`, analizador con `zxingcpp.BarcodeReader` limitado a EAN-13, EAN-8, UPC-A y UPC-E, eventos `onBarcode` y `onError`, prop `active`, liberar la cámara al destruir la vista, sin guardar fotogramas (contracts/scanner.md, research R3)
- [x] T030 [US1] Ampliar `meal-repository.ts` y el dominio de tomas con `barcode` (pasa T025)
- [x] T031 [US1] Implementar `src/services/scan-result.ts` (pasa T027)
- [x] T032 [US1] Implementar `src/screens/scanner/` y la ruta `src/app/scanner.tsx`, con permiso (`PermissionsAndroid`) y vibración (pasa T026)
- [x] T033 [US1] Integrar en `food-item-input.tsx`, `meal-form` y las rutas de toma: "Escanear", `resolveBarcode` con `lookup-gate`, "Buscando…" (pasa T028); textos en `es.ts`
- [x] T034 [US1] Verificar en el móvil real: permiso, lectura de varios envases (SC-001), nombre (SC-002), guardado con ración y vibración; comprobar `npm run check:android-deps`

**Checkpoint**: MVP de la función: escanear y guardar un producto en el móvil.

---

## Phase 5: User Story 2 - Escribir el código a mano (Priority: P1)

**Goal**: "Escribir el código" siempre disponible, con validación.

**Independent Test**: códigos válidos dan el mismo resultado que escanear; uno con dígito
erróneo se rechaza sin consulta.

- [x] T035 [P] [US2] Pruebas RNTL en `src/screens/scanner/manual-entry.test.tsx`: campo numérico; código válido devuelve el normalizado como el escáner; dígito erróneo o longitud no admitida → mensaje y ninguna devolución (FR-007-FR-009, SC-005)
- [x] T036 [US2] Implementar la entrada manual en `src/screens/scanner/` con sus textos (pasa T035)
- [x] T037 [US2] Verificar en el móvil: escribir un código válido y otro con dígito erróneo

**Checkpoint**: la función sirve sin cámara.

---

## Phase 6: User Story 4 - Productos desconocidos, fallos y mis nombres (Priority: P2)

**Goal**: mensajes de "no encontrado" y "no se ha podido consultar" con "Reintentar"; nombres
propios recordados; respuestas tardías que no sobrescriben.

**Independent Test**: código desconocido o sin red → escribir nombre → guardar → volver a
escanear: se propone mi nombre sin conexión.

- [x] T038 [P] [US4] Pruebas RNTL en `src/screens/meal-form/index.test.tsx` (ampliar) con promesas controladas: `not_found` → mensaje y nombre vacío editable; `failed` → mensaje con "Reintentar" que vuelve a consultar una sola vez por pulsación; escribir antes de la respuesta → no se sobrescribe; quitar el alimento o cerrar el formulario → la respuesta no cambia nada (FR-021, FR-022)
- [x] T039 [P] [US4] Pruebas en `src/services/resolve-barcode.test.ts` (ampliar): tras guardar una toma con nombre propio, el siguiente escaneo lo propone sin consulta; el último nombre manda; elegir una sugerencia no crea enlace (FR-014, FR-015)
- [x] T040 [US4] Implementar estados de error, "Reintentar" y protección frente a respuestas tardías en `food-item-input.tsx`/`meal-form`, con textos (pasa T038-T039)
- [x] T041 [US4] Verificar en el móvil: modo avión, código desconocido y nombre propio recordado

**Checkpoint**: todos los fallos de red tienen salida manual.

---

## Phase 7: User Story 5 - Ver la ficha de un producto (Priority: P2)

**Goal**: ficha de solo lectura con datos, "Sin información", atribución y "Actualizar datos".

**Independent Test**: abrir la ficha de un alimento escaneado; actualizar con y sin consultas.

- [x] T042 [P] [US5] Pruebas RNTL en `src/screens/product/index.test.tsx`: código, nombre propio, datos de Open Food Facts, "Sin información" en ausentes (nunca "No contiene"), atribución; "Actualizar datos" consulta y muestra lo nuevo; con consultas desactivadas avisa y no consulta; código sin datos de Open Food Facts (FR-027-FR-029)
- [x] T043 [US5] Implementar `src/screens/product/`, la ruta `src/app/product/[barcode].tsx` y el enlace "Ver producto" en el alimento enlazado, con textos (pasa T042)
- [x] T044 [US5] Verificar en el móvil la ficha y la actualización

---

## Phase 8: User Story 6 - El borrado completo incluye los productos (Priority: P1)

**Goal**: el borrado completo elimina productos, nombres propios y respuesta al aviso.

**Independent Test**: escanear, nombrar y aceptar el aviso; borrar todo; no queda nada y vuelve
el aviso.

- [x] T045 [P] [US6] Ampliar `src/storage/lifecycle-wipe.test.ts`: con filas en `off_product`, `barcode_name` y `off_lookups`, tras el borrado (y tras recuperar uno interrumpido) no queda ninguna (FR-033, SC-006)
- [x] T046 [P] [US6] Prueba en `src/services/resolve-barcode.test.ts`: eliminar todas las tomas de un código conserva su producto y nombre propio (US6, escenario 2)
- [x] T047 [US6] Corregir lo que haga falta para que T045-T046 pasen (en principio nada: misma BD) y verificar en el móvil que tras el borrado vuelve el aviso y el producto no se recuerda

**Checkpoint**: US1-US6 completas.

---

## Phase 9: User Story 7 - Escáner a pantalla completa con el resultado en un panel (Priority: P1)

**Goal**: ver y comprobar el resultado de la lectura sin salir de la cámara y decidir si se añade
a la toma (revisión 2026-12-12).

**Independent Test**: en el móvil, un producto conocido, uno desconocido, uno con nombre propio,
sin red y con las consultas desactivadas; la linterna, "Escribir el código" a los 10 s y lo que
llega al formulario.

### Tests for User Story 7 ⚠️

- [x] T053 [P] [US7] Pruebas en `src/services/scan-lookup.test.ts`: orden mi nombre → producto guardado → aviso → consulta; cada `ScanOutcome` (`mine` con y sin producto, `found` guardado y recién consultado, `not_found`, `failed`, `disabled`); con las consultas desactivadas o el aviso rechazado no se llama al cliente; un producto consultado queda guardado (contracts/scanner.md, FR-011, FR-017, FR-036)
- [x] T054 [P] [US7] Pruebas en `src/screens/scanner/result-panel.test.tsx`: cada variante con sus textos y botones, "Buscando…", código en grande y "Comprueba que coincide…" en no encontrado, atribución ODbL, sin imagen ni puntuación, contenido de la ficha completa (ingredientes, alérgenos, trazas, "Sin información", nunca "No contiene"), `onDismiss` (FR-036, FR-037)
- [x] T055 [P] [US7] Ampliar `src/screens/scanner/index.test.tsx`: recuadro guía; linterna oculta sin flash, apagada al abrir y que cambia `torch`; "Escribir el código" ausente al abrir, presente a los 10 s (temporizadores simulados) y desde el principio sin cámara o permiso; tras leer, lectura pausada y panel; "Volver a escanear" y `onDismiss` reanudan y una respuesta tardía no abre panel; "Reintentar" vuelve a consultar; "Añadir a la toma", "Añadir sin nombre" y "Cancelar" entregan lo debido; un código escrito abre el panel (FR-003, FR-007, FR-009, FR-022, FR-034, FR-035, FR-038, FR-039). Sustituir la prueba de "Escribir el código" siempre visible, que contradice la nueva FR-007
- [x] T056 [P] [US7] Pruebas del formulario en `src/screens/meal-form/index.test.tsx`, `src/screens/meal-form/edit.test.tsx` y `src/components/food-item-input.test.tsx`: `ScanAnswer` con nombre sustituye el nombre escrito y enlaza; sin nombre enlaza y conserva el nombre; cancelado no cambia nada; nunca aparecen "Buscando…", mensajes de consulta ni "Reintentar" (FR-039, FR-040). Retirar las pruebas de consulta en el formulario (FR-021 y FR-022 antiguas), cubiertas ahora por T053-T055
- [x] T057 [P] [US7] Ampliar `src/i18n/es.test.ts` si hace falta para los textos nuevos (FR-031)

### Implementation for User Story 7

- [x] T058 [US7] `ScanOutcome` y `createScanLookup` en `src/services/scan-lookup.ts`, apoyado en `resolve-barcode` y `lookup-gate`; `lookupForPanel` en `src/services/use-barcode-lookup.ts`; `ScanAnswer` en `src/services/scan-result.ts`
- [x] T059 [US7] Módulo nativo: prop `torch` y evento `onReady { hasFlash }` en `BarcodeScannerView.kt` y `modules/barcode-scanner/index.ts` (research R10); compilar con `android\gradlew.bat :app:assembleDebug`
- [x] T060 [US7] Detalle de producto reutilizable desde `src/screens/product` y panel en `src/screens/scanner/result-panel.tsx` sobre el panel deslizable propio `src/components/bottom-sheet.tsx` (research R9), con pruebas en `src/components/bottom-sheet.test.tsx`; textos en `src/i18n/es.ts`
- [x] T061 [US7] Pantalla del escáner a pantalla completa en `src/screens/scanner/index.tsx` y ruta `src/app/scanner.tsx` (consulta, aviso sobre la cámara, entrada manual que abre el panel, entrega de `ScanAnswer`)
- [x] T062 [US7] Formulario: aplicar `ScanAnswer` y quitar `resolveBarcode`, el estado de consulta por fila, los mensajes y "Reintentar" en `src/screens/meal-form/index.tsx`, `src/components/food-item-input.tsx`, `src/app/meal/new.tsx` y `src/app/meal/[id].tsx`
- [x] T063 [US7] `npm run check` en verde, instalar en el móvil y verificar el Independent Test de US7, incluido un código en un bote curvo

**Checkpoint**: todas las historias de la spec 2 completas.

---

## Phase 10: Polish & Cross-Cutting Concerns

- [x] T048 [P] Ampliar `src/i18n/es.test.ts` si hace falta y revisar que todos los textos nuevos están en `es.ts` (FR-031)
- [x] T049 Verificar en el móvil que ningún código ni nombre aparece en `adb logcat` y que el único tráfico de la app es hacia `world.openfoodfacts.org` (quickstart §4, FR-032, SC-004)
- [x] T050 Generar el manifiesto de publicación y comprobar que el único permiso nuevo es `CAMERA`; ejecutar `npm run check:android-deps` (SC-004)
- [x] T051 Recorrido completo del quickstart §3 en el móvil y `npm run check` en verde; medir SC-001 a SC-003 y SC-007
- [x] T052 Actualizar `README.md` (estado, puesta en marcha con el módulo) y `docs/MEMORIA.md` (estado, decisiones, problemas conocidos)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (1)**: sin dependencias. T001 primero: si el módulo no compila, se para y se replantea.
- **Foundational (2)**: depende de Setup; bloquea todas las historias.
- **US3 (3)**: depende de Foundational; bloquea las consultas de US1, US4 y US5.
- **US1 (4)**: depende de US3.
- **US2 (5)**: depende de la pantalla del escáner de US1.
- **US4 (6)** y **US5 (7)**: dependen de US1; independientes entre sí.
- **US6 (8)**: depende de Foundational; se puede adelantar.
- **US7 (9)**: depende de US1-US5 (rehace el escáner y el formulario).
- **Polish (10)**: al final, sobre la interfaz definitiva.

### Within Each User Story

- Pruebas primero; ejecutarlas y comprobar que fallan antes de implementar.
- Dominio → servicios y repositorios → pantallas → rutas → verificación en el móvil.
- `npm run check` en verde al cerrar cada historia.

### Parallel Opportunities

- Setup: T003 y T004 en paralelo con T001-T002.
- Foundational: pruebas T005-T010 a la vez; implementaciones T012-T016 a la vez.
- US3: T018-T021 a la vez.
- US1: T025-T028 a la vez; T029 (Kotlin) en paralelo con T030-T031.
- US4 y US5 en paralelo tras US1.
- US7: pruebas T053-T057 a la vez; T059 (Kotlin) en paralelo con T058 y T060.

## Parallel Example: User Story 1

```text
# Pruebas de US1 a la vez:
T025 src/storage/repositories/meal-repository.test.ts
T026 src/screens/scanner/index.test.tsx
T027 src/services/scan-result.test.ts
T028 src/components/food-item-input.test.tsx

# Implementación nativa en paralelo con el almacenamiento:
T029 modules/barcode-scanner/android/.../BarcodeScannerView.kt
T030 src/storage/repositories/meal-repository.ts
```

## Implementation Strategy

### MVP First

1. Setup (con la comprobación de que el módulo compila sin telemetría) y Foundational.
2. US3 (aviso) y US1 (escanear) → validar en el móvil.
3. US2 (entrada manual) y US6 (borrado): con las P1 la función es completa y cumple la
   constitución.

### Incremental Delivery

- Después: US4 (fallos y nombres propios) y US5 (ficha).
- Un commit por fase, con `npm run check` en verde y verificación en el móvil.

## Notes

- [P] = ficheros distintos, sin dependencias pendientes.
- Verificar que cada prueba falla antes de implementar; no alterar pruebas para que pasen.
- Códigos de prueba inventados (con dígito de control válido); nunca datos reales del diario.
