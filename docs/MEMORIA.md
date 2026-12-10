# Memoria del proyecto

Estado y decisiones de Digestario. Mantener por debajo de 100 líneas.
Actualizar al cerrar cada fase o al tomar una decisión.
**Nunca anotar datos de salud reales, claves ni datos personales.**

Reglas: ver `CLAUDE.md`. Principios: ver `.specify/memory/constitution.md`. No repetirlos aquí.

## Estado actual (2026-12-10)

- [x] `CLAUDE.md` creado.
- [x] Spec Kit inicializado (integración con Claude, scripts PowerShell).
- [x] Constitución 1.2.0.
- [x] Skills del proyecto instaladas (Spec Kit, Expo, depuración y entrevista de diseño).
- [x] Repositorio en GitHub (`origin`, rama `master`) con README.
- [x] Entorno: Expo SDK 58, TypeScript estricto, Expo Router, ESLint, Prettier y Jest
  (`npm run check` en verde).
- [ ] Instalar Android Studio y probar la compilación de desarrollo en el emulador.
- [ ] Especificación 1: registro manual de comidas y síntomas, y borrado completo.
- [ ] Plan, tareas e implementación de la especificación 1.

**Siguiente paso:** `/speckit-specify` de la especificación 1, terminando con "Incluye el
borrado completo de todos los datos". Opcional: usar antes `grill-me` para afinarla.

## Decisiones

| Fecha | Decisión | Motivo |
|---|---|---|
| 2026-12-05 | React Native + Expo, en lugar de Kotlin Multiplatform | Menor curva de aprendizaje y escáner casi listo |
| 2026-12-05 | v1 solo Android | Acotar el alcance |
| 2026-12-05 | Local-first, sin backend | Son datos de salud |
| 2026-12-05 | Spec Kit, sin ECC | Evitar flujos solapados |
| 2026-12-05 | Nombre de trabajo: Digestario | Sin coincidencias en las consultas de marcas hechas (OEPM y EUIPO); no es una garantía |
| 2026-12-05 | TDD obligatorio; no alterar pruebas para que pasen (constitución 1.1.0) | Que el código cumpla la especificación y no al revés |
| 2026-12-05 | Borrado completo en la función 1; cada función nueva lo cubre (1.2.0) | Es un principio obligatorio; no dejarlo para el final |
| 2026-12-05 | Cuidar los textos no basta para no ser producto sanitario (1.2.0) | El análisis de asociaciones puede bastar; revisar MDCG 2019-11 antes de publicar |
| 2026-12-05 | Skills de Expo: quitadas las de métricas, OTA, nube, web e iOS | `eas-observe`, `eas-update(-insights)` y `eas-simulator` envían datos o la app fuera |
| 2026-12-10 | Añadidas `systematic-debugging` y `grill-me` (+ `grilling`) | Depurar por causa raíz; afinar planes antes de especificar |
| 2026-12-10 | Paquete Android `io.github.jlalonsoredon.digestario` | Basado en el usuario de GitHub; confirmar antes de publicar |
| 2026-12-10 | Compilación de desarrollo local con Android Studio, no EAS Build | El código no sale del equipo |
| 2026-12-10 | Plantilla mínima + Expo Router; `react-dom` fijado a la versión de `react` | Pocas dependencias; Expo Router lo arrastra y sin fijarlo npm no resuelve |
| 2026-12-10 | `android.allowBackup: false` desde el inicio; ESLint `no-console` como error | Reglas 8 y de logs de CLAUDE.md |
| 2026-12-10 | No usar `supermemory`, `impeccable`, `web-design-guidelines` | Servicio externo de memoria; guías solo para web |

## Pendiente

- Confirmar el identificador del paquete Android antes de publicar.
- Licencia y visibilidad del repositorio.
- Versión mínima de Android.
- Registrar dominios.
- Condiciones de uso de BEDCA / USDA FoodData Central.
- Revisar los comandos `npx … @latest` de la skill `expo-upgrade` antes de usarla
  (marcada como riesgo crítico por Snyk).

## Problemas conocidos y soluciones

- `npm audit` avisa de vulnerabilidades moderadas en `glob`/`minimatch` dentro de las
  herramientas de Expo (no en la app). No usar `npm audit fix --force`: rebaja Expo.
- ESLint 9 figura como obsoleto, pero es la versión que exige `eslint-config-expo` 58.

- `grill-me` solo redirige a la skill `grilling`: hay que tener ambas instaladas.
