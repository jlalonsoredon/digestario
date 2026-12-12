# Implementation Plan: Escaneo de códigos de barras con Open Food Facts

**Branch**: `002-barcode-scanning` | **Date**: 2026-12-12 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/002-barcode-scanning/spec.md`

## Summary

Cada alimento del formulario de toma podrá rellenarse escaneando su código de barras o
escribiéndolo. La lectura la hace un módulo nativo propio (CameraX + zxing-cpp) dentro del
dispositivo, sin ML Kit ni telemetría. El nombre se resuelve con, por orden, el nombre propio
del usuario, el producto guardado y, si el usuario lo ha aceptado, una consulta a Open Food
Facts (API v3, solo el código y la identificación de la app). Los productos y los nombres
propios se guardan en tablas nuevas de la base de datos cifrada (migración 2), así que el
borrado completo los cubre. La validación de códigos y la resolución del nombre son TypeScript
puro y probado; el cliente de red se prueba con `fetch` simulado; el escáner se verifica en un
móvil real.

## Technical Context

**Language/Version**: TypeScript 6 (estricto), React 19.3, React Native 0.88 (Hermes); Kotlin
2.2 para el módulo nativo

**Primary Dependencies**: las de la spec 1; nuevas, solo nativas en el módulo:
`io.github.zxing-cpp:android` 3.1.1 y CameraX 1.5.x (ver [research.md](research.md#dependencias-nuevas))

**Storage**: SQLite cifrada (SQLCipher); migración 2 con `off_product`, `barcode_name` y
`meal_item.barcode` ([data-model.md](data-model.md))

**Testing**: Jest (`jest-expo/android`); `node:sqlite` para repositorios y migración;
`fetch` simulado para Open Food Facts; RNTL con el módulo nativo simulado; móvil real para el
escáner; comprobación de dependencias de Gradle

**Target Platform**: Android, minSdk 24 (Expo SDK 58), compileSdk 37

**Project Type**: aplicación móvil (un solo proyecto) con un módulo local de Expo

**Performance Goals**: lectura < 3 s (SC-001); nombre de un producto conocido < 5 s (SC-002);
código ya guardado < 1 s sin red (SC-003)

**Constraints**: única conexión = Open Food Facts con el código y el `User-Agent`; nada sin
acción del usuario; sin imágenes guardadas; sin permisos salvo cámara; sin datos en logs

**Scale/Scope**: unos cientos de productos guardados; 3 pantallas nuevas (escáner, ficha,
fuentes de datos) y cambios en el formulario de toma y en Ajustes

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio | Cumplimiento en este plan | Estado |
|---|---|---|
| I. Local-first y red mínima | Única conexión: lectura de producto en Open Food Facts con código y `User-Agent`, solo tras aviso aceptado y por acción del usuario; lector sin ML Kit; prueba de dependencias que falla si entra telemetría | ✅ |
| II. Cifrado | Tablas nuevas en la BD cifrada; ninguna imagen guardada; sin cambios en copia de seguridad | ✅ |
| III. Sin diagnósticos | Alérgenos y trazas solo se muestran; "Sin información" nunca "No contiene"; textos revisados por la prueba de palabras prohibidas | ✅ |
| IV. Control del usuario | Aviso con rechazo, interruptor en Ajustes; borrado completo ampliado y probado | ✅ |
| V. Solo datos ficticios | Diario ficticio en el móvil; códigos de prueba inventados con dígito de control válido en las pruebas automáticas | ✅ |
| VI. Integridad del dominio | Copia del nombre en la toma (histórico); "desconocido" ≠ "no contiene"; datos de Open Food Facts en tablas separadas con atribución | ✅ |
| VII. La especificación manda | Plan derivado de la spec 2 tras entrevista | ✅ |
| VIII. TDD y calidad | Pruebas antes del código; dominio puro; migración probada sobre datos v1; cámara verificada en móvil | ✅ |

Re-evaluación tras el diseño (Fase 1): sin cambios; ninguna violación que justificar.

## Project Structure

### Documentation (this feature)

```text
specs/002-barcode-scanning/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── storage.md
│   ├── off-client.md
│   └── scanner.md
├── checklists/
│   └── requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
modules/barcode-scanner/          # Módulo local de Expo (nuevo)
├── expo-module.config.json
├── index.ts                      # BarcodeScannerView (requireNativeView)
└── android/
    ├── build.gradle              # zxing-cpp + CameraX
    └── src/main/
        ├── AndroidManifest.xml   # CAMERA + uses-feature required=false
        └── java/.../BarcodeScannerModule.kt · BarcodeScannerView.kt

src/
├── app/
│   ├── scanner.tsx               # Ruta del escáner (devuelve el código al formulario)
│   ├── product/[barcode].tsx     # Ficha de producto
│   └── settings/data-sources.tsx # Fuentes de datos
├── domain/
│   ├── barcode.ts                # Validación, dígito de control, normalización (R4)
│   └── product-name.ts           # Nombre propuesto y regla de nombre propio (FR-011, FR-014)
├── network/
│   └── off-client.ts             # Cliente de Open Food Facts con fetch inyectable
├── storage/
│   ├── migrations.ts             # + migración 2
│   └── repositories/             # + off-product, barcode-name; cambios en meal y app-state
├── services/
│   └── resolve-barcode.ts        # Nombre propio → guardado → consulta
├── screens/
│   ├── scanner/                  # Permiso, vista, entrada manual
│   ├── product/                  # Ficha
│   ├── lookup-notice/            # Aviso de consultas
│   └── settings/                 # + interruptor y enlace a Fuentes de datos
└── components/
    └── food-item-input.tsx       # + "Escanear", "Buscando…", "Ver producto", errores

test/
└── fixtures/off/                 # Respuestas ficticias de Open Food Facts
```

**Structure Decision**: un solo proyecto Expo con un módulo local. El módulo solo entrega
códigos; validación, normalización, resolución y red están en TypeScript para poder probarlos
sin dispositivo. `network/` es la única carpeta que puede usar `fetch` (regla de ESLint
`no-restricted-globals` fuera de ella).

### Revisión 2026-12-12: escáner con panel (US7)

```text
modules/barcode-scanner/…/BarcodeScannerView.kt  # + prop torch, evento onReady { hasFlash }
src/
├── app/scanner.tsx               # Consulta y aviso desde el escáner; entrega ScanAnswer
├── services/
│   ├── scan-lookup.ts            # ScanOutcome para el panel (nuevo)
│   ├── scan-result.ts            # scanChannel lleva ScanAnswer { code, name }
│   └── use-barcode-lookup.ts     # + lookupForPanel; resolveBarcode deja de usarse en el formulario
├── screens/
│   ├── scanner/index.tsx         # Pantalla completa, linterna, 10 s, panel, pausa
│   ├── scanner/result-panel.tsx  # Variantes del panel (nuevo)
│   └── product/                  # Detalle reutilizable por el panel deslizado
└── components/food-item-input.tsx  # − "Buscando…", mensajes y "Reintentar"
```

- El formulario solo recibe `ScanAnswer`: desaparecen `resolveBarcode`, el estado de consulta
  por fila y sus pruebas, sustituidas por las del escáner y el panel (FR-040). Sin cambios en
  el esquema ni en el borrado completo: no hay datos nuevos.
- `src/components/bottom-sheet.tsx`: panel deslizable propio (R9). Sin dependencias nuevas. La linterna obliga a recompilar el cliente de desarrollo.

## Riesgos y verificaciones

- **Kotlin y zxing-cpp**: la 3.2.x probablemente no compila con Kotlin 2.2 (R1). Primera tarea:
  compilar el módulo vacío con 3.1.1 y comprobar las dependencias antes de escribir pantallas.
- **Telemetría por dependencias**: comprobación de Gradle en el quickstart §2 y en el cierre.
- **Escáner y panel**: el estado "Buscando…" y las respuestas tardías (FR-022) se prueban con
  promesas controladas en RNTL en la pantalla del escáner (desde la revisión US7; antes, en el
  formulario).
- **Cámara del emulador**: no sirve para validar; el móvil real es requisito del cierre.
- **Tamaño del APK**: +0,7-0,9 MB por ABI por zxing-cpp; aceptable.

## Complexity Tracking

| Elemento | Por qué hace falta | Alternativa más simple descartada |
|---|---|---|
| Módulo nativo propio | El principio I prohíbe la telemetría de ML Kit que traen `expo-camera` y `vision-camera` | Usar `expo-camera`: exigiría cambiar la constitución |
