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
