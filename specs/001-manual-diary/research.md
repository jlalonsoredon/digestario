# Investigación: Diario manual (especificación 1)

Fuentes: documentación local de Expo SDK 58 (`~/.expo/agent-cli/docs`) y paquetes instalados.
Versiones según `node_modules/expo/bundledNativeModules.json`.

## R1. Almacenamiento cifrado

- **Decisión**: `expo-sqlite` ~58.0.18 con `"useSQLCipher": true` en su config plugin. La clave
  se aplica con `PRAGMA key` justo después de abrir la base de datos, y se comprueba con
  `PRAGMA cipher_version`: si no devuelve fila, la app **no abre el diario** (falla cerrada).
- **Motivo**: es el stack fijado en la constitución. La documentación advierte de que, sin
  SQLCipher en la compilación, `PRAGMA key` no tiene efecto ni da error y los datos quedarían
  sin cifrar; la comprobación evita ese fallo silencioso.
- **Alternativas descartadas**: cifrar campo a campo en JavaScript (más código propio de
  criptografía y metadatos sin cifrar); `op-sqlite` (dependencia ajena a Expo).

## R2. Clave de cifrado

- **Decisión**: clave aleatoria de 256 bits generada con `expo-crypto`
  `getRandomBytesAsync(32)`, codificada en hexadecimal y guardada con `expo-secure-store`
  (`setItemAsync`/`getItemAsync`/`deleteItemAsync`). Sin `requireAuthentication` en esta función
  (el bloqueo biométrico está fuera de alcance).
- **Motivo**: React Native 0.88 no trae `crypto.getRandomValues` global. `getRandomBytes`
  síncrono puede recurrir a `Math.random` en desarrollo; la versión asíncrona no lo indica.
- **Alternativas descartadas**: derivar la clave de una contraseña del usuario (no hay
  contraseña en esta función); polyfill de `crypto` (dependencia extra).

## R3. Transacciones

- **Decisión**: una sola conexión, con una cola interna que serializa las operaciones y
  transacciones explícitas `BEGIN IMMEDIATE … COMMIT/ROLLBACK`.
- **Motivo**: `withTransactionAsync` no es exclusiva (otras consultas pueden colarse dentro) y
  `withExclusiveTransactionAsync` abre una conexión nueva en la que no consta que se apliquen
  `PRAGMA key` ni `foreign_keys`. La cola propia da atomicidad sin esas dudas.

## R4. Borrado completo atómico

- **Decisión**: borrado criptográfico en este orden: (1) marca "borrado pendiente" en
  SecureStore; (2) cerrar la base de datos; (3) borrar la clave de SecureStore; (4) borrar el
  fichero con `deleteDatabaseAsync`; (5) quitar la marca. Al arrancar, si hay marca pendiente,
  o existe el fichero pero no la clave, se termina el borrado antes de abrir nada.
- **Motivo**: en cuanto se borra la clave, los datos son ilegibles; los pasos siguientes solo
  limpian. Cualquier interrupción acaba en "todo borrado" al reabrir, nunca a medias (FR-030).
  La aceptación del aviso y las sugerencias viven en la misma base de datos, así que también
  desaparecen (FR-029).
- **Alternativas descartadas**: `DELETE` de todas las tablas en una transacción (atómico, pero
  deja páginas libres en el fichero y no regenera la clave).

## R5. Copia de seguridad de Android

- **Decisión**: mantener `android.allowBackup: false` y el `configureAndroidBackup` por defecto
  de `expo-secure-store`. Tras la compilación, comprobar en el manifiesto generado que no hay
  reglas que reactiven la copia. Si el manifiesto incluye `dataExtractionRules`, añadir un
  config plugin local que excluya todo de `cloud-backup` y `device-transfer`.
- **Motivo**: Expo no tiene una opción de configuración para `dataExtractionRules`, y la
  documentación no confirma cómo interactúan ambas opciones en Android 12+. Se verifica sobre
  el resultado real.

## R6. Fechas y zonas horarias

- **Decisión**: cada registro guarda el instante en UTC (milisegundos), el nombre IANA de la
  zona (`expo-localization` `getCalendars()[0].timeZone`, con `'UTC'` si es nulo), el desfase en
  minutos en ese instante (`-new Date().getTimezoneOffset()`) y el día local (`YYYY-MM-DD`)
  calculado al guardar. La hora local se muestra con instante + desfase guardado.
- **Motivo**: no se pudo verificar que Hermes admita la opción `timeZone` de `Intl`. Con el
  desfase guardado, mostrar la hora local de la zona original no depende de `Intl`, y el día
  local precalculado permite consultar un día con un índice (SC-007).
- **Alternativas descartadas**: `date-fns-tz` o `Temporal` (dependencias pesadas);
  recalcular con `Intl` (sin verificar en Hermes).

## R7. Comparación de nombres de alimentos

- **Decisión**: función propia de normalización: minúsculas, espacios recortados y colapsados,
  y tildes y diéresis eliminadas con una tabla explícita (á→a, é→e, í→i, ó→o, ú→u, ü→u). La ñ se
  conserva.
- **Motivo**: no se pudo verificar `String.prototype.normalize('NFD')` en Hermes; la tabla es
  trivial, comprobable en pruebas y suficiente para el castellano.

## R8. Selectores de interfaz

- **Decisión**: `@expo/ui` ~58.1.1: `DateTimePicker` (sustituto directo del paquete de la
  comunidad, con Jetpack Compose en Android), y sus componentes nativos para el desplegable de
  tipo de toma y el selector de intensidad.
- **Motivo**: la guía de skills de Expo recomienda `@expo/ui` antes que librerías de la
  comunidad; ofrece fecha, hora, desplegables y deslizadores con un solo paquete.
- **Alternativas descartadas**: `@react-native-community/datetimepicker` 9.2.1 (solo fecha y
  hora; harían falta más paquetes para el resto).

## R9. Textos de interfaz

- **Decisión**: módulo propio `src/i18n` con un objeto de textos en castellano tipado y una
  función `t(clave, parámetros)`. Sin dependencias.
- **Motivo**: un solo idioma ahora (euskera más adelante); un módulo de 30 líneas cubre la
  necesidad. Si el euskera exige plurales complejos, se reevaluará `i18next`.

## R10. Pruebas

- **Decisión**:
  - Lógica de dominio: Jest, TypeScript puro.
  - Repositorios y migraciones: Jest contra `node:sqlite` (incluido en Node 26, sin aviso de
    experimental), detrás de la misma interfaz de acceso a SQL que usa la app con `expo-sqlite`.
  - Pantallas: `@testing-library/react-native` (dev) con repositorios en memoria.
  - Cifrado, copia de seguridad y borrado real del fichero: verificación en el emulador
    (quickstart).
- **Motivo**: `jest-expo` solo trae stubs sin base de datos real para `expo-sqlite` y
  `expo-secure-store`. Probar el SQL real en Node cubre consultas, transacciones y migraciones
  sin simular la unidad probada. SQLCipher no existe en `node:sqlite`, por eso el cifrado se
  verifica en dispositivo, como exige `CLAUDE.md`.

## Dependencias nuevas

| Paquete | Tipo | Para qué | ¿Envía datos fuera? |
|---|---|---|---|
| `expo-sqlite` | app | Base de datos cifrada (SQLCipher) | No |
| `expo-secure-store` | app | Guardar la clave en el almacén seguro de Android | No |
| `expo-crypto` | app | Generar la clave aleatoria | No |
| `expo-localization` | app | Zona horaria del dispositivo | No |
| `@expo/ui` | app | Selectores de fecha, hora, tipo e intensidad | No |
| `@testing-library/react-native` | desarrollo | Pruebas de pantallas | No (solo pruebas) |
