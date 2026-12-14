# Contrato: almacenamiento de recetas, catálogo y platos

Repositorios en `src/storage/repositories/`, probados con `node:sqlite` sobre la base migrada
(`migrate(db)`; las pruebas de la migración 3 usan `migrate(db, { to: 3 })`). Validación en el
dominio; los repositorios lanzan `DomainError` con clave de traducción.

## Tipos compartidos (`src/domain/recipe.ts`, `src/domain/dish.ts`)

```ts
type Unit = 'g' | 'ml' | 'unit';
interface Amount { quantity: number; unit: Unit }

interface RecipeInput {
  name: string;
  ingredients: { ingredient: IngredientRef; amount: Amount | null }[]; // en orden
  finalWeightG: number | null;
  notes: string;
}
/** Un ingrediente ya del catálogo, o uno nuevo que se da de alta al guardar (FR-007). */
type IngredientRef =
  | { kind: 'existing'; id: string }
  | { kind: 'new'; name: string; barcode?: string };

interface DishSnapshot {
  recipeId: string;
  finalWeightG: number | null;
  modified: boolean;
  ingredients: DishIngredient[]; // ≥ 1
}
interface DishIngredient {
  ingredientId: string | null;   // null: añadido en la toma (US3.2), se da de alta al guardar
  name: string;
  barcode: string | null;
  amount: Amount | null;
  off: OffCopy | null;           // solo si tiene código y había datos guardados
}
interface OffCopy {
  ingredientsText: string | null;
  allergens: string[] | null;
  traces: string[] | null;
  breakdown: OffIngredientPart[] | null; // null = desglose no disponible
  fetchedAtUtc: number;
}
interface OffIngredientPart {
  position: number; parentPosition: number | null; depth: number;
  offId: string | null; text: string | null; percentEstimate: number | null;
  inTaxonomy: boolean | null;
}
```

## `RecipeRepository`

| Método | Contrato |
|---|---|
| `create(input)` | Valida; da de alta los ingredientes nuevos (o reutiliza el activo sin código con ese nombre normalizado / el del mismo código); nombre ocupado → `recipe.nameTaken`. Devuelve la receta. |
| `update(id, input)` | Igual; reemplaza las filas de `recipe_ingredient`; no toca ninguna toma (FR-005). Receta desactivada → `recipe.archived`. |
| `get(id)` | Receta con ingredientes en orden (nombre actual del catálogo, código, cantidad, marca "desactivado") y, por ingrediente con código, `OffProduct` y desglose guardados. |
| `listActive()` / `listArchived()` | Orden alfabético por nombre normalizado. |
| `archive(id)` / `reactivate(id, newName?)` | FR-011, FR-012 (`recipe.nameTaken` si choca y no hay nombre nuevo). |
| `usage(id)` | `{ meals: number }` (tomas que la usan). |
| `deletePermanently(id)` | Solo desactivada y sin usos; si no → `recipe.inUse` / `recipe.notArchived`. |
| `searchActive(text, limit)` | Para las sugerencias de la toma (R7). |

## `IngredientRepository`

| Método | Contrato |
|---|---|
| `search(text, limit)` | `{ kind: 'ingredient', id, name, barcode? } \| { kind: 'food', name }` (R7, FR-008). |
| `listActive()` / `listArchived()` | Con `recipes: number` (recetas activas que lo usan). |
| `rename(id, name)` | Nombre ocupado → `ingredient.nameTaken`; con código, actualiza `barcode_name` (R6). |
| `archive(id)` / `reactivate(id, newName?)` | FR-011, FR-012. |
| `usage(id)` | `{ recipes: string[]; meals: number }` (nombres de recetas para explicar, FR-013). |
| `deletePermanently(id)` | Solo desactivado y sin usos → si no, `ingredient.inUse` / `ingredient.notArchived`. |
| `findOrCreate(tx, ref)` | Uso interno de recetas y tomas, dentro de su transacción. `ref` ya validada (`ValidIngredientRef`). Un código usado de nuevo reactiva su ingrediente. Con código, el nombre dado pasa a ser mi nombre para el código y el del ingrediente si no es el ya propuesto (`rememberBarcodeName`, compartido con las tomas). |

## `MealRepository` (cambios)

- `MealInput.items[]` gana `dish?: DishSnapshot`. Con `dish`: el alimento es un plato;
  `validateMeal` exige ≥ 1 ingrediente y el nombre se valida igual que hoy.
- `create` / `update`: insertan `meal_item` con `recipe_id`, `recipe_final_weight_g` y
  `modified`, y las filas de copia; dan de alta los `newIngredient` en el catálogo (FR-007,
  Assumptions). Todo en la transacción existente.
- `create`, `update` y `get(id)` devuelven la toma leída de la base: los alimentos que son
  plato traen `dish` reconstruido desde las copias y `recipe: { modified, active }`
  (`active` = la receta sigue activa, para "Ver receta").
- `listByLocalDate`: los platos traen solo `recipe: { modified, active }`, sin `dish` (R10).
  Los alimentos sueltos no llevan ninguno de los dos campos.
- `rememberNames` (spec 2, FR-014) también actualiza el `name` del ingrediente con ese código
  (R6).

## `OffProductRepository` (cambios)

- `OffProductData.breakdown?: OffIngredientPart[] | null`: `null` = Open Food Facts no da
  desglose; ausente = no se pidió (datos de la spec 2). El cliente siempre lo rellena.
- `save(product)`: con `breakdown` (aunque sea `null`) pone `ingredients_requested = 1` y
  reemplaza `off_product_ingredient` en la misma transacción; sin él, los conserva.
- `get(barcode)` no cambia (los datos de la spec 2).
- `getBreakdown(barcode)` → `{ requested: boolean; parts: OffIngredientPart[] | null } | null`
  (`null` si el producto no está guardado).

## `SuggestionRepository` (cambios)

- `search(text, limit)` no cambia (`string[]`, spec 1).
- `searchForMeal(text, limit)` devuelve `{ kind: 'recipe', id, name } | { kind: 'food', name }`:
  recetas activas primero y después el historial sin los nombres de recetas activas, con un
  límite total (R7). Es la que usa el formulario de toma.

## Servicio `createLoadDish({ recipes, offProducts })` (`src/services/load-dish.ts`)

`loadDish(recipeId)` construye la copia (`buildDishSnapshot`) con la receta y los datos de
Open Food Facts guardados en ese momento, sin consultar la red. Receta inexistente → error.

## Servicio `ensureBreakdown(barcode, { force?, offline? })` (`src/services/ensure-breakdown.ts`)

Se crea con `createEnsureBreakdown({ offProducts, client, allowNetwork })`; `allowNetwork` es la
puerta de consultas de la spec 2 y solo se llama cuando hace falta consultar.

1. Sin fila en `off_product` → `{ status: 'missing' }`, sin consulta ("Volver a consultar");
   con `force` y permiso, una consulta: si la encuentra, guarda y `available`; si no,
   `failed` con `product: null` (`not_found` → sin "Volver a consultar"). Sin permiso →
   `{ status: 'unavailable', product: null }`.
2. `ingredients_requested = 1` → `{ status: 'available', product, parts }` sin consulta.
3. `ingredients_requested = 0` (o `force`, "Volver a consultar") y con permiso → una consulta;
   si va bien, guarda y devuelve `available`; si falla o no la encuentra →
   `{ status: 'failed', product, reason: 'network' | 'timeout' | 'server' | 'not_found' }`,
   sin reintentos y sin cambiar lo guardado.
4. Sin permiso → `{ status: 'unavailable', product }`, sin conexión.
6. En la interfaz: `missing` y `failed` (salvo `not_found`) ofrecen "Volver a consultar";
   `failed` con `not_found` dice "Open Food Facts no tiene este producto".
5. `offline` (abrir una receta guardada): como 2, y si no se pidió nunca → `unavailable`, sin
   llamar a `allowNetwork` ni consultar. Solo añadir un producto a la receta consulta (FR-026).
