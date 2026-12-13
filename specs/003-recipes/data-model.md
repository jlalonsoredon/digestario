# Modelo de datos: Recetas caseras con ingredientes (especificación 3)

Migración 3 sobre el esquema de la especificación 2 (`PRAGMA user_version` pasa de 2 a 3). Todo
vive en la misma base de datos cifrada: el borrado completo criptográfico lo cubre (FR-031) y se
prueba como en la spec 2. Las tablas de Open Food Facts y sus copias llevan `off` en el nombre y
no contienen datos del usuario (constitución, fuentes de datos).

```text
recipe ─1:n─ recipe_ingredient ─n:1─ ingredient (catálogo; barcode opcional)
                                          ▲
meal ─1:n─ meal_item ─n:1?─ recipe        │ ingredient_id (sin ON DELETE)
              └─1:n─ meal_item_ingredient ┘
                        └─1:1?─ meal_item_ingredient_off ─1:n─ meal_item_ingredient_off_part
off_product ─1:n─ off_product_ingredient
```

## Tablas nuevas

### `recipe` (receta)

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | texto | Clave primaria (UUID) |
| `name` | texto | Obligatorio, limpio (como los alimentos), ≤ 100 caracteres |
| `name_normalized` | texto | `normalizeFoodName(name)`; único entre activas (índice parcial) |
| `final_weight_g` | real o nulo | > 0 y ≤ 100 000 (R11) |
| `notes` | texto o nulo | ≤ 1000 caracteres; vacío → nulo |
| `archived_at_utc` | entero o nulo | Nulo = activa; momento de desactivar (FR-011) |
| `created_at_utc`, `updated_at_utc` | entero | |

### `ingredient` (catálogo)

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | texto | Clave primaria |
| `name` | texto | Obligatorio, ≤ 100 caracteres |
| `name_normalized` | texto | Único entre activos **sin código** (índice parcial, R6) |
| `barcode` | texto o nulo | Código normalizado; único (índice parcial `WHERE barcode IS NOT NULL`) |
| `archived_at_utc` | entero o nulo | Nulo = activo |
| `created_at_utc`, `updated_at_utc` | entero | |

### `recipe_ingredient`

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | texto | Clave primaria |
| `recipe_id` | texto | → `recipe(id)` `ON DELETE CASCADE`; índice |
| `ingredient_id` | texto | → `ingredient(id)` (sin `ON DELETE`) ; índice |
| `position` | entero | 0..n−1, sin huecos |
| `quantity` | real o nulo | > 0, ≤ 100 000 |
| `unit` | texto o nulo | `g`, `ml` o `unit`; `CHECK` nulo ⇔ `quantity` nulo |

Una receta tiene al menos una fila (regla del repositorio). El mismo `ingredient_id` puede
repetirse (Edge Cases).

### `meal_item_ingredient` (ingrediente copiado de un plato)

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | texto | Clave primaria |
| `meal_item_id` | texto | → `meal_item(id)` `ON DELETE CASCADE`; índice |
| `ingredient_id` | texto | → `ingredient(id)` (sin `ON DELETE`, FR-017); índice |
| `position` | entero | |
| `name` | texto | Copia del nombre en ese momento |
| `barcode` | texto o nulo | Copia del código |
| `quantity`, `unit` | real/texto o nulo | Copia; mismo `CHECK` que `recipe_ingredient` |

### `meal_item_ingredient_off` (copia de Open Food Facts de un ingrediente copiado)

Solo existe si el ingrediente tenía código y había fila en `off_product` al copiarlo.

| Campo | Tipo | Reglas |
|---|---|---|
| `meal_item_ingredient_id` | texto | Clave primaria; → `meal_item_ingredient(id)` `ON DELETE CASCADE` |
| `ingredients_text` | texto o nulo | Copia |
| `allergens_tags`, `traces_tags` | texto (JSON) o nulo | Copia; mismas reglas que en `off_product` |
| `breakdown_available` | entero 0/1 | 1 si se copió un desglose (aunque Open Food Facts lo diera vacío: 0) |
| `fetched_at_utc` | entero | Fecha de consulta del producto copiado |

### `meal_item_ingredient_off_part`

| Campo | Tipo | Reglas |
|---|---|---|
| `meal_item_ingredient_id` | texto | → `meal_item_ingredient_off(meal_item_ingredient_id)` `ON DELETE CASCADE`; parte de la clave |
| `position` | entero | Parte de la clave (preorden) |
| `parent_position` | entero o nulo | |
| `depth` | entero | 0 = primer nivel |
| `off_id` | texto o nulo | P. ej. `en:onion` |
| `text` | texto o nulo | |
| `percent_estimate` | real o nulo | 0-100 |
| `in_taxonomy` | entero 0/1 o nulo | |

### `off_product_ingredient` (desglose de un producto; datos de Open Food Facts)

| Campo | Tipo | Reglas |
|---|---|---|
| `barcode` | texto | → `off_product(barcode)` `ON DELETE CASCADE`; parte de la clave; índice |
| `position`, `parent_position`, `depth`, `off_id`, `text`, `percent_estimate`, `in_taxonomy` | | Como en `meal_item_ingredient_off_part` (R1, R2) |

## Cambios en tablas existentes

### `meal_item`

| Campo nuevo | Tipo | Reglas |
|---|---|---|
| `recipe_id` | texto o nulo | → `recipe(id)` (sin `ON DELETE`); índice. Con valor ⇔ el alimento es un plato con copia |
| `recipe_final_weight_g` | real o nulo | Copia del peso final |
| `modified` | entero 0/1 | 1 si se ajustó la copia en la toma (US3); por defecto 0 |

`name` sigue siendo la copia del nombre (de la receta, en un plato). Un plato tiene ≥ 1
`meal_item_ingredient`. Un alimento suelto no tiene ninguno.

### `off_product`

| Campo nuevo | Tipo | Reglas |
|---|---|---|
| `ingredients_requested` | entero 0/1 | 0 en las filas existentes al migrar; 1 tras cualquier consulta correcta posterior (R3) |

## Reglas de dominio (TypeScript puro)

- `validateRecipe(input)`: nombre limpio no vacío ≤ 100; ≥ 1 ingrediente; cantidades y peso
  (R11); notas ≤ 1000. Errores con clave de traducción (`recipe.*`).
- `parseQuantity(text)`: coma o punto decimal; vacío → nulo; ≤ 0, no numérico o > 100 000 →
  error.
- `parseOffIngredients(raw)`: árbol de Open Food Facts → lista plana en preorden (R1, R2).
- `buildDishSnapshot(recipe, offData)`: receta + catálogo + datos de Open Food Facts guardados →
  copia (`modified: false`).
- `removeDishIngredient` / `addDishIngredient`: devuelven la copia con `modified: true`; quitar
  el último ingrediente es un error (`dish.lastIngredient`).
- `canDeleteRecipe(usage)` / `canDeleteIngredient(usage)`: solo desactivado y sin usos
  (FR-013).
- `reactivationConflict(name, activeNames)`: FR-012.

## Transiciones de estado

```text
Receta / ingrediente:  activo ──Desactivar──▶ desactivado ──Reactivar (nombre libre)──▶ activo
                                               └─Eliminar definitivamente (sin usos)──▶ (no existe)
Plato en una toma:     sin ajustar ──quitar/añadir ingrediente──▶ modificado (no vuelve atrás)
Producto (off):        ingredients_requested 0 ──consulta correcta──▶ 1
```

## Borrado completo

Sin cambios en el mecanismo (borrado criptográfico de la spec 1). La prueba de la spec 2 se
amplía: tras el borrado, las siete tablas nuevas están vacías en la base nueva.
