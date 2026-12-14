# Investigación: Recetas caseras con ingredientes (especificación 3)

## R1. Lista estructurada de ingredientes de Open Food Facts

- **Decisión**: pedir el campo `ingredients` en la misma consulta v3 (`fields=...,ingredients`).
  De cada elemento se guardan solo `id`, `text`, `percent_estimate` e `is_in_taxonomy`, y se
  recorren de forma recursiva los subingredientes (`ingredients` dentro de un elemento).
- **Comprobado (2026-12-14, consulta real a un producto público y documentación oficial)**:
  - `ingredients` se puede pedir con `fields` en v3; la respuesta trae solo los campos pedidos.
  - Cada elemento trae `id` (texto con prefijo de idioma, p. ej. `en:vanillin`), `text`,
    `percent_estimate` (número), `quantity_estimate` e `is_in_taxonomy` (entero 0/1); los
    reconocidos traen además `vegan`/`vegetarian`.
  - Los ingredientes no reconocidos también tienen `id`, con el prefijo del idioma del producto
    y a veces con espacios (`de:palm oil`), e `is_in_taxonomy: 0`.
  - `text` no siempre está en el idioma de `ingredients_lc`: se muestra tal como llega.
- **Sin comprobar** (no aparecía en el producto consultado): la forma de los subingredientes y
  si un producto sin ingredientes trae `ingredients` ausente o `[]`. El cliente acepta ambas
  cosas: subingredientes en un `ingredients` anidado (forma habitual del servidor de Open Food
  Facts), campo ausente → sin desglose, `[]` → sin desglose. Se valida con un producto real con
  subingredientes en el quickstart §3 antes de dar por buena la US4; si la forma difiere, se
  actualiza este contrato antes del código.
- **Descartado**: `ingredients_tags` / `ingredients_hierarchy` (listas planas sin orden ni
  porcentaje ni anidación); `vegan`, `vegetarian`, `percent_min/max`, `from_palm_oil`
  (no se usan; minimizar lo guardado).
- **Validación de lo recibido**: elementos sin `id` ni `text` se descartan; `percent_estimate`
  fuera de 0-100 o no numérico → nulo; profundidad máxima 5 y 200 elementos por producto (lo que
  pase de ahí se ignora), para que un dato anómalo no bloquee la pantalla.

## R2. Cómo se guarda el desglose

- **Decisión**: tabla `off_product_ingredient`, una fila por elemento en recorrido en
  preorden, con `position` (0..n), `parent_position` (nulo en el primer nivel) y `depth`.
  Se reemplaza completa en cada consulta correcta, en la misma transacción que `off_product`.
- **Motivo**: es lo que se acordó en la entrevista (tablas, no texto); se puede consultar desde
  SQL en la función 4 (`off_id`) y reconstruir el árbol en TypeScript.
- **Descartado**: guardar el JSON en una columna de `off_product` (más simple, pero opaco para
  consultas y para el borrado de un producto).

## R3. Productos guardados antes de la spec 3

- **Decisión**: columna `off_product.ingredients_requested` (0/1). La migración 3 deja los
  existentes a 0; toda consulta correcta posterior la pone a 1. Con 1 y sin filas en
  `off_product_ingredient` → Open Food Facts no da desglose ("Desglose no disponible").
- **Uso**: al añadir un producto a una receta o a un plato, si su fila tiene 0 y las consultas
  están permitidas, se consulta una vez (FR-026). Si no hay fila en `off_product` (la
  consulta del escáner falló, no lo encontró o las consultas estaban rechazadas), no se consulta
  sola: "Desglose no disponible" y "Volver a consultar" (FR-027), también al reabrir la receta.
  Al pulsarlo se consulta con permiso; si Open Food Facts no lo conoce, se dice y no se ofrece
  más. Como no se guarda que un código no existe, al reabrir se vuelve a ofrecer (2026-12-14,
  corregido tras probarlo en el móvil: antes no se ofrecía y FR-027 no se cumplía).
- **Descartado**: deducirlo de `fetched_at_utc` (frágil) o volver a consultar toda la caché al
  migrar (FR-026 lo prohíbe).

## R4. Copia histórica del plato

- **Decisión**: tablas `meal_item_ingredient`, `meal_item_ingredient_off` y
  `meal_item_ingredient_off_part` (ver data-model). La copia se construye en el formulario de la
  toma **al elegir la receta** (`buildDishSnapshot`, dominio puro) y viaja en el estado del
  formulario; guardar la toma (crear o editar) la escribe tal cual.
- **Motivo**: `MealRepository.update` borra y reinserta los alimentos; si la copia se
  recalculara al guardar, editar la hora de una toma antigua la sustituiría por la receta
  actual (Edge Cases). Al estar en el estado del formulario, una edición conserva la copia
  original y los ajustes (US3).
- **Descartado**: copiar la receta en el repositorio al guardar (rompe el histórico al editar);
  JSON en `meal_item` (la función 4 necesita consultar por `ingredient_id` y `off_id`).

## R5. Desactivar y eliminar

- **Decisión**: columna `archived_at_utc` (nulo = activo) en `recipe` e `ingredient`; índices
  únicos parciales `WHERE archived_at_utc IS NULL` para los nombres. Las claves ajenas desde las
  tomas (`meal_item.recipe_id`, `meal_item_ingredient.ingredient_id`) y desde las recetas
  (`recipe_ingredient.ingredient_id`) son sin `ON DELETE` (RESTRICT por defecto con
  `foreign_keys = ON`): la base de datos impide eliminar algo usado, además de la comprobación
  del repositorio (FR-013).
- **Descartado**: borrar físicamente y poner a nulo los enlaces (rompería US5/FR-017).

## R6. Nombres de ingredientes con código

- **Decisión**: unicidad del nombre normalizado solo entre ingredientes activos **sin** código;
  los que tienen código son únicos por `barcode` (índice único, activos o no). Un producto
  "Tomate frito" escaneado puede convivir con un "tomate frito" escrito: son ingredientes
  distintos y la sugerencia muestra la marca "escaneado".
- **Sincronización con `barcode_name`** (FR-009 y Edge Cases): renombrar un ingrediente con
  código escribe ese nombre en `barcode_name`; guardar una toma o una receta que cambie el
  nombre propio de un código (regla FR-014 de la spec 2) actualiza el `name` del ingrediente
  con ese código. Ambos en la misma transacción.

## R7. Sugerencias

- **Toma**: `SuggestionRepository.search` pasa a devolver `{ kind: 'recipe', id, name } |
  { kind: 'food', name }`: primero recetas activas que contienen el texto (por nombre
  normalizado, orden alfabético), después el historial como hoy. Mismo límite total.
- **Receta y plato**: `IngredientRepository.search` devuelve ingredientes activos del catálogo
  (orden alfabético) y después nombres del historial que no coinciden con ninguno del catálogo
  y no están ocultos (FR-008).
- Búsqueda con `instr` sobre el nombre normalizado, como en la spec 1.

## R8. El escáner con varios orígenes

- **Decisión**: la ruta `scanner` recibe un parámetro `target` (`meal` | `recipe` | `dish`) que
  solo cambia el texto del botón principal del panel ("Añadir a la toma" / "Añadir a la
  receta" / "Añadir al plato"). El canal `scanChannel` y `ScanAnswer` no cambian.

## R9. Dependencias

- **Decisión**: ninguna nueva. Los ingredientes no se reordenan: quedan en el orden en que se
  añaden (2026-12-14: el usuario quitó los botones "Subir"/"Bajar" tras probarlos); listas con
  `FlatList`; desplegables con el estado de React.
- **Descartado**: `react-native-draggable-flatlist` u otras (dependencia nueva, arrastre poco
  accesible).

## R10. Rendimiento

- El diario no carga copias de platos: `listByLocalDate` solo añade `recipe_id` y `modified`
  (SC-007). `get(id)` carga las copias con tres consultas por toma.
- Índices: `recipe_ingredient(recipe_id)`, `meal_item(recipe_id)`,
  `meal_item_ingredient(meal_item_id)`, `meal_item_ingredient(ingredient_id)`,
  `off_product_ingredient(barcode)`, `meal_item_ingredient_off_part(meal_item_ingredient_id)`.
- SC-004 (receta de 20 ingredientes con desgloses de 30) se mide en Node con `node:sqlite`,
  como la prueba de rendimiento de la spec 1.

## R11. Cantidades

- Número decimal positivo (coma o punto al escribir), máximo 100 000; unidades `g`, `ml` y
  `unit` ("unidades"). Peso final: gramos, positivo, máximo 100 000. Se guardan como `REAL`;
  sin cálculos (Q5).
