# Implementation Plan: Diario manual de comidas y síntomas (producto mínimo viable)

**Branch**: `001-manual-diary` | **Date**: 2026-12-10 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/001-manual-diary/spec.md`

## Summary

Primer producto de Digestario: diario por días con tomas (varios alimentos con ración),
síntomas (con estado "en curso" y cierre automático a las 10 h), días sin molestias, aviso
inicial y borrado completo. Todo se guarda en una base de datos SQLite cifrada con SQLCipher,
con clave aleatoria en el almacén seguro de Android; sin red. La lógica de dominio es
TypeScript puro y probado; el SQL se prueba contra `node:sqlite` detrás de una interfaz común;
el cifrado, la copia de seguridad y el borrado del fichero se verifican en el emulador.

## Technical Context

**Language/Version**: TypeScript 6 (modo estricto), React 19.3, React Native 0.88 (Hermes)

**Primary Dependencies**: Expo SDK 58, Expo Router; nuevas: `expo-sqlite` (SQLCipher),
`expo-secure-store`, `expo-crypto`, `expo-localization`, `@expo/ui` (ver
[research.md](research.md#dependencias-nuevas))

**Storage**: SQLite cifrada con SQLCipher en el dispositivo; clave en `expo-secure-store`;
esquema versionado con `PRAGMA user_version`

**Testing**: Jest (`jest-expo/android`), `node:sqlite` para repositorios y migraciones,
`@testing-library/react-native` para pantallas; emulador Android para cifrado y copia

**Target Platform**: Android (versión mínima pendiente de decidir; por ahora la de Expo SDK 58)

**Project Type**: aplicación móvil (un solo proyecto)

**Performance Goals**: abrir un día con un año de datos en < 1 s (SC-007); anotar toma o
síntoma en < 30 s (SC-001)

**Constraints**: sin red; datos cifrados; fuera de la copia automática; nada de datos de
salud en logs; textos en ficheros de traducción; sin diagnósticos

**Scale/Scope**: un usuario; ~1000 tomas y ~1000 síntomas al año; 8 pantallas

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio | Cumplimiento en este plan | Estado |
|---|---|---|
| I. Local-first y red mínima | Sin red en esta función; 5 dependencias de app, todas de Expo y sin envío de datos, justificadas en research | ✅ |
| II. Cifrado | SQLCipher + clave aleatoria de 256 bits en SecureStore; la app no abre el diario si el cifrado no está activo; `allowBackup: false` verificado en el manifiesto; ESLint `no-console` | ✅ |
| III. Sin diagnósticos | Aviso inicial; FR-036; textos revisables en un único fichero de traducción | ✅ |
| IV. Control del usuario | Borrado completo criptográfico y atómico, con pruebas; exportación fuera de alcance (función 5) | ✅ |
| V. Solo datos ficticios | Pruebas y guía de validación con datos inventados | ✅ |
| VI. Integridad del dominio | UTC + zona + desfase; día sin datos ≠ sin molestias; "desconocido" de ración = sin indicar | ✅ |
| VII. La especificación manda | Plan derivado de la spec revisada en entrevista | ✅ |
| VIII. TDD y calidad | Pruebas antes del código en cada tarea; dominio puro; migraciones versionadas y probadas; cifrado verificado en emulador | ✅ |

Re-evaluación tras el diseño (Fase 1): sin cambios; ninguna violación que justificar.

## Project Structure

### Documentation (this feature)

```text
specs/001-manual-diary/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── storage.md
├── checklists/
│   └── requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
src/
├── app/                      # Rutas de Expo Router (solo rutas)
│   ├── _layout.tsx           # Abre la BD, cierre automático al arrancar/volver, puerta del aviso
│   ├── notice.tsx            # Aviso inicial
│   ├── index.tsx             # Diario del día
│   ├── meal/new.tsx · meal/[id].tsx
│   ├── symptom/new.tsx · symptom/[id].tsx
│   └── settings/index.tsx · settings/notice.tsx · settings/delete-all.tsx
├── domain/                   # TypeScript puro, sin React ni almacenamiento
│   ├── time.ts               # Instantes, desfase, día local, "no futuro"
│   ├── meal.ts               # Validaciones de toma y alimentos, franjas de tipo
│   ├── symptom.ts            # Validaciones, duración, cierre automático
│   ├── day.ts                # Estado del día y reglas de "sin molestias"
│   ├── food-name.ts          # Normalización de nombres
│   └── errors.ts             # Códigos de error estables
├── storage/
│   ├── sql-driver.ts         # Interfaz SqlDriver
│   ├── expo-driver.ts        # Implementación con expo-sqlite (app)
│   ├── migrations.ts         # Migraciones versionadas
│   ├── repositories/         # meal, symptom, day, suggestion, app-state
│   ├── key-store.ts          # Clave en SecureStore (interfaz + implementación)
│   └── lifecycle.ts          # open / wipeAll
├── i18n/
│   ├── es.ts                 # Textos en castellano
│   └── index.ts              # t(clave, parámetros)
├── screens/                  # Cuerpos de pantalla que renderizan las rutas
└── components/               # Componentes reutilizables (línea de tiempo, selectores…)

test/
└── node-sqlite-driver.ts     # SqlDriver sobre node:sqlite, solo para pruebas
```

Las pruebas van junto a cada fichero (`*.test.ts(x)`), según la convención de Expo.

**Structure Decision**: un solo proyecto Expo. Capas `domain` → `storage` → `screens`/`app`;
`domain` no importa nada de React ni de Expo, para cumplir el principio VIII y poder probarlo
aislado.

## Riesgos y verificaciones

- **CMake 4.1.2**: hoy solo está en `android/local.properties`. Antes de añadir `expo-sqlite`
  (nuevo código nativo) se fijará con un config plugin local, para que no se pierda al
  regenerar `android/`.
- **Permiso de dispositivos cercanos**: comprobar que solo lo pide la compilación de
  desarrollo (`expo-dev-client`).
- **Copia de seguridad en Android 12+**: verificar el manifiesto generado (research R5).
- **Hermes**: la normalización y las fechas no dependen de `Intl` ni de `normalize`
  (research R6 y R7).

## Complexity Tracking

Sin violaciones de la constitución que justificar.
