# Tasks: Diario manual de comidas y síntomas (producto mínimo viable)

**Input**: Design documents from `/specs/001-manual-diary/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/storage.md, quickstart.md

**Tests**: OBLIGATORIAS. La constitución (principio VIII) exige TDD: cada tarea de prueba se
escribe antes que su implementación, se ejecuta y DEBE fallar por el motivo esperado; después
se implementa lo mínimo para que pase. Las pruebas no se alteran para que pasen.

**Organization**: tareas agrupadas por historia de usuario para poder implementar y probar cada
una por separado.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: se puede hacer en paralelo (ficheros distintos, sin dependencias pendientes)
- **[Story]**: historia de usuario de spec.md (US1…US6)
- Datos de ejemplo siempre ficticios (regla 7). Ningún dato del diario en logs.

## Path Conventions

Un solo proyecto Expo: código en `src/`, pruebas junto al fichero (`*.test.ts(x)`), utilidades
de prueba en `test/`. Ver la estructura en plan.md.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: dejar el proyecto listo para código nativo nuevo y las dependencias del plan.

- [x] T001 Crear el config plugin local `plugins/with-android-cmake.js` que escriba `cmake.dir` en `android/local.properties` a partir de la variable de entorno `ANDROID_CMAKE_DIR` (o, si no está, de la versión 4.1.2 dentro de `ANDROID_HOME`), registrarlo en `app.json` y documentarlo en `README.md` (puesta en marcha); verificar con `npx expo prebuild --clean --platform android` que `android/local.properties` lo contiene
- [x] T002 Instalar con `npx expo install` las dependencias de app `expo-sqlite`, `expo-secure-store`, `expo-crypto`, `expo-localization` y `@expo/ui`, y como desarrollo `@testing-library/react-native`; añadir a `app.json` el plugin `["expo-sqlite", { "useSQLCipher": true }]` (research R1)
- [x] T003 [P] Crear `test/node-sqlite-driver.ts`, implementación de `SqlDriver` (contracts/storage.md) sobre `node:sqlite` para pruebas, y comprobar que Jest la carga con una prueba de humo en `test/node-sqlite-driver.test.ts`
- [x] T004 [P] Añadir a `eslint.config.js` una regla `no-restricted-imports` que impida importar `react`, `react-native`, `expo*` y `@expo/*` desde `src/domain/**` (dominio puro, principio VIII)

**Checkpoint**: `npm run check` en verde y `npm run android` compila con SQLCipher.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: dominio común, almacenamiento cifrado, textos y el esqueleto del diario.

**⚠️ CRITICAL**: ninguna historia puede empezar hasta terminar esta fase.

### Tests (escribir primero y ver que fallan)

- [x] T005 [P] Pruebas de `src/domain/time.test.ts`: instante UTC + desfase → hora y día local (`local_date` de data-model.md "Valores de tiempo comunes"), medianoche, cambio de hora (verano/invierno), rechazo de instantes futuros
- [x] T006 [P] Pruebas de `src/domain/food-name.test.ts`: normalización de research R7 (minúsculas, espacios, á é í ó ú ü, ñ conservada) para `meal_item.name_normalized` de data-model.md
- [x] T007 [P] Pruebas de `src/i18n/index.test.ts`: `t()` devuelve el texto de `es.ts`, sustituye parámetros y falla en tipos con una clave inexistente
- [x] T008 [P] Pruebas de `src/storage/migrations.test.ts` contra `test/node-sqlite-driver.ts`: la migración 1 crea las tablas e índices de data-model.md (`meal`, `meal_item`, `symptom`, `symptom_free_day`, `hidden_food_suggestion`, `app_state`), fija `user_version = 1`, es idempotente y borra en cascada `meal_item` al borrar su `meal`
- [x] T009 [P] Pruebas de `src/storage/sql-driver.test.ts` (sobre node:sqlite): `transaction` serializa operaciones, hace ROLLBACK si falla y no deja entrar otras operaciones (contracts/storage.md "Garantías")
- [x] T010 [P] Pruebas de `src/storage/lifecycle.test.ts` con dobles de `KeyStore` y de la apertura de BD: genera clave de 32 bytes la primera vez, la reutiliza después, aplica `PRAGMA key`, **lanza error y no abre si `cipher_version` no devuelve fila**, y aplica migraciones

### Implementation

- [x] T011 [P] Implementar `src/domain/time.ts` (tipos `Instant`, `LocalDate`, `RecordedTime` con utc/tz/offset de data-model.md) y `src/domain/errors.ts` (códigos estables de contracts/storage.md "Errores")
- [x] T012 [P] Implementar `src/domain/food-name.ts`
- [x] T013 [P] Implementar `src/i18n/es.ts` y `src/i18n/index.ts` (research R9) con los textos comunes (navegación del diario, estados del día, errores)
- [x] T014 Implementar `src/storage/sql-driver.ts` (interfaz y cola de serialización con `BEGIN IMMEDIATE`, research R3) y `src/storage/expo-driver.ts` sobre `expo-sqlite`
- [x] T015 Implementar `src/storage/migrations.ts` (migración 1 según data-model.md)
- [x] T016 Implementar `src/storage/key-store.ts` (interfaz y versión con `expo-secure-store` + `expo-crypto` `getRandomBytesAsync(32)`, research R2) y `src/storage/lifecycle.ts` (`open`, research R1)
- [x] T017 Implementar `src/storage/database-context.tsx`: proveedor React que abre la BD una vez y expone los repositorios; pantalla de error en castellano si `open` falla, sin mostrar detalles técnicos ni datos
- [x] T018 Pruebas de `src/screens/diary/index.test.tsx` (RNTL, repositorios en memoria): muestra hoy, navega al día anterior y al siguiente sin pasar de hoy, y lista los elementos de una línea de tiempo ordenados por hora (FR-023, parte de navegación)
- [x] T019 Implementar `src/screens/diary/index.tsx` y `src/components/timeline.tsx` (línea de tiempo única con tomas y síntomas) y conectar `src/app/index.tsx` y `src/app/_layout.tsx` con `database-context`

**Checkpoint**: la app abre una BD cifrada vacía y muestra el diario de hoy sin datos.

---

## Phase 3: User Story 1 - Anotar lo que he comido (Priority: P1) 🎯 MVP

**Goal**: crear tomas con varios alimentos, ración, tipo propuesto, notas y sugerencias.

**Independent Test**: anotar varias tomas, cerrar y reabrir la app, y comprobar que siguen con
sus datos; escribir "yog" sugiere un alimento ya usado.

### Tests for User Story 1 ⚠️

- [x] T020 [P] [US1] Pruebas de `src/domain/meal.test.ts`: franjas de tipo (FR-005, todos los límites: 04:59, 05:00, 10:59, 11:00…), validación de `meal.notes`, `meal_item.name`, `meal_item.portion`, `meal.meal_type` y "al menos un alimento" según data-model.md, y rechazo de `meal.eaten_at_utc` futuro
- [x] T021 [P] [US1] Pruebas de `src/storage/repositories/meal-repository.test.ts` (node:sqlite): `create` guarda toma y alimentos en una transacción con `meal.local_date` y `meal_item.position`; `listByLocalDate` devuelve las tomas del día ordenadas
- [x] T022 [P] [US1] Pruebas de `src/storage/repositories/suggestion-repository.test.ts` (node:sqlite): `search` por subcadena normalizada sobre `meal_item.name_normalized`, grafía más reciente, límite, excluye `hidden_food_suggestion`
- [x] T023 [P] [US1] Pruebas de `src/screens/meal-form/index.test.tsx` (RNTL): propone hora actual y tipo según franja, recalcula el tipo al cambiar la hora salvo elección manual, añade alimentos, muestra sugerencias, impide guardar sin alimentos o con hora futura y conserva lo escrito si falla el guardado

### Implementation for User Story 1

- [x] T024 [P] [US1] Implementar `src/domain/meal.ts`
- [x] T025 [US1] Implementar `src/storage/repositories/meal-repository.ts` (`create`, `listByLocalDate`) y `suggestion-repository.ts` (`search`)
- [x] T026 [US1] Implementar `src/screens/meal-form/index.tsx` y `src/components/food-item-input.tsx` (con sugerencias), usando `@expo/ui` para fecha/hora y desplegable de tipo (research R8); textos en `src/i18n/es.ts`
- [x] T027 [US1] Crear la ruta `src/app/meal/new.tsx` y el acceso "Añadir toma" en el diario; mostrar las tomas en `src/components/timeline.tsx`

**Checkpoint**: US1 funciona por sí sola en el emulador.

---

## Phase 4: User Story 2 - Anotar síntomas digestivos (Priority: P1)

**Goal**: anotar síntomas con tipo, intensidad, notas, en curso y cierre automático a las 10 h.

**Independent Test**: anotar síntomas cerrados y en curso; con el reloj adelantado 11 h, el
síntoma en curso aparece "cerrado automáticamente" y su fin se puede corregir.

### Tests for User Story 2 ⚠️

- [x] T028 [P] [US2] Pruebas de `src/domain/symptom.test.ts`: validación de `symptom.type`, `symptom.other_description`, `symptom.started_at_utc` (no futuro), `symptom.intensity`, `symptom.notes` y de la duración (`symptom.ended_at_utc`: > 0 y ≤ 72 h) según data-model.md; fin como hora o como duración; cierre automático (inicio + 10 h, `symptom.auto_closed`) y corrección que lo pone a 0
- [x] T029 [P] [US2] Pruebas de `src/storage/repositories/symptom-repository.test.ts` (node:sqlite): `create`, `listByLocalDate` por `symptom.local_date` del inicio (FR-018), `autoCloseOverdue(now)` cierra solo los de más de 10 h y devuelve cuántos
- [x] T030 [P] [US2] Pruebas de `src/screens/symptom-form/index.test.tsx` (RNTL): exige descripción si el tipo es "otro", intensidad 0-10, guardar en curso, cerrar después con hora de fin o duración, aviso de "cerrado automáticamente"

### Implementation for User Story 2

- [x] T031 [P] [US2] Implementar `src/domain/symptom.ts`
- [x] T032 [US2] Implementar `src/storage/repositories/symptom-repository.ts` (`create`, `update`, `listByLocalDate`, `autoCloseOverdue`)
- [x] T033 [US2] Ejecutar `autoCloseOverdue` al abrir la app y al volver a primer plano (`AppState`) en `src/storage/database-context.tsx`, con prueba en `src/storage/database-context.test.tsx`
- [x] T034 [US2] Implementar `src/screens/symptom-form/index.tsx` (con `@expo/ui` para fecha/hora e intensidad) y la ruta `src/app/symptom/new.tsx`; mostrar síntomas, "en curso" y "cerrado automáticamente" en `src/components/timeline.tsx`

**Checkpoint**: US1 y US2 funcionan por separado.

---

## Phase 5: User Story 3 - Borrar todos mis datos (Priority: P1)

**Goal**: borrado completo, atómico y criptográfico desde los ajustes.

**Independent Test**: anotar datos, escribir "BORRAR" y confirmar; la app vuelve al estado de
instalación nueva. Interrumpir el borrado a mitad deja "todo borrado" al reabrir.

### Tests for User Story 3 ⚠️

- [x] T035 [P] [US3] Pruebas de `src/storage/lifecycle.test.ts` (ampliación) con dobles: `wipeAll` sigue el orden de research R4; al simular una interrupción en cada paso, el siguiente `open` termina el borrado y abre una BD nueva vacía con clave nueva; tras `wipeAll` no queda `app_state.notice_accepted_at_utc` ni sugerencias
- [x] T036 [P] [US3] Pruebas de `src/screens/delete-all/index.test.tsx` (RNTL): el botón solo se activa con "BORRAR" exacto, cancelar no borra, al terminar se navega al aviso inicial

### Implementation for User Story 3

- [x] T037 [US3] Implementar `wipeAll` y la recuperación de borrado pendiente en `src/storage/lifecycle.ts`
- [x] T038 [US3] Implementar `src/screens/delete-all/index.tsx`, `src/screens/settings/index.tsx` y las rutas `src/app/settings/index.tsx` y `src/app/settings/delete-all.tsx`, con acceso a ajustes desde el diario

**Checkpoint**: borrado completo verificable en el emulador (quickstart paso 3.8).

---

## Phase 6: User Story 4 - Aviso inicial (Priority: P1)

**Goal**: aviso obligatorio la primera vez y tras un borrado; consultable en los ajustes.

**Independent Test**: instalar y abrir → aparece el aviso; sin aceptarlo no se ve el diario;
tras aceptarlo no vuelve a salir y se puede leer en los ajustes.

### Tests for User Story 4 ⚠️

- [x] T039 [P] [US4] Pruebas de `src/storage/repositories/app-state-repository.test.ts` (node:sqlite): `noticeAcceptedAt` nulo al principio y `acceptNotice` guarda `app_state.notice_accepted_at_utc`
- [x] T040 [P] [US4] Pruebas de `src/screens/notice/index.test.tsx` (RNTL): muestra el texto del aviso (sin diagnósticos, datos solo en el móvil y cifrados), aceptar lleva al diario, y la puerta de `_layout` redirige al aviso si no está aceptado

### Implementation for User Story 4

- [x] T041 [US4] Implementar `src/storage/repositories/app-state-repository.ts`
- [x] T042 [US4] Implementar `src/screens/notice/index.tsx`, las rutas `src/app/notice.tsx` y `src/app/settings/notice.tsx` (solo lectura) y la redirección en `src/app/_layout.tsx`; texto del aviso en `src/i18n/es.ts`

**Checkpoint**: las cuatro historias P1 completas: producto mínimo usable.

---

## Phase 7: User Story 5 - Marcar un día sin molestias (Priority: P2)

**Goal**: marcar y desmarcar días sin molestias con sus cuatro reglas.

**Independent Test**: marcar un día, dejar otro sin datos y comprobar que el diario los
distingue; intentar marcar un día con síntomas o futuro es rechazado.

### Tests for User Story 5 ⚠️

- [x] T043 [P] [US5] Pruebas de `src/domain/day.test.ts`: estado del día (data-model.md "Datos derivados"), reglas FR-019 a FR-021 y caso del síntoma que empieza a las 23:00 y acaba al día siguiente
- [x] T044 [P] [US5] Pruebas de `src/storage/repositories/day-repository.test.ts` (node:sqlite): `status`, `markSymptomFree` rechaza con `day.hasSymptoms` y días futuros (`symptom_free_day.local_date` de data-model.md), `unmarkSymptomFree`; crear un síntoma en un día marcado borra `symptom_free_day.local_date` en la misma transacción
- [x] T045 [P] [US5] Pruebas de `src/screens/diary/day-status.test.tsx` (RNTL): los tres estados se distinguen; marcar/desmarcar; aviso y confirmación al anotar un síntoma en un día marcado (cancelar no guarda)

### Implementation for User Story 5

- [x] T046 [P] [US5] Implementar `src/domain/day.ts`
- [x] T047 [US5] Implementar `src/storage/repositories/day-repository.ts` y ampliar `symptom-repository.ts` (`create` con quitar la marca confirmado)
- [x] T048 [US5] Implementar `src/components/day-status.tsx` en la cabecera del diario y el aviso de conflicto en `src/screens/symptom-form/index.tsx`

**Checkpoint**: US5 verificable por sí sola.

---

## Phase 8: User Story 6 - Revisar, corregir y eliminar (Priority: P2)

**Goal**: editar y eliminar tomas y síntomas, ir a una fecha concreta y ocultar sugerencias.

**Independent Test**: editar una toma (añadir y quitar alimentos), eliminar un síntoma, ir a una
fecha concreta y ocultar una sugerencia mal escrita.

### Tests for User Story 6 ⚠️

- [x] T049 [P] [US6] Pruebas de `src/storage/repositories/meal-repository.test.ts` (ampliación): `update` reemplaza alimentos manteniendo ≥ 1; `delete` borra en cascada; ambos limpian `hidden_food_suggestion` sin uso (FR-011)
- [x] T050 [P] [US6] Pruebas de `src/storage/repositories/symptom-repository.test.ts` (ampliación): `update` (incluida la corrección del fin que pone `symptom.auto_closed = 0`) y `delete`
- [x] T051 [P] [US6] Pruebas de `src/storage/repositories/suggestion-repository.test.ts` (ampliación): `hide` oculta sin tocar registros
- [x] T052 [P] [US6] Pruebas de `src/screens/meal-form/edit.test.tsx` y `src/screens/symptom-form/edit.test.tsx` (RNTL): editar; quitar el último alimento pregunta si eliminar la toma; eliminar pide confirmación y cancelar no borra; cambiar la hora a otro día mueve el registro
- [x] T053 [P] [US6] Pruebas de `src/screens/diary/index.test.tsx` (ampliación): ir a una fecha concreta, sin fechas futuras

### Implementation for User Story 6

- [x] T054 [US6] Implementar `update`/`delete` en `meal-repository.ts` y `symptom-repository.ts`, y `hide` en `suggestion-repository.ts`
- [x] T055 [US6] Modo edición en `src/screens/meal-form/index.tsx` y `src/screens/symptom-form/index.tsx`, rutas `src/app/meal/[id].tsx` y `src/app/symptom/[id].tsx`, pulsación larga para ocultar sugerencias en `src/components/food-item-input.tsx`
- [x] T056 [US6] Selector de fecha concreta en `src/screens/diary/index.tsx` con `@expo/ui`

**Checkpoint**: todas las historias completas.

---

## Phase 9: Polish & Cross-Cutting Concerns

- [ ] T057 Prueba de rendimiento en `src/storage/repositories/performance.test.ts` (node:sqlite): con 1000 tomas y 1000 síntomas ficticios, cargar un día tarda < 100 ms en Node (referencia para SC-007); medir además en el emulador
- [ ] T058 [P] Prueba en `src/i18n/es.test.ts` que busque en los textos palabras prohibidas por el principio III ("causa", "intolerante", "diagnóstico" fuera del aviso, "debes dejar de comer")
- [ ] T059 Verificar en el emulador el cifrado (quickstart §4): la cabecera del fichero no es `SQLite format 3`
- [ ] T060 Verificar la copia de seguridad (quickstart §5); si el manifiesto incluye `dataExtractionRules` que la permitan, crear `plugins/with-no-data-extraction.js` (research R5) y volver a verificar
- [ ] T061 Verificar sin red y sin datos en logs (quickstart §6 y §7) y el permiso de dispositivos cercanos (solo en la compilación de desarrollo); anotar el resultado en `docs/MEMORIA.md`
- [ ] T062 Recorrido completo de quickstart §3 en el emulador y `npm run check` en verde
- [ ] T063 Actualizar `README.md` (estado) y `docs/MEMORIA.md` (estado, decisiones, problemas conocidos)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (1)**: sin dependencias.
- **Foundational (2)**: depende de Setup; bloquea todas las historias.
- **US1 a US4 (3-6)**: dependen de Foundational; independientes entre sí, salvo que US3 y US4
  comparten la pantalla de ajustes (crearla en la primera que se haga).
- **US5 (7)**: depende de Foundational y usa síntomas de US2 (`symptom-repository`).
- **US6 (8)**: depende de US1 y US2 (edita sus registros).
- **Polish (9)**: tras las historias que se quieran entregar.

### Within Each User Story

- Pruebas primero; ejecutarlas y comprobar que fallan antes de implementar.
- Dominio → repositorios → pantallas → rutas.
- `npm run check` en verde al cerrar cada historia.

### Parallel Opportunities

- Setup: T003 y T004.
- Foundational: todas las pruebas T005-T010 a la vez; luego T011-T013 a la vez.
- Dentro de cada historia, todas las tareas de prueba marcadas [P] a la vez.
- US1, US2, US3 y US4 pueden avanzar en paralelo tras Foundational.

## Parallel Example: User Story 1

```text
# Pruebas de US1 a la vez:
T020 src/domain/meal.test.ts
T021 src/storage/repositories/meal-repository.test.ts
T022 src/storage/repositories/suggestion-repository.test.ts
T023 src/screens/meal-form/index.test.tsx

# Después, dominio en paralelo con el resto de preparación:
T024 src/domain/meal.ts
```

## Implementation Strategy

### MVP First

1. Setup y Foundational.
2. US1 (tomas) → validar en el emulador.
3. US2 (síntomas), US3 (borrado) y US4 (aviso): con las cuatro P1 hay un producto mínimo que
   cumple la constitución (incluye borrado desde la primera versión).

### Incremental Delivery

- Tras las P1: US5 (día sin molestias) y US6 (edición y eliminación).
- Un commit por tarea o grupo coherente de tareas, con `npm run check` en verde.

## Notes

- [P] = ficheros distintos, sin dependencias pendientes.
- Verificar que cada prueba falla antes de implementar; no alterar pruebas para que pasen.
- Ningún dato del diario en logs, mensajes de error ni nombres de pruebas reales.
