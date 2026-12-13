# Guía de validación: Recetas caseras con ingredientes (especificación 3)

Siempre con datos ficticios en el diario y en las recetas (constitución V).

## Requisitos

- Lo de la [guía de la especificación 2](../002-barcode-scanning/quickstart.md).
- Envases reales: uno cuya lista de ingredientes tenga un ingrediente compuesto (por ejemplo,
  "chocolate (cacao, azúcar)"), uno sin lista de ingredientes en Open Food Facts y uno
  escaneado antes de instalar esta versión (producto ya guardado sin desglose).

## 1. Comprobaciones automáticas

```powershell
npm run check
```

Incluye: migración 3 sobre una base v2 con tomas y productos (sin tocarlos,
`ingredients_requested = 0`); reglas de receta, cantidades y copia del plato; `parseOffIngredients`
con las fixtures de [off-client.md](contracts/off-client.md); repositorios de recetas,
catálogo y tomas ([storage.md](contracts/storage.md)); que editar una receta, renombrar o
desactivar no cambia ninguna toma (SC-003); `ensureBreakdown` con y sin permiso y con fallo;
borrado completo ampliado (SC-006); rendimiento de SC-004 y SC-007 en Node; pantallas con RNTL
y palabras prohibidas.

```powershell
npm run check:android-deps
```

Esperado: sin dependencias nuevas que envíen datos (R9: ninguna dependencia nueva).

## 2. Forma real del desglose (R1, antes de cerrar la US4)

En el móvil, escanear el envase con ingrediente compuesto como ingrediente de una receta y
comprobar que el desglose muestra los subingredientes bajo su ingrediente. Si no aparecen o la
forma difiere de lo previsto, parar: actualizar R1 y el contrato antes de cambiar el código.

## 3. Recorrido en el móvil

1. Diario → "Recetas" → lista vacía con su texto → "Nueva receta" → "Lentejas de prueba" con
   lentejas (200 g), cebolla (1 unidad), ajo sin cantidad, notas y peso final → guardar
   (SC-001: < 2 min).
2. Intentar otra receta "lentejas  de PRUEBA" → aviso de nombre ocupado.
3. Editar la receta → "Escanear" un ingrediente → el panel dice "Añadir a la receta" → el
   producto aparece con su desglose y la atribución.
4. Añadir el producto escaneado antes de esta versión → se consulta una vez y aparece su
   desglose. Repetir con las consultas desactivadas en Ajustes (otro producto antiguo): ninguna
   conexión y "Desglose no disponible".
5. Modo avión → escanear un envase nuevo en la receta → se añade con "Desglose no disponible" y
   "Volver a consultar"; sin modo avión → "Volver a consultar" → aparece el desglose.
6. Nueva toma → escribir "lent" → sugerencia "Lentejas de prueba · Receta" → elegir, ración
   normal, guardar (SC-002). En el diario: una línea con "Receta".
7. Editar la receta (quitar el ajo) → abrir la toma y desplegar el plato → sigue con ajo; "Ver
   receta" avisa de que editarla no cambia la toma.
8. En la toma, quitar la cebolla y añadir "chorizo" → guardar → el diario muestra
   "modificado"; la receta no cambia. Intentar quitar todos → no deja quitar el último.
9. Cambiar la hora de esa toma → la copia y los ajustes se mantienen.
10. Ingredientes → renombrar "cebolla" → cambia en la receta, no en la toma guardada.
11. Desactivar la receta → desaparece de la lista y las sugerencias; la toma la conserva sin
    "Ver receta". "Desactivadas" → "Eliminar definitivamente" no disponible y explica por qué.
    Crear y desactivar otra sin usar → se elimina definitivamente.
12. Borrado completo → no quedan recetas, ingredientes ni platos (SC-006).

## 4. Red y logs

- Tráfico durante el recorrido: solo `world.openfoodfacts.org` en los pasos 3, 4 y 5 (y Metro
  en desarrollo) (SC-005).
- `adb logcat -d` no contiene nombres de recetas ni ingredientes, cantidades, notas ni códigos
  (FR-030).
