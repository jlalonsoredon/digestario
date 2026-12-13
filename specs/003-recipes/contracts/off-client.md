# Contrato: consulta a Open Food Facts (cambios de la spec 3)

Amplía `specs/002-barcode-scanning/contracts/off-client.md`. Todo lo demás (URL, `User-Agent`,
tiempo máximo, resultados, sin reintentos) no cambia.

## Petición

```
GET https://world.openfoodfacts.org/api/v3/product/{barcode}
    ?fields=code,product_name,product_name_es,brands,quantity,ingredients_text,ingredients_text_es,allergens_tags,traces_tags,ingredients
User-Agent: Digestario/{versión de la app} (https://github.com/jlalonsoredon/digestario)
```

Solo se añade `ingredients` a `fields` (FR-024). Ninguna otra cabecera ni parámetro.

## Resultado

`OffProductData` gana `breakdown: OffIngredientPart[] | null` (tipo en
[storage.md](storage.md)), calculado con `parseOffIngredients`:

| `product.ingredients` en la respuesta | `breakdown` |
|---|---|
| Ausente, no es lista o `[]` | `null` (desglose no disponible) |
| Lista de elementos | Lista plana en preorden (R1, R2) |
| Elemento sin `id` ni `text` | Se descarta (y sus subingredientes) |
| `percent_estimate` ausente, no numérico o fuera de 0-100 | `percentEstimate: null` |
| `is_in_taxonomy` 1 / 0 / ausente | `true` / `false` / `null` |
| Subingredientes en `ingredients` de un elemento | Filas con `parentPosition` y `depth + 1` |
| Más de 5 niveles o de 200 elementos | Se ignora el exceso |

## Fixtures nuevas (`test/fixtures/off/`)

Datos inventados con la forma comprobada en R1:
- producto con desglose plano y porcentajes;
- producto con un ingrediente compuesto (subingredientes anidados);
- producto con `ingredients: []` y producto sin el campo;
- elementos anómalos (sin `id` ni `text`, porcentaje 150, `is_in_taxonomy` ausente).
