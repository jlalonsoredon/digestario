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

1. Nueva toma → "Escanear" → explicación y diálogo de permiso → aceptar.
2. Enfocar un envase → vibra, vuelve al formulario, "Buscando…" → aviso de consultas →
   aceptar → aparece el nombre (SC-001, SC-002).
3. Guardar con ración; abrir "Ver producto": datos, "Sin información" donde falte algo,
   atribución.
4. Volver a escanear el mismo envase → nombre al instante, sin conexión (SC-003).
5. Cambiar el nombre, guardar, volver a escanear → se propone mi nombre.
6. "Escribir el código" con un dígito de control erróneo → rechazado (SC-005).
7. Modo avión → escanear un envase nuevo → "No se ha podido consultar" y "Reintentar".
8. Ajustes → desactivar consultas → escanear otro envase nuevo → ninguna conexión.
9. Denegar el permiso de cámara (desde los ajustes de Android) → mensaje y "Escribir el código".
10. Borrado completo → al escanear, vuelve el aviso; el producto ya no se recuerda (SC-006).

## 4. Red y logs

- Tráfico de la app durante el recorrido: solo las consultas a `world.openfoodfacts.org`
  (y Metro en desarrollo).
- `adb logcat -d` no contiene los códigos ni los nombres usados.
