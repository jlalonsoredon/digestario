# Modelo de datos: Escaneo de códigos de barras (especificación 2)

Migración 2 sobre el esquema de la especificación 1 (`PRAGMA user_version` pasa de 1 a 2). Todo
vive en la misma base de datos cifrada, así que el borrado completo criptográfico de la
función 1 lo cubre sin cambios (FR-033). Las tablas de Open Food Facts llevan el prefijo `off_`
para mantenerlas separadas de los datos del usuario (constitución, fuentes de datos).

## Código normalizado (`barcode`)

Todos los códigos se guardan normalizados (research R4):

| Formato leído o escrito | Se guarda como |
|---|---|
| EAN-13 | Los 13 dígitos |
| UPC-A (12 dígitos) | `0` + los 12 dígitos (EAN-13 equivalente) |
| UPC-E (8 dígitos, sistema 0 o 1) | Expandido a UPC-A y luego a EAN-13 |
| EAN-8 | Los 8 dígitos |

Regla: solo se guardan códigos con el dígito de control correcto (FR-008).

## Cambios en tablas existentes

### `meal_item` (alimento de una toma)

| Campo nuevo | Tipo | Reglas |
|---|---|---|
| `barcode` | texto o nulo | Código normalizado con el que se rellenó el alimento (FR-013). Nulo si se escribió a mano o se eligió una sugerencia (FR-015). Índice. |

El nombre del alimento sigue siendo su propia copia (`name`); no se enlaza a ninguna tabla de
productos, para que cambiar un producto no altere el pasado (histórico inmutable).

### `app_state`

| Clave nueva | Valores | Regla |
|---|---|---|
| `off_lookups` | `enabled` o `disabled` | Ausente = el usuario no ha respondido al aviso de consultas (FR-017). Aceptar → `enabled`; rechazar → `disabled`; el interruptor de Ajustes lo cambia (FR-018). |

## Tablas nuevas

### `off_product` (producto de Open Food Facts)

| Campo | Tipo | Reglas |
|---|---|---|
| `barcode` | texto | Clave primaria (código normalizado) |
| `product_name` | texto o nulo | `product_name` de Open Food Facts |
| `product_name_es` | texto o nulo | `product_name_es` |
| `brands` | texto o nulo | Tal como llega |
| `quantity` | texto o nulo | P. ej. "125 g" |
| `ingredients_text` | texto o nulo | `ingredients_text_es` si existe; si no, `ingredients_text` |
| `allergens_tags` | texto (JSON) o nulo | Lista de etiquetas, p. ej. `["en:milk"]`. Nulo = sin información; `[]` = Open Food Facts da la lista vacía |
| `traces_tags` | texto (JSON) o nulo | Igual que `allergens_tags` |
| `fetched_at_utc` | entero | Momento de la última consulta correcta |

Reglas:
- Ningún campo de datos es obligatorio (FR-023). Una respuesta de "producto no encontrado" no
  crea fila.
- Sin caducidad: solo "Actualizar datos" la sustituye (FR-024). Nunca se borra salvo con el
  borrado completo.
- No se guardan nutrientes ni imágenes.
- Nombre que se propone: `product_name_es` si no está vacío; si no, `product_name`.

### `barcode_name` (nombre propio de un código)

| Campo | Tipo | Reglas |
|---|---|---|
| `barcode` | texto | Clave primaria (código normalizado) |
| `name` | texto | 1-100 caracteres tras recortar espacios (mismas reglas que `meal_item.name`) |
| `updated_at_utc` | entero | Última vez que se cambió |

Reglas (FR-014): al guardar una toma, para cada alimento con `barcode`:
- si existe fila en `barcode_name`, se sustituye `name` por el del alimento;
- si no existe, se crea solo cuando el nombre difiere del nombre propuesto por `off_product`
  (comparando nombres normalizados, research R7 de la spec 1) o no hay `off_product`.

## Resolución del nombre al leer un código (FR-011)

1. `barcode_name.name` si existe.
2. Si no, el nombre propuesto de `off_product` si existe.
3. Si no, consulta a Open Food Facts cuando `off_lookups = enabled` (o tras aceptar el aviso);
   la respuesta se guarda en `off_product` y se propone su nombre.
4. Si no hay nada, el alimento queda para escribirlo a mano.

## Migración 2

```sql
ALTER TABLE meal_item ADD COLUMN barcode TEXT;
CREATE INDEX meal_item_barcode ON meal_item (barcode);

CREATE TABLE off_product (
  barcode TEXT PRIMARY KEY NOT NULL,
  product_name TEXT,
  product_name_es TEXT,
  brands TEXT,
  quantity TEXT,
  ingredients_text TEXT,
  allergens_tags TEXT,
  traces_tags TEXT,
  fetched_at_utc INTEGER NOT NULL
);

CREATE TABLE barcode_name (
  barcode TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  updated_at_utc INTEGER NOT NULL
);
```

Se prueba sobre una base de datos con datos de la versión 1 (ficticios): los alimentos
existentes quedan con `barcode` nulo y nada más cambia.
