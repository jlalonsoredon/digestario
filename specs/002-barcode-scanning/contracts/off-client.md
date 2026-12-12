# Contrato: consulta a Open Food Facts

Única conexión de red de la app (FR-016, constitución I). El cliente es TypeScript con `fetch`
inyectable, para probarlo sin red.

## Petición

```
GET https://world.openfoodfacts.org/api/v3/product/{barcode}
    ?fields=code,product_name,product_name_es,brands,quantity,ingredients_text,ingredients_text_es,allergens_tags,traces_tags
User-Agent: Digestario/{versión de la app} (https://github.com/jlalonsoredon/digestario)
```

- Ninguna otra cabecera con datos del usuario, ni cookies, ni parámetros adicionales.
- `{barcode}` es el código normalizado (13 u 8 dígitos).
- Tiempo máximo: 10 s (FR-020), cancelado con `AbortController`.
- Sin reintentos (FR-019).

## Resultado

```ts
type LookupResult =
  | { kind: 'found'; product: OffProduct }
  | { kind: 'not_found' }
  | { kind: 'failed'; reason: 'network' | 'timeout' | 'server' };
```

| Respuesta | Resultado |
|---|---|
| 200 con `product` | `found` (campos ausentes o vacíos → `null`; etiquetas como lista) |
| 404 (`product_not_found`) | `not_found` |
| Otro 4xx/5xx, 503 por límite, JSON no válido | `failed: server` |
| Sin conexión / error de red | `failed: network` |
| Sin respuesta en 10 s | `failed: timeout` |

## Servicio de búsqueda (dominio + almacenamiento)

`resolveBarcode(barcode, { allowNetwork })` aplica la resolución del data-model:
1. nombre propio → 2. `off_product` guardado → 3. consulta (solo si `allowNetwork`) y guarda
el resultado `found` en `off_product`.

Devuelve `{ name: string | null, source: 'user' | 'off' | null, lookup?: LookupResult }`.

La pantalla decide `allowNetwork` según `off_lookups` y el aviso (FR-017, FR-018); el servicio
no muestra interfaz.
