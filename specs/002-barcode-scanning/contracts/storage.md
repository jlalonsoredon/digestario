# Contrato: almacenamiento (ampliación de la especificación 2)

Amplía [el contrato de la especificación 1](../../001-manual-diary/contracts/storage.md). Los
repositorios reciben un `SqlDriver` y se prueban contra `node:sqlite`.

## MealRepository (cambios)

- `MealInput.items[]` gana `barcode?: string | null` (normalizado; el dominio rechaza uno no
  válido con `barcode.invalid`).
- `create` y `update`, en la misma transacción que guardan la toma, aplican la regla de
  `barcode_name` (data-model.md, FR-014) para cada alimento con `barcode`.
- `Meal.items[]` devuelve `barcode` (o `null`).

## OffProductRepository (nuevo)

| Operación | Contrato |
|---|---|
| `get(barcode)` | `OffProduct \| null` |
| `save(product)` | Inserta o sustituye la fila (`fetched_at_utc` = ahora) |

`OffProduct` = `{ barcode, productName, productNameEs, brands, quantity, ingredientsText,
allergens: string[] \| null, traces: string[] \| null, fetchedAtUtc }`.

## BarcodeNameRepository (nuevo)

| Operación | Contrato |
|---|---|
| `get(barcode)` | `string \| null` |

Las escrituras solo ocurren a través de `MealRepository` (FR-014), para que el nombre propio
siempre corresponda a una toma guardada.

## AppStateRepository (cambios)

| Operación | Contrato |
|---|---|
| `lookupPreference()` | `'enabled' \| 'disabled' \| null` (`null` = sin responder) |
| `setLookupPreference(value)` | Guarda `enabled` o `disabled` |

## Borrado completo

Sin cambios: las tablas nuevas están en la misma base de datos, que se destruye entera. La
prueba de borrado de la función 1 se amplía para comprobar que no queda ninguna fila en
`off_product` ni en `barcode_name` ni la clave `off_lookups` (FR-033, SC-006).
