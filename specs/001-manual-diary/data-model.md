# Modelo de datos: Diario manual (especificación 1)

Esquema versionado con `PRAGMA user_version` (migración 1). Todas las tablas viven en la base
de datos cifrada. Identificadores en inglés (convención del proyecto).

## Valores de tiempo comunes

Cada registro con hora guarda:

| Campo | Tipo | Regla |
|---|---|---|
| `*_utc` | entero (ms desde 1970, UTC) | Instante exacto |
| `*_tz` | texto | Zona IANA en el momento de anotarlo; `'UTC'` si no se conoce |
| `*_offset_min` | entero | Desfase respecto a UTC en ese instante (p. ej. 60, 120) |
| `local_date` | texto `YYYY-MM-DD` | Día local derivado de instante + desfase; indexado |

## Tablas

### `meal` (toma)

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | texto (UUID) | Clave primaria |
| `eaten_at_utc`, `eaten_at_tz`, `eaten_at_offset_min` | ver arriba | Obligatorios; no futuro (FR-007) |
| `local_date` | texto | Índice |
| `meal_type` | texto o nulo | `breakfast`, `mid_morning`, `lunch`, `afternoon_snack`, `dinner`, `snack` o nulo (FR-004) |
| `notes` | texto o nulo | ≤ 1000 caracteres |
| `created_at_utc`, `updated_at_utc` | entero | Auditoría local |

### `meal_item` (alimento de una toma)

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | texto (UUID) | Clave primaria |
| `meal_id` | texto | FK → `meal.id`, `ON DELETE CASCADE` |
| `position` | entero | Orden dentro de la toma |
| `name` | texto | 1-100 caracteres tras recortar espacios (FR-006) |
| `name_normalized` | texto | Normalización R7; índice (sugerencias) |
| `portion` | texto o nulo | `small`, `normal`, `large` o nulo |

Regla: una toma tiene siempre ≥ 1 `meal_item` (FR-003, FR-025). Se garantiza en el dominio y
en el repositorio (inserción y edición en una transacción).

### `symptom` (evento de síntoma)

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | texto (UUID) | Clave primaria |
| `type` | texto | `abdominal_pain`, `bloating`, `gas`, `diarrhea`, `constipation`, `nausea`, `vomiting`, `heartburn_reflux`, `other` (FR-013) |
| `other_description` | texto o nulo | 1-60 caracteres si `type = other`; nulo en otro caso |
| `started_at_utc`, `started_at_tz`, `started_at_offset_min` | ver arriba | Obligatorios; no futuro |
| `local_date` | texto | Día local del inicio (FR-018); índice |
| `intensity` | entero | 0-10 |
| `ended_at_utc` | entero o nulo | Nulo = en curso (FR-015); `0 < fin − inicio ≤ 72 h` (FR-014) |
| `auto_closed` | entero 0/1 | 1 si lo cerró la app (FR-016); vuelve a 0 al corregir el fin (FR-017) |
| `notes` | texto o nulo | ≤ 1000 caracteres |
| `created_at_utc`, `updated_at_utc` | entero | Auditoría local |

### `symptom_free_day` (día sin molestias)

| Campo | Tipo | Reglas |
|---|---|---|
| `local_date` | texto | Clave primaria; ≤ hoy (FR-019) |
| `marked_at_utc` | entero | Momento en que se marcó |

### `hidden_food_suggestion` (sugerencia ocultada)

| Campo | Tipo | Reglas |
|---|---|---|
| `name_normalized` | texto | Clave primaria |
| `hidden_at_utc` | entero | |

Se borra la fila cuando ningún `meal_item` usa ese nombre (FR-011), en la misma transacción
que elimina o edita el último registro que lo usaba.

### `app_state` (estado de la app)

| Campo | Tipo | Reglas |
|---|---|---|
| `key` | texto | Clave primaria |
| `value` | texto | |

Claves: `notice_accepted_at_utc` (aceptación del aviso, FR-002).

## Datos derivados (no se guardan)

- **Sugerencias** (FR-008): nombres distintos de `meal_item` agrupados por `name_normalized`,
  excluidos los ocultos, cuyo `name_normalized` contiene el texto normalizado escrito. Se
  muestra la grafía usada más recientemente.
- **Estado del día** (FR-022): `with_symptoms` si hay algún `symptom` con ese `local_date`;
  si no, `symptom_free` si hay fila en `symptom_free_day`; si no, `no_data`.
- **Tipo de toma propuesto** (FR-005): función de la hora local según las franjas fijas.

## Transiciones de estado

**Síntoma**

```text
en curso ──(usuario indica fin)──────────────▶ cerrado (auto_closed = 0)
en curso ──(10 h desde el inicio; al abrir)──▶ cerrado (auto_closed = 1, fin = inicio + 10 h)
cerrado (auto_closed = 1) ──(usuario corrige el fin)──▶ cerrado (auto_closed = 0)
```

**Día**

```text
sin datos ──(marcar)──▶ sin molestias ──(desmarcar)──▶ sin datos
sin molestias ──(anotar síntoma + confirmar)──▶ con síntomas (se borra la marca)
con síntomas ──(marcar)──▶ rechazado (FR-020)
```

**App**

```text
sin clave ──(primer arranque)──▶ clave creada, aviso pendiente ──(aceptar)──▶ diario
diario ──(borrado completo)──▶ sin clave (vuelve al primer arranque)
```

## Índices

- `meal(local_date)`, `symptom(local_date)`, `symptom(ended_at_utc)` (búsqueda de síntomas en
  curso), `meal_item(meal_id)`, `meal_item(name_normalized)`.
