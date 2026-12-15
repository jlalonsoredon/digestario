# Contrato: pantallas y navegación

Textos en `src/i18n/es.ts` (claves nuevas `recipes.*`, `recipe.*`, `ingredients.*`,
`ingredient.*`, `dish.*`); prueba de palabras prohibidas ampliada a ellas (FR-029).

## Rutas nuevas (`src/app/`)

| Ruta | Pantalla | Contenido |
|---|---|---|
| `recipes/index` | Lista de recetas | Activas por nombre; "Nueva receta", "Desactivadas", "Ingredientes"; vacío con texto (US1.1) |
| `recipes/new` | Formulario de receta | Nombre, ingredientes, peso final, notas (US1) |
| `recipes/[id]` | Formulario de receta | Edición; "Desactivar"; aviso si se abre desde un plato (`?fromMeal=1`, FR-020) |
| `recipes/archived` | Recetas desactivadas | "Reactivar", "Eliminar definitivamente" o explicación (US5) |
| `ingredients/index` | Catálogo | Activos con nº de recetas; renombrar, desactivar; "Desactivados" (US6) |
| `ingredients/archived` | Ingredientes desactivados | "Reactivar", "Eliminar definitivamente" o dónde se usa |

## Cambios

- **Diario** (`screens/diary`): botón "Recetas" en la cabecera junto a "Ajustes" (FR-001). Las
  líneas de alimento muestran "Receta" y "modificado" (FR-019).
- **Formulario de toma** (`screens/meal-form`, `components/food-item-input.tsx`): sugerencias
  tipadas, que se cierran al salir del campo; una receta lleva la marca "Receta". Elegirla carga la receta, construye la copia
  (`buildDishSnapshot`) y la guarda en el estado de la fila. Cambiar el texto del nombre
  descarta la copia (Edge Cases). Un plato se despliega (`DishPanel`): ingredientes copiados con
  cantidad, quitar (no el último), añadir (escribir/sugerencia/"Escanear" con `target=dish`),
  desglose de productos, "Ver producto", "Ver receta" si está activa.
- **Escáner** (`app/scanner.tsx`): parámetro `target` = `meal` | `recipe` | `dish` → texto del
  botón principal del panel (R8).

## Componentes nuevos (`src/components/`)

| Componente | Uso |
|---|---|
| `ingredient-row.tsx` | Fila de ingrediente en receta: nombre con sugerencias (se cierran al salir del campo), "Escanear", cantidad + unidad, quitar (sin reordenar) |
| `off-breakdown.tsx` | Desglose en árbol (sangría por `depth`, porcentaje si hay), "Desglose no disponible" + texto, atribución ODbL, "Volver a consultar" opcional |
| `dish-panel.tsx` | Plato desplegado en la toma |
| `archive-actions.tsx` | Desactivar / Reactivar / Eliminar definitivamente con confirmación y explicación de usos |

## Accesibilidad

Cada botón con etiqueta; el desplegable del plato
anuncia "desplegado"/"plegado"; las marcas "Receta" y "modificado" se leen con el alimento.
