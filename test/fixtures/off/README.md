# Respuestas ficticias de Open Food Facts

Inventadas para las pruebas (constitución V); imitan la forma de la API v3. Los códigos usan el
prefijo GS1 200-299, reservado para uso interno, así que no corresponden a productos reales.

| Fichero | Código | Caso |
|---|---|---|
| `product-full.json` | 2000000000015 | Todos los campos, con nombre e ingredientes en castellano |
| `product-partial.json` | 2000000000022 | Sin nombre en castellano (vacío), sin marca, cantidad ni ingredientes |
| `product-empty-lists.json` | 2000000000039 | Listas de alérgenos y trazas vacías |
| `not-found.json` | 2000000000046 | Respuesta 404 `product_not_found` |
| `invalid.txt` | - | Cuerpo que no es JSON (p. ej. página de error) |
| `product-breakdown-flat.json` | 2000000000053 | Spec 3: desglose plano con porcentajes; un ingrediente no reconocido (`is_in_taxonomy: 0`) |
| `product-breakdown-nested.json` | 2000000000060 | Spec 3: ingrediente compuesto con subingredientes en dos niveles |
| `product-breakdown-empty.json` | 2000000000077 | Spec 3: `ingredients: []` con texto de ingredientes |
| `product-breakdown-anomalous.json` | 2000000000084 | Spec 3: elemento sin `id` ni `text` (con hijos), porcentajes 150, `"abc"` y −2, `is_in_taxonomy` ausente, elemento que no es objeto |
| `product-breakdown-deep.json` | 2000000000091 | Spec 3: seis niveles anidados (se corta en cinco) |
| `product-breakdown-large.json` | 2000000000107 | Spec 3: 210 elementos sin porcentaje (se corta en 200) |

Los productos de la spec 2 no traen el campo `ingredients`: sirven como "sin el campo". La forma
del desglose sigue lo comprobado en `specs/003-recipes/research.md` (R1); la de los
subingredientes está pendiente de confirmar en un móvil (quickstart §2).
