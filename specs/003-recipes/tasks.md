# Tasks: Recetas caseras con ingredientes

**Input**: Design documents from `/specs/003-recipes/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/ (storage.md,
off-client.md, ui.md), quickstart.md

**Tests**: OBLIGATORIAS (constitución VIII, TDD). Cada tarea de prueba se escribe antes que su
implementación, se ejecuta y DEBE fallar por el motivo esperado; después se implementa lo
mínimo para que pase. Las pruebas no se alteran para que pasen.

**Organization**: tareas agrupadas por historia de usuario de spec.md. US4 (productos
escaneados) va después de US1 y US2 porque amplía el formulario de receta y la copia del plato;
US7 (borrado) va justo después de US2, cuando ya existen todos los datos nuevos.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: se puede hacer en paralelo (ficheros distintos, sin dependencias pendientes)
- **[Story]**: historia de usuario de spec.md (US1…US7)
- Recetas, ingredientes, cantidades y códigos inventados (códigos con dígito de control
  válido). Ningún nombre, cantidad, nota ni código en logs (FR-030).

## Path Conventions

Un solo proyecto Expo. Código en `src/`, pruebas junto al fichero, utilidades y respuestas
simuladas en `test/`. Migraciones probadas con `migrate(db, { to })` (decisión 2026-12-12).

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: datos de prueba de Open Food Facts con la forma comprobada en research R1.

- [x] T001 [P] Crear en `test/fixtures/off/` respuestas ficticias v3 con `ingredients`: desglose plano con porcentajes e `is_in_taxonomy` 0/1; un ingrediente compuesto con subingredientes anidados en `ingredients`; `ingredients: []`; sin el campo `ingredients`; elementos anómalos (sin `id` ni `text`, `percent_estimate` 150 y no numérico, `is_in_taxonomy` ausente); un árbol de 6 niveles y otro de 210 elementos (contracts/off-client.md)
- [x] T002 [P] Crear `test/recipe-builders.ts`, con constructores (recetas, ingredientes y copias de plato inventados) para reutilizar en las pruebas de repositorios y pantallas

**Checkpoint**: `npm run check` sigue en verde.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: migración 3, reglas de dominio puras, desglose de Open Food Facts y repositorio
del catálogo. Bloquea todas las historias.

### Pruebas (escribir primero, deben fallar)

- [x] T003 [P] Pruebas en `src/storage/migrations.test.ts` (`describe('migration 3')`): sobre una BD v2 con tomas y productos ficticios, `migrate(db, { to: 3 })` no cambia tomas ni productos, añade `meal_item.recipe_id` nulo, `meal_item.modified` 0 y `off_product.ingredients_requested` 0, crea las siete tablas e índices de data-model.md y pone `user_version = 3`; una BD nueva llega a la 3; restricciones: índices únicos parciales de `recipe.name_normalized` y `ingredient.name_normalized` (solo activos y, en ingredient, sin código), único de `ingredient.barcode`, `CHECK` de `recipe_ingredient.unit` y `meal_item_ingredient.unit` (valores y nulo ⇔ `quantity` nulo), cascada de `recipe_ingredient.recipe_id`, `meal_item_ingredient.meal_item_id`, `meal_item_ingredient_off.meal_item_ingredient_id`, `meal_item_ingredient_off_part.meal_item_ingredient_id` y `off_product_ingredient.barcode`, y que la BD impide borrar una `recipe` referida por `meal_item.recipe_id` o un `ingredient` referido por `recipe_ingredient.ingredient_id` o `meal_item_ingredient.ingredient_id` (data-model.md, research R5)
- [x] T004 [P] Pruebas en `src/domain/recipe.test.ts`: `parseQuantity` (coma y punto, vacío → nulo, 0, negativo, texto y > 100 000 → error) y `validateRecipe`: nombre limpio obligatorio y ≤ 100 (data-model.md `recipe.name`), ≥ 1 ingrediente, cantidad con unidad (`recipe_ingredient.quantity`, `recipe_ingredient.unit`), peso final (`recipe.final_weight_g`), notas ≤ 1000 y vacías → nulo (`recipe.notes`), nombre normalizado como `normalizeFoodName` (`recipe.name_normalized`); errores con clave `recipe.*` (FR-002 a FR-004, research R11)
- [x] T005 [P] Pruebas en `src/domain/recipe.test.ts` (reglas de estado): `canDeleteRecipe` / `canDeleteIngredient` solo desactivado y sin usos (data-model.md `recipe.archived_at_utc`, `ingredient.archived_at_utc`; FR-013); `reactivationConflict` detecta nombre normalizado ocupado (FR-012)
- [x] T006 [P] Pruebas en `src/domain/off-ingredients.test.ts` con las fixtures de T001: `parseOffIngredients` → lista en preorden con `position`, `parentPosition`, `depth`; ausente o `[]` → `null`; descarta elementos sin `id` ni `text` y sus hijos; `percentEstimate` fuera de 0-100 o no numérico → `null`; `inTaxonomy` 1/0/ausente → true/false/null; corta en 5 niveles y 200 elementos (data-model.md `off_product_ingredient.position`, `.parent_position`, `.depth`, `.percent_estimate`, `.in_taxonomy`; research R1, R2)
- [x] T007 [P] Pruebas en `src/network/off-client.test.ts`: `fields` incluye `ingredients` y nada más cambia (URL, `User-Agent`, ninguna cabecera nueva); `found` trae `breakdown` según la tabla de contracts/off-client.md (FR-024)
- [x] T008 [P] Pruebas en `src/storage/repositories/off-product-repository.test.ts`: `save` pone `off_product.ingredients_requested = 1` y reemplaza `off_product_ingredient` (sin filas sobrantes al actualizar); `get` devuelve `breakdown` (nulo sin filas) e `ingredientsRequested`; un producto migrado de la v2 da `ingredientsRequested: false` (data-model.md `off_product.ingredients_requested`; FR-025, research R3)
- [x] T009 Pruebas en `src/services/ensure-breakdown.test.ts` (repositorios sobre `node:sqlite`, cliente simulado): sin fila en `off_product` → `none` sin consulta; `ingredients_requested = 1` → datos guardados sin consulta; 0 con permiso → una consulta que guarda el desglose; 0 sin permiso → `unavailable` y cero llamadas a `fetch`; fallo → `failed` con motivo y sin reintento (contracts/storage.md, FR-026, FR-027)
- [x] T010 [P] Pruebas en `src/storage/repositories/ingredient-repository.test.ts` (alta y búsqueda): `findOrCreate` reutiliza el activo sin código con el mismo nombre normalizado (`ingredient.name_normalized`) y el del mismo código (`ingredient.barcode`), y crea uno nuevo en otro caso; un escrito y un escaneado con el mismo nombre son distintos (research R6); `search` da primero ingredientes activos del catálogo por orden alfabético y después nombres del historial que no coinciden con el catálogo ni están ocultos (FR-007, FR-008, research R7)

### Implementación

- [x] T011 Añadir la migración 3 a `src/storage/migrations.ts` según data-model.md (tablas, columnas, índices y claves) hasta pasar T003
- [x] T012 [P] Crear `src/domain/recipe.ts` con los tipos de contracts/storage.md (`Unit`, `Amount`, `RecipeInput`, `IngredientRef`), `parseQuantity`, `validateRecipe`, `canDeleteRecipe`, `canDeleteIngredient` y `reactivationConflict`, y sus claves de error en `src/i18n/es.ts`, hasta pasar T004-T005
- [x] T013 [P] Crear `src/domain/off-ingredients.ts` (`OffIngredientPart`, `parseOffIngredients`) y ampliar `src/domain/off-product.ts` con `breakdown` e `ingredientsRequested`, hasta pasar T006
- [x] T014 Añadir `ingredients` a `fields` y el mapeo a `breakdown` en `src/network/off-client.ts`, hasta pasar T007
- [x] T015 Ampliar `src/storage/repositories/off-product-repository.ts` (guardar y leer el desglose en la misma transacción) hasta pasar T008
- [x] T016 Crear `src/services/ensure-breakdown.ts` hasta pasar T009
- [x] T017 Crear `src/storage/repositories/ingredient-repository.ts` con `findOrCreate` (usable dentro de una transacción) y `search`, y exponerlo en `src/storage/repositories/index.ts`, hasta pasar T010

**Checkpoint**: migración 3 aplicada en el emulador sin perder datos v2; `npm run check` en
verde.

---

## Phase 3: User Story 1 - Crear una receta (Priority: P1) 🎯 MVP

**Goal**: guardar recetas con ingredientes escritos o sugeridos, cantidades opcionales, peso
final y notas.

**Independent Test**: crear una receta con ingredientes con y sin cantidad, cerrar y reabrir la
app, y comprobar que sigue igual (spec US1).

### Pruebas (escribir primero, deben fallar)

- [x] T018 [P] [US1] Pruebas en `src/storage/repositories/recipe-repository.test.ts` (crear y leer): `create` valida, da de alta ingredientes nuevos y guarda `recipe_ingredient.position` en orden sin huecos con cantidad y unidad; el mismo ingrediente dos veces se permite; nombre activo ocupado (sin distinguir mayúsculas, tildes ni espacios) → `recipe.nameTaken`; `get` devuelve ingredientes en orden con el nombre actual del catálogo; `update` reemplaza ingredientes y orden; `listActive` ordena por `recipe.name_normalized` (contracts/storage.md; FR-002 a FR-007)
- [x] T019 [P] [US1] Pruebas en `src/screens/recipes/list.test.tsx`: lista vacía con su texto; recetas por nombre; "Nueva receta", "Desactivadas" e "Ingredientes" navegan a sus rutas (US1.1, FR-001, contracts/ui.md)
- [x] T020 [P] [US1] Pruebas en `src/screens/recipes/form.test.tsx` y `src/components/ingredient-row.test.tsx`: nombre, añadir ingrediente con sugerencias (catálogo antes que historial), cantidad con unidad g/ml/unidades, peso final y notas; subir/bajar y quitar con etiquetas accesibles; guardar sin nombre o sin ingredientes muestra qué falta; nombre ocupado muestra el aviso; cantidad no válida se rechaza (US1.2-US1.8, research R9, R11)
- [x] T021 [P] [US1] Pruebas en `src/screens/diary/index.test.tsx`: la cabecera tiene "Recetas" junto a "Ajustes" y abre `recipes/index` (FR-001)

### Implementación

- [x] T022 [US1] Crear `src/storage/repositories/recipe-repository.ts` (`create`, `update`, `get`, `listActive`) usando `findOrCreate` de T017 en la misma transacción, y exponerlo en `index.ts`, hasta pasar T018
- [x] T023 [P] [US1] Crear `src/components/ingredient-row.tsx` (nombre con sugerencias de `IngredientRepository.search`, cantidad, unidad, subir/bajar, quitar —subir/bajar retirados el 2026-12-14, ver US1.6—; "Escanear" queda oculto hasta US4)
- [x] T024 [US1] Crear `src/screens/recipes/list.tsx` y `src/screens/recipes/form.tsx` y las rutas `src/app/recipes/index.tsx`, `new.tsx` y `[id].tsx`, con los textos `recipes.*` / `recipe.*` en `src/i18n/es.ts`, hasta pasar T019-T020
- [x] T025 [US1] Añadir el botón "Recetas" a la cabecera en `src/screens/diary/index.tsx` hasta pasar T021
- [x] T026 [US1] Verificar en el emulador el recorrido 1-2 del quickstart §3 (sin el escáner) con datos ficticios

**Checkpoint**: US1 funciona sola; `npm run check` en verde.

---

## Phase 4: User Story 2 - Anotar un plato de receta en una toma (Priority: P1)

**Goal**: elegir una receta en una toma con una copia propia que no cambia al editar la receta.

**Independent Test**: anotar una toma con una receta, editar la receta y comprobar que la toma
conserva sus ingredientes (spec US2).

### Pruebas (escribir primero, deben fallar)

- [x] T027 [P] [US2] Pruebas en `src/domain/dish.test.ts`: `buildDishSnapshot` copia nombre, ingredientes en orden con `ingredientId`, cantidad, unidad y código, peso final, y para los ingredientes con código y datos guardados una `OffCopy` (texto, alérgenos, trazas, desglose o `null`, fecha); `modified: false` (contracts/storage.md `DishSnapshot`, FR-016, FR-017)
- [x] T028 [P] [US2] Pruebas en `src/domain/meal.test.ts`: `validateMeal` acepta un alimento con `dish` y exige ≥ 1 ingrediente en él; un alimento sin `dish` sigue igual que en la spec 1 (data-model.md `meal_item.recipe_id`)
- [x] T029 [P] [US2] Pruebas en `src/storage/repositories/meal-repository.test.ts` (platos): `create`/`update` guardan `meal_item.recipe_id`, `meal_item.recipe_final_weight_g`, `meal_item.modified` y las filas de `meal_item_ingredient`, `meal_item_ingredient_off` (con `breakdown_available`) y `meal_item_ingredient_off_part`; `get` reconstruye el `dish`; editar la receta después no cambia la toma; `update` con el mismo `dish` (otra hora o ración) conserva la copia; un alimento que pierde el `dish` se guarda suelto sin filas de copia; la misma receta dos veces en una toma tiene dos copias; `listByLocalDate` trae `recipe` y `modified` sin ingredientes (data-model.md; FR-016, FR-017, SC-003, research R4, R10)
- [x] T030 [P] [US2] Pruebas en `src/storage/repositories/suggestion-repository.test.ts`: `search` devuelve primero recetas activas (`{ kind: 'recipe' }`) y después el historial (`{ kind: 'food' }`), con el mismo límite total (FR-015, research R7)
- [x] T031 [P] [US2] Pruebas en `src/components/food-item-input.test.tsx` y `src/screens/meal-form/index.test.tsx`: la sugerencia de receta lleva "Receta"; elegirla carga la copia en el estado de la fila; cambiar el texto del nombre la descarta; guardar envía el `dish`; editar una toma con plato conserva su copia (US2.1-US2.3, Edge Cases)
- [x] T032 [P] [US2] Pruebas en `src/components/dish-panel.test.tsx`: el plato se despliega con sus ingredientes copiados y cantidades; "Ver receta" solo si la receta está activa y abre `recipes/[id]?fromMeal=1`, cuyo formulario muestra el aviso de que editarla no cambia la toma (US2.6, US2.7, FR-018, FR-020)
- [x] T033 [P] [US2] Pruebas en `src/screens/diary/index.test.tsx`: un plato ocupa una línea con nombre, ración y "Receta", sin ingredientes (US2.5, FR-019)

### Implementación

- [x] T034 [US2] Crear `src/domain/dish.ts` (`DishSnapshot`, `DishIngredient`, `OffCopy`, `buildDishSnapshot`) y ampliar `src/domain/meal.ts` con `dish`, hasta pasar T027-T028
- [x] T035 [US2] Ampliar `src/storage/repositories/meal-repository.ts` (inserción y lectura de copias en la transacción existente, `recipe`/`modified` en el día) hasta pasar T029
- [x] T036 [US2] Ampliar `src/storage/repositories/suggestion-repository.ts` con sugerencias tipadas y adaptar sus usos, hasta pasar T030
- [x] T037 [US2] Ampliar `src/components/food-item-input.tsx` y `src/screens/meal-form/index.tsx` (sugerencias tipadas, copia en el estado de la fila) hasta pasar T031
- [x] T038 [US2] Crear `src/components/dish-panel.tsx` (solo lectura en esta fase) e integrarlo en el formulario de toma; aviso `fromMeal` en `src/screens/recipes/form.tsx`; hasta pasar T032
- [x] T039 [US2] Mostrar "Receta" en las líneas de `src/screens/diary/entries.ts` y `src/screens/diary/index.tsx` hasta pasar T033
- [x] T040 [US2] Verificar en el emulador los pasos 6-7 y 9 del quickstart §3

**Checkpoint**: US1 + US2 forman el MVP; `npm run check` en verde.

---

## Phase 5: User Story 7 - El borrado completo incluye las recetas (Priority: P1)

**Goal**: el borrado completo no deja recetas, ingredientes, copias ni desgloses.

**Independent Test**: crear datos de esta función, hacer el borrado completo y comprobar que no
queda nada (spec US7).

- [x] T041 [US7] Pruebas en `src/storage/lifecycle-wipe.test.ts` (`describe('... recipes (spec 3, FR-031, SC-006)')`): con recetas activas y desactivadas, ingredientes, tomas con platos y productos con desglose, tras `wipeAll` y reabrir, las siete tablas de data-model.md están vacías y la base está en la versión 3
- [x] T042 [US7] Si T041 falla, corregir solo lo necesario en `src/storage/lifecycle.ts` (el borrado criptográfico de la spec 1 debería cubrirlo sin cambios) y actualizar el texto de lo que se borra en `src/screens/delete-all/index.tsx` y `src/i18n/es.ts` para mencionar recetas e ingredientes, con su prueba en `src/screens/delete-all/index.test.tsx`

**Checkpoint**: borrado completo verificado; `npm run check` en verde.

---

## Phase 6: User Story 4 - Productos escaneados como ingredientes (Priority: P1)

**Goal**: escanear productos como ingredientes, con su desglose de Open Food Facts en la
receta y en la copia de la toma.

**Independent Test**: en el móvil, añadir a una receta un producto con desglose, uno sin él y
uno sin conexión (spec US4).

### Pruebas (escribir primero, deben fallar)

- [x] T043 [P] [US4] Pruebas en `src/screens/scanner/result-panel.test.tsx` y `src/screens/scanner/index.test.tsx`: `target=recipe` → "Añadir a la receta"; `target=dish` → "Añadir al plato"; sin `target` → "Añadir a la toma" (FR-022, research R8)
- [x] T044 [P] [US4] Pruebas en `src/components/off-breakdown.test.tsx`: árbol con sangría por `depth`, porcentaje si existe, atribución "Datos de Open Food Facts (ODbL)"; sin desglose → "Desglose no disponible" y el texto de ingredientes si existe, nunca "Sin ingredientes"; "Volver a consultar" solo si se le pasa la acción (FR-023, FR-027)
- [x] T045 [P] [US4] Pruebas en `src/screens/recipes/form.test.tsx` (escaneado): "Escanear" en un ingrediente abre el escáner con `target=recipe`; la respuesta crea un ingrediente con código y el nombre de la respuesta; se llama a `ensureBreakdown` con el permiso de consultas; `failed`/`unavailable` muestran "Desglose no disponible" y, en `failed`, "Volver a consultar", que consulta de nuevo solo al pulsarlo; la respuesta tardía tras salir no cambia nada (US4.1-US4.6, FR-026, FR-027)
- [x] T046 [P] [US4] Pruebas en `src/storage/repositories/ingredient-repository.test.ts` y `meal-repository.test.ts` (nombres con código): renombrar un ingrediente con código escribe `barcode_name`; guardar una toma que cambia el nombre propio de un código actualiza `ingredient.name` de ese código; el mismo código en dos recetas es un solo ingrediente (FR-009, US4.7, research R6)
- [x] T047 [P] [US4] Pruebas en `src/domain/dish.test.ts` y `meal-repository.test.ts`: la copia toma el desglose guardado en ese momento; conseguirlo después no cambia la toma guardada y la siguiente toma sí lo copia (US4.8, FR-028)

### Implementación

- [x] T048 [US4] Añadir el parámetro `target` a `src/app/scanner.tsx` y el texto del botón en `src/screens/scanner/result-panel.tsx`, hasta pasar T043
- [x] T049 [P] [US4] Crear `src/components/off-breakdown.tsx` hasta pasar T044
- [x] T050 [US4] Mostrar "Escanear" en `src/components/ingredient-row.tsx` e integrar escáner, `ensureBreakdown`, desglose y "Volver a consultar" en `src/screens/recipes/form.tsx`, hasta pasar T045
- [x] T051 [US4] Sincronizar ingrediente ↔ `barcode_name` en `ingredient-repository.ts` y en `rememberNames` de `meal-repository.ts` hasta pasar T046; ajustar `buildDishSnapshot` y el desglose en `dish-panel.tsx` (con "Ver producto", FR-021) hasta pasar T047
- [x] T052 [US4] Verificar en el móvil el quickstart §2 (forma real de los subingredientes; si difiere, parar y actualizar research R1 y contracts/off-client.md antes del código) y los pasos 3-5 del §3

**Checkpoint**: todas las historias P1 completas; `npm run check` en verde.

---

## Phase 7: User Story 3 - Ajustar un plato solo en una toma (Priority: P2)

**Goal**: quitar o añadir ingredientes en la copia de una toma sin tocar la receta.

**Independent Test**: ajustar un plato y comprobar que la receta y otras tomas no cambian (spec
US3).

- [x] T053 [P] [US3] Pruebas en `src/domain/dish.test.ts`: `removeDishIngredient` y `addDishIngredient` devuelven la copia con `modified: true`; quitar el último → `dish.lastIngredient`; volver a dejarlo igual mantiene `modified` (US3.4, data-model.md `meal_item.modified`)
- [x] T054 [P] [US3] Pruebas en `src/components/dish-panel.test.tsx` y `meal-repository.test.ts`: quitar y añadir (escrito, sugerido o escaneado con `target=dish`) en el plato desplegado; un ingrediente nuevo se da de alta en el catálogo al guardar; la receta y otras tomas no cambian; el diario y la toma muestran "modificado" (US3.1-US3.3, US3.5, FR-018, FR-019)
- [x] T055 [US3] Implementar `removeDishIngredient`/`addDishIngredient` en `src/domain/dish.ts`, la edición en `src/components/dish-panel.tsx`, el alta de `newIngredient` en `meal-repository.ts` y la marca "modificado" en el diario, hasta pasar T053-T054
- [x] T056 [US3] Verificar en el emulador el paso 8 del quickstart §3

---

## Phase 8: User Story 5 - Desactivar, reactivar y eliminar recetas (Priority: P2)

**Goal**: quitar recetas de la vista sin romper las tomas, recuperarlas y eliminar las no
usadas.

**Independent Test**: desactivar una receta usada y otra sin usar, reactivar y eliminar (spec
US5).

- [x] T057 [P] [US5] Pruebas en `src/storage/repositories/recipe-repository.test.ts` (estado): `archive` fija `recipe.archived_at_utc` y la quita de `listActive` y de las sugerencias; `listArchived`; `reactivate` con nombre libre o con `newName` si choca (`recipe.nameTaken` sin él); `usage`; `deletePermanently` solo desactivada y sin tomas (`recipe.inUse`, `recipe.notArchived`); las tomas que la usan no cambian (FR-011 a FR-013, US5)
- [x] T058 [P] [US5] Pruebas en `src/components/archive-actions.test.tsx` y `src/screens/recipes/archived.test.tsx`: "Desactivar" con confirmación (nunca la palabra "eliminar", FR-014); "Reactivar" pide nombre si choca; "Eliminar definitivamente" con confirmación solo si no hay usos, y si los hay, la explicación; un plato con receta desactivada no ofrece "Ver receta" (US5.1-US5.7)
- [x] T059 [US5] Implementar el estado en `recipe-repository.ts`, `src/components/archive-actions.tsx`, `src/screens/recipes/archived.tsx`, la ruta `src/app/recipes/archived.tsx` y "Desactivar" en el formulario, hasta pasar T057-T058
- [x] T060 [US5] Verificar en el emulador el paso 11 del quickstart §3

---

## Phase 9: User Story 6 - Gestionar el catálogo de ingredientes (Priority: P3)

**Goal**: renombrar, desactivar, reactivar y eliminar ingredientes del catálogo.

**Independent Test**: renombrar un ingrediente usado en recetas y tomas y comprobar que cambia
solo en las recetas (spec US6).

- [ ] T061 [P] [US6] Pruebas en `src/storage/repositories/ingredient-repository.test.ts` (gestión): `listActive` con número de recetas activas; `rename` cambia el nombre en las recetas y no en `meal_item_ingredient.name`; nombre ocupado → `ingredient.nameTaken`; `archive` lo quita de las sugerencias y las recetas lo marcan "desactivado"; `reactivate` con nombre nuevo si choca; `usage` con recetas y tomas; `deletePermanently` solo desactivado y sin usos (FR-010 a FR-013, US6)
- [ ] T062 [P] [US6] Pruebas en `src/screens/ingredients/list.test.tsx` y `archived.test.tsx`: lista con número de recetas, renombrar, desactivar, reactivar, eliminar o explicación de dónde se usa; marca "desactivado" en el formulario de receta (US6.1-US6.6)
- [ ] T063 [US6] Implementar la gestión en `ingredient-repository.ts`, `src/screens/ingredients/list.tsx` y `archived.tsx`, las rutas `src/app/ingredients/index.tsx` y `archived.tsx`, y la marca en `ingredient-row.tsx`, hasta pasar T061-T062
- [ ] T064 [US6] Verificar en el emulador el paso 10 del quickstart §3

---

## Phase 10: Polish & Cross-Cutting Concerns

- [ ] T065 [P] Ampliar la prueba de rendimiento en Node `src/storage/repositories/performance.test.ts`: receta de 20 ingredientes con desgloses de 30 elementos se lee en < 1 s (SC-004); un día con un año de datos que incluye platos carga dentro del límite de la spec 1 (SC-007)
- [ ] T066 [P] Comprobar en `src/i18n/es.test.ts` que la prueba de palabras prohibidas cubre las claves nuevas de `src/i18n/es.ts` (FR-029)
- [ ] T067 [P] Revisar que ningún `console`/log recibe nombres, cantidades, notas ni códigos en los ficheros nuevos (FR-030; ESLint `no-console` ya es error)
- [ ] T068 Recorrido completo del quickstart §3 en el móvil y comprobaciones de red y logcat del §4 (SC-005, FR-030); `npm run check` y `npm run check:android-deps` en verde
- [ ] T069 Actualizar `docs/MEMORIA.md` con el cierre de la spec 3 y las decisiones tomadas durante la implementación

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (1)**: sin dependencias.
- **Foundational (2)**: depende de Setup; bloquea todas las historias.
- **US1 (3)**: depende de Foundational.
- **US2 (4)**: depende de US1 (necesita recetas).
- **US7 (5)**: depende de US2 (todas las tablas con datos); se puede adelantar tras Foundational
  si se crean los datos directamente con SQL.
- **US4 (6)**: depende de US1 (formulario de receta) y US2 (copia del plato).
- **US3 (7)**: depende de US2; el escaneo en el plato, de US4.
- **US5 (8)** y **US6 (9)**: dependen de US1; independientes entre sí y de US3/US4.
- **Polish (10)**: al final.

### Within Each User Story

- Pruebas primero; ejecutarlas y comprobar que fallan antes de implementar.
- Dominio → repositorios y servicios → componentes → pantallas y rutas → verificación.
- `npm run check` en verde al cerrar cada fase; un commit por fase.

### Parallel Opportunities

- Setup: T001 y T002.
- Foundational: pruebas T003-T008 y T010 a la vez; T012 y T013 a la vez.
- US1: T018-T021 a la vez; T023 en paralelo con T022.
- US2: T027-T033 a la vez.
- US4: T043-T047 a la vez; T049 en paralelo con T048.
- US5 y US6 en paralelo tras US1 (ficheros distintos salvo `ingredient-row.tsx`, que solo toca
  US6).
- Polish: T065-T067 a la vez.

## Parallel Example: User Story 2

```text
# Pruebas de US2 a la vez:
T027 src/domain/dish.test.ts
T029 src/storage/repositories/meal-repository.test.ts
T030 src/storage/repositories/suggestion-repository.test.ts
T031 src/components/food-item-input.test.tsx
T032 src/components/dish-panel.test.tsx
```

## Implementation Strategy

### MVP First

1. Setup y Foundational (migración 3 y desglose).
2. US1 (recetas) y US2 (platos en la toma) → validar en el emulador.
3. US7 (borrado): con esto el MVP cumple la constitución.

### Incremental Delivery

- US4 (productos escaneados con desglose), que completa las P1.
- US3 (ajustes por toma), US5 (desactivar) y US6 (catálogo).
- Cierre con el recorrido en el móvil.

## Notes

- [P] = ficheros distintos, sin dependencias pendientes.
- Verificar que cada prueba falla antes de implementar; no alterar pruebas para que pasen.
- Datos inventados; nunca datos reales del diario.
