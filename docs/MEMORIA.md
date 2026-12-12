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
- [x] Compilación de desarrollo funcionando en el emulador (JDK 17, CMake 4.1.2).
- [x] Especificación 1 (`specs/001-manual-diary`): diario manual y borrado completo.
- [x] Plan y tareas de la especificación 1 (63 tareas, TDD).
- [x] Fases 1 y 2 de la spec 1 (T001-T019): base de datos cifrada verificada en el emulador
  (cabecera del fichero ilegible) y diario vacío.
- [x] Fase 3 (US1, T020-T027): anotar tomas con alimentos, raciones, tipo propuesto y
  sugerencias; verificado en el emulador (persiste tras cerrar la app).
- [x] Fase 4 (US2, T028-T034): síntomas con fin por hora o duración, en curso y cierre
  automático a las 10 h (al abrir y al volver a primer plano); verificado en el emulador.
- [x] Fase 5 (US3, T035-T038): borrado completo criptográfico (clave primero, luego fichero),
  con recuperación si se interrumpe; verificado en el emulador.
- [x] Fase 6 (US4, T039-T042): aviso inicial obligatorio (también tras un borrado) y
  consultable en ajustes. Las cuatro historias P1 están completas.
- [x] Fase 7 (US5, T043-T048): días sin molestias, tres estados del día en el diario y aviso
  al anotar un síntoma en un día marcado; verificado en el emulador.
- [x] Fase 8 (US6, T049-T056): editar y eliminar tomas y síntomas, ir a una fecha y ocultar
  sugerencias; verificado en el emulador. Todas las historias de la spec 1 completas.
- [ ] Fase 9 de la spec 1 (cierre: T057-T063).

**Siguiente paso:** fase 9 de la spec 1 (pulido y comprobaciones finales: T057-T063).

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
| 2026-12-10 | Spec 1: ración pequeña/normal/grande; sin factores, componentes ni bloqueo biométrico; borrados sin deshacer | Producto mínimo viable; lo demás va en funciones posteriores |
| 2026-12-10 | Spec 1 reescrita tras entrevista (21 preguntas): tomas con varios alimentos, sugerencias del historial, síntomas en curso con cierre automático a 10 h, borrado escribiendo "BORRAR", aviso inicial | Las decisiones de alcance son del usuario, no del asistente |
| 2026-12-10 | `grill-me` se puede usar sin invocarla; entrevistar antes de cada especificación | La primera versión de la spec 1 se escribió con decisiones no consultadas |
| 2026-12-11 | `expo-file-system` como dependencia directa | Saber si existe el fichero de la BD al recuperar un borrado; módulo oficial, sus APIs de red no se usan |
| 2026-12-10 | No usar `supermemory`, `impeccable`, `web-design-guidelines` | Servicio externo de memoria; guías solo para web |

## Pendiente

- Confirmar el identificador del paquete Android antes de publicar.
- Licencia y visibilidad del repositorio.
- Versión mínima de Android.
- Registrar dominios.
- Comprobar que el permiso de dispositivos cercanos lo pide solo la compilación de desarrollo.
- Condiciones de uso de BEDCA / USDA FoodData Central.
- Revisar los comandos `npx … @latest` de la skill `expo-upgrade` antes de usarla
  (marcada como riesgo crítico por Snyk).

## Problemas conocidos y soluciones

- Las rutas tipadas de Expo Router (`.expo/types`) solo se regeneran al arrancar Metro: tras
  crear una ruta, `npm run typecheck` falla hasta ejecutar `npx expo start` una vez.
- Jest en Windows: filtrar con `--testPathPatterns "carpeta"`; una ruta con `/` no coincide.
- `npm audit` avisa de vulnerabilidades moderadas en `glob`/`minimatch` dentro de las
  herramientas de Expo (no en la app). No usar `npm audit fix --force`: rebaja Expo.
- ESLint 9 figura como obsoleto, pero es la versión que exige `eslint-config-expo` 58.

- La compilación nativa falla en Windows con CMake 3.22.1 (rutas de más de 260 caracteres):
  usar CMake 4.1.2 (ninja 1.12). El plugin `plugins/with-android-cmake.js` escribe `cmake.dir`
  en `android/local.properties` al generar `android/` (o `ANDROID_CMAKE_DIR`). También añade
  `-DCMAKE_POLICY_VERSION_MINIMUM=3.5`, porque CMake 4 rechaza el mínimo 3.4.1 de `expo-sqlite`.
- Tras cambiar plugins en `app.json`, regenerar `android/` (`npx expo prebuild --clean`):
  `expo run:android` no lo hace si la carpeta ya existe.
- `expo run:android` falla con "unauthorized" si el emulador no ha terminado de arrancar:
  esperar a `sys.boot_completed=1`.
- Una vez (2026-12-11), tras arrancar el emulador desde una instantánea, el diario apareció
  sin aceptar el aviso después de pulsar Atrás y reabrir; no se ha reproducido en 5 intentos.
  Volver a probarlo con el emulador recién arrancado.
- En el cliente de desarrollo, la burbuja "Tools" tapa el botón "Día siguiente"; al probar
  con adb, pulsar su borde derecho (1045,110).
- `grill-me` solo redirige a la skill `grilling`: hay que tener ambas instaladas.
