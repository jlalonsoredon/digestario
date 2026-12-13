# Implementation Plan: Recetas caseras con ingredientes

**Branch**: `003-recipes` | **Date**: 2026-12-14 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/003-recipes/spec.md`

## Summary

El usuario guarda recetas caseras (nombre, ingredientes ordenados con cantidad opcional, peso
final y notas) sobre un catálogo compartido de ingredientes, y las elige como un alimento más al
anotar una toma. La toma guarda una copia propia del plato (ingredientes, cantidades y datos de
Open Food Facts de ese momento) que se puede ajustar solo en esa toma. Los productos escaneados
son un ingrediente con su desglose: la consulta a Open Food Facts pide ahora también la lista
estructurada `ingredients`, que se guarda en una tabla propia de Open Food Facts. Recetas e
ingredientes se desactivan en vez de borrarse; solo lo no usado se elimina definitivamente. Todo
va en la migración 3 de la base cifrada; reglas y copia en TypeScript puro; sin dependencias
nuevas.

## Technical Context

**Language/Version**: TypeScript 6 (estricto), React 19.3, React Native 0.88 (Hermes)

**Primary Dependencies**: las de las specs 1 y 2; **ninguna nueva** (R9)

**Storage**: SQLite cifrada (SQLCipher); migración 3 con `recipe`, `ingredient`,
`recipe_ingredient`, `meal_item_ingredient`, `meal_item_ingredient_off`,
`meal_item_ingredient_off_part`, `off_product_ingredient` y columnas nuevas en `meal_item` y
`off_product` ([data-model.md](data-model.md))

**Testing**: Jest (`jest-expo/android`); `node:sqlite` para migración, repositorios y
rendimiento; `fetch` simulado y fixtures para Open Food Facts; RNTL para pantallas; móvil real
para el desglose (quickstart §2) y el recorrido

**Target Platform**: Android, minSdk 24 (Expo SDK 58)

**Project Type**: aplicación móvil (un solo proyecto Expo)

**Performance Goals**: receta de 20 ingredientes con desgloses de 30 < 1 s (SC-004); carga de
un día igual que la spec 1 (SC-007)

**Constraints**: única conexión = Open Food Facts por acción del usuario (FR-024 a FR-027);
datos de Open Food Facts separados de los del usuario; histórico inmutable; sin datos en logs

**Scale/Scope**: decenas de recetas, cientos de ingredientes; 6 rutas nuevas, cambios en
diario, formulario de toma y escáner

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio | Cumplimiento en este plan | Estado |
|---|---|---|
| I. Local-first y red mínima | Sin dependencias nuevas; la única conexión sigue siendo Open Food Facts con código y `User-Agent`; solo se añade un campo a `fields`; la consulta de un producto antiguo nace de una acción del usuario y respeta aviso e interruptor; sin reintentos ni segundo plano | ✅ |
| II. Cifrado | Tablas nuevas en la BD cifrada; sin cambios en copia de seguridad | ✅ |
| III. Sin diagnósticos | Sin componentes ni análisis; el desglose solo se muestra; "Desglose no disponible", nunca "Sin ingredientes"; prueba de palabras prohibidas sobre los textos nuevos | ✅ |
| IV. Control del usuario | Borrado completo criptográfico cubre las tablas nuevas, con prueba ampliada; "Desactivar" no se presenta como eliminar (FR-014); eliminación definitiva disponible | ✅ |
| V. Solo datos ficticios | Recetas e ingredientes inventados en pruebas y en el móvil; fixtures inventadas con la forma real de R1 | ✅ |
| VI. Integridad del dominio | Copia histórica completa por toma (R4); claves sin `ON DELETE` desde las tomas (R5); peso final guardado para calcular raciones sobre peso cocinado más adelante; datos de Open Food Facts en tablas `off` con atribución; "desconocido" intacto (sin etiquetas aún) | ✅ |
| VII. La especificación manda | Plan derivado de la spec 3 aprobada; la spec 2 anota la ampliación de FR-016/019/023/024 | ✅ |
| VIII. TDD y calidad | Pruebas antes del código en cada fase; dominio puro (`recipe.ts`, `dish.ts`, `off-ingredients.ts`); migración 3 probada sobre datos v2; verificación en móvil | ✅ |

Re-evaluación tras el diseño (Fase 1): sin cambios; ninguna violación que justificar.

## Project Structure

### Documentation (this feature)

```text
specs/003-recipes/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── storage.md
│   ├── off-client.md
│   └── ui.md
├── checklists/
│   └── requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
src/
├── app/
│   ├── recipes/index.tsx · new.tsx · [id].tsx · archived.tsx      # nuevas
│   ├── ingredients/index.tsx · archived.tsx                       # nuevas
│   └── scanner.tsx                     # + parámetro target (R8)
├── domain/
│   ├── recipe.ts                       # validateRecipe, parseQuantity, reglas de desactivar (nuevo)
│   ├── dish.ts                         # buildDishSnapshot, quitar/añadir, modified (nuevo)
│   ├── off-ingredients.ts              # parseOffIngredients: árbol → lista en preorden (nuevo)
│   ├── off-product.ts                  # + breakdown, ingredientsRequested
│   └── meal.ts                         # + dish en MealInput / ValidMeal
├── network/
│   └── off-client.ts                   # + campo ingredients
├── storage/
│   ├── migrations.ts                   # + migración 3
│   └── repositories/
│       ├── recipe-repository.ts        # nuevo
│       ├── ingredient-repository.ts    # nuevo
│       ├── meal-repository.ts          # copias de plato, recipe/modified en el día
│       ├── off-product-repository.ts   # desglose
│       └── suggestion-repository.ts    # sugerencias tipadas con recetas
├── services/
│   └── ensure-breakdown.ts             # consulta única de productos antiguos (nuevo)
├── screens/
│   ├── recipes/                        # lista, formulario, desactivadas (nuevo)
│   ├── ingredients/                    # catálogo, desactivados (nuevo)
│   ├── diary/                          # + botón Recetas, marcas
│   ├── meal-form/                      # + copia del plato en el estado de la fila
│   └── scanner/result-panel.tsx        # texto del botón según target
├── components/
│   ├── food-item-input.tsx             # sugerencias tipadas, plato desplegable
│   ├── ingredient-row.tsx · off-breakdown.tsx · dish-panel.tsx · archive-actions.tsx  # nuevos
└── i18n/es.ts                          # textos nuevos

test/fixtures/off/                      # + productos con desglose (contracts/off-client.md)
```

**Structure Decision**: el mismo proyecto Expo de las specs 1 y 2. Las reglas nuevas (receta,
cantidades, copia del plato, desglose) son módulos puros de `src/domain/`; los repositorios solo
guardan y leen; las pantallas no acceden a SQL. `network/` sigue siendo la única carpeta con
`fetch`.

## Fases de implementación (orden previsto para `/speckit-tasks`)

1. **Base**: migración 3 y sus pruebas sobre una base v2; tipos de dominio.
2. **Open Food Facts**: `parseOffIngredients`, cliente y repositorio con desglose,
   `ensureBreakdown` (US4, parte de datos).
3. **Recetas y catálogo** (US1): dominio, repositorios, lista y formulario, sugerencias de
   ingredientes, escáner con `target=recipe`, desglose en la receta.
4. **Platos en la toma** (US2): copia del plato, sugerencias con recetas, diario con marcas,
   plato desplegado, "Ver receta".
5. **Ajustes por toma** (US3).
6. **Desactivar y eliminar** (US5) y **catálogo** (US6).
7. **Borrado completo** ampliado (US7) — sus pruebas van con la fase 1 y se completan aquí.
8. **Cierre**: rendimiento, palabras prohibidas, red y logs, recorrido en el móvil
   (quickstart).

## Riesgos y verificaciones

- **Forma de los subingredientes de Open Food Facts** sin comprobar (R1): fixture con la forma
  habitual y validación en el móvil (quickstart §2) antes de cerrar la US4.
- **Edición de tomas con platos**: la copia vive en el estado del formulario (R4); pruebas de
  que editar hora, ración o notas no la cambia y de que cambiar el nombre la descarta.
- **Sincronización ingrediente ↔ nombre propio del código** (R6): pruebas en ambos sentidos.
- **Claves ajenas sin `ON DELETE`**: las pruebas de la migración comprueban que la base impide
  eliminar una receta o un ingrediente usados.
- **`food-item-input.tsx` crece**: el plato desplegado va en `dish-panel.tsx` para no mezclarlo
  con la fila simple.

## Complexity Tracking

Sin violaciones de la constitución que justificar.
