# Guía de validación: Diario manual (especificación 1)

Usa solo datos ficticios (regla 7). Los nombres de los ejemplos son inventados.

## Requisitos

- Entorno de la [puesta en marcha del README](../../README.md#puesta-en-marcha): JDK 17, SDK de
  Android, emulador y CMake 4.1.2 en `android/local.properties` (o el config plugin que lo fije).
- `npm install`.

## 1. Comprobaciones automáticas

```powershell
npm run check
```

Esperado: tipos, lint, formato y pruebas en verde. Las pruebas cubren dominio (franjas, cierre
automático, estado del día, normalización, validaciones), repositorios y migraciones contra
`node:sqlite`, el borrado criptográfico con dobles de SecureStore y las pantallas.

## 2. Compilación de desarrollo

```powershell
npm run android
```

Esperado: la app se instala en el emulador y muestra el aviso inicial.

## 3. Recorrido funcional (manual, en el emulador)

1. Aceptar el aviso → se abre el diario de hoy con estado "sin datos".
2. Crear una toma a las 08:15 → tipo propuesto "desayuno"; añadir "Café con leche" (normal) y
   "Tostada" (grande); guardar → aparece en la línea de tiempo (FR-003 a FR-007).
3. Crear otra toma y escribir "caf" → se sugiere "Café con leche" (FR-008).
4. Anotar "hinchazón", intensidad 6, sin fin → aparece "en curso"; estado del día "con
   síntomas" (FR-015, FR-022).
5. Intentar marcar hoy "sin molestias" → rechazado con explicación (FR-020).
6. Ir a ayer y marcarlo "sin molestias" → estado "sin molestias" (FR-019).
7. Cerrar la app, adelantar el reloj del emulador 11 horas y reabrir → el síntoma aparece
   cerrado y "cerrado automáticamente" (FR-016); corregir su fin → la marca desaparece (FR-017).
8. Ajustes → Borrar todos mis datos → escribir "BORRAR" → vuelve el aviso inicial; tras
   aceptarlo, el diario está vacío y "caf" no sugiere nada (FR-028, FR-029).

## 4. Cifrado (SC-004)

```powershell
adb shell run-as io.github.jlalonsoredon.digestario ls databases
```
```powershell
adb shell run-as io.github.jlalonsoredon.digestario head -c 16 files/SQLite/digestario.db
```

Esperado: el fichero existe y su cabecera **no** es `SQLite format 3` (está cifrado).

## 5. Copia de seguridad (FR-033)

Revisar `android/app/src/main/AndroidManifest.xml` generado: `android:allowBackup="false"` y
ninguna regla de copia que lo contradiga (research R5).

```powershell
adb shell bmgr backupnow io.github.jlalonsoredon.digestario
```

Esperado: la app no se incluye en la copia.

## 6. Sin red (SC-005)

Con la app abierta y recorriendo el paso 3, revisar el tráfico del proceso de la app (por
ejemplo, `adb shell dumpsys netstats detail` antes y después). Esperado: ningún tráfico propio
salvo la conexión de desarrollo con Metro, que no existe en una compilación de publicación.

## 7. Logs (FR-034)

```powershell
adb logcat -d | Select-String -Pattern "Café con leche|hinchazón"
```

Esperado: ninguna coincidencia.
