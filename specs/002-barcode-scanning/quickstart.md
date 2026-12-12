# Guía de validación: Escaneo de códigos de barras (especificación 2)

Siempre con datos ficticios en el diario (constitución V).

## Requisitos

- Lo de la [guía de la especificación 1](../001-manual-diary/quickstart.md).
- Un móvil Android con la depuración USB activada, y envases reales con código de barras.

## 1. Comprobaciones automáticas

```powershell
npm run check
```

Incluye: validación y normalización de códigos, cliente de Open Food Facts con `fetch`
simulado (encontrado, no encontrado, 503, sin red, tiempo agotado), resolución del nombre,
migración 2 con datos de la versión 1, regla de nombres propios, borrado completo ampliado y
pantallas (escáner, aviso de consultas, ficha, ajustes).

## 2. Sin ML Kit ni telemetría (SC-004)

```powershell
cd android; ./gradlew :app:dependencies --configuration releaseRuntimeClasspath -q | Select-String -Pattern "mlkit|play-services|firebase|datatransport"
```

Esperado: ninguna coincidencia. En el manifiesto de publicación, permisos nuevos: solo `CAMERA`.

## 3. Recorrido en el móvil

1. Nueva toma → "Escanear" → explicación y diálogo de permiso → aceptar → cámara a pantalla
   completa con recuadro, linterna (empieza apagada) y "Cancelar".
2. Enfocar un envase → vibra → aviso de consultas sobre la cámara → aceptar → panel con
   nombre, marca, cantidad, código y atribución (SC-001, SC-002). Deslizar hacia arriba →
   ficha completa; hacia abajo → vuelve a leer.
3. "Añadir a la toma" → formulario con el nombre; guardar con ración; abrir "Ver producto":
   datos, "Sin información" donde falte algo, atribución.
4. Volver a escanear el mismo envase → panel al instante, sin conexión (SC-003).
5. Cambiar el nombre, guardar, volver a escanear → el panel muestra mi nombre.
6. Esperar 10 s sin enfocar nada → aparece "Escribir el código"; uno con el dígito de control
   erróneo → rechazado (SC-005).
7. Un código en un bote curvo o un código desconocido → panel "no tiene este código" con el
   código en grande; "Volver a escanear" y "Añadir sin nombre".
8. Modo avión → escanear un envase nuevo → panel "No se ha podido consultar" y "Reintentar".
9. Ajustes → desactivar consultas → escanear otro envase nuevo → panel de consultas
   desactivadas, ninguna conexión.
10. Denegar el permiso de cámara (desde los ajustes de Android) → mensaje y "Escribir el código".
11. Borrado completo → al escanear, vuelve el aviso; el producto ya no se recuerda (SC-006).

## 4. Red y logs

- Tráfico de la app durante el recorrido: solo las consultas a `world.openfoodfacts.org`
  (y Metro en desarrollo).
- `adb logcat -d` no contiene los códigos ni los nombres usados.
