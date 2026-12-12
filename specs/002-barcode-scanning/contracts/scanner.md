# Contrato: módulo `barcode-scanner`

Módulo local (`modules/barcode-scanner`), solo Android. La lógica de formatos, validación y
normalización vive en TypeScript (`src/domain/barcode.ts`), no en el módulo.

## Vista nativa `BarcodeScannerView`

| Prop / evento | Tipo | Contrato |
|---|---|---|
| `active` | `boolean` | `true`: analiza fotogramas. `false`: deja de analizar (la vista previa puede seguir). |
| `torch` | `boolean` | Enciende o apaga el flash; un fallo se ignora (FR-035, research R10). |
| `onReady` | `{ hasFlash: boolean }` | La cámara está lista; indica si el móvil tiene flash. |
| `onBarcode` | `{ text: string; format: 'EAN_13' \| 'EAN_8' \| 'UPC_A' \| 'UPC_E' }` | Un código de los formatos admitidos. Solo esos cuatro formatos se buscan (FR-002). |
| `onError` | `{ code: 'camera_unavailable' }` | La cámara no existe, está ocupada o falla al abrir. |

Garantías:
- No guarda imágenes ni las envía; no abre conexiones (FR-004, FR-005).
- Libera la cámara al desmontarse la vista.
- No pide permisos: la pantalla los pide antes de montarla (R7).

## Envoltorio JS (`modules/barcode-scanner/index.ts`)

Exporta `BarcodeScannerView`. En las pruebas de Jest se sustituye con `jest.mock` por un
componente que permite disparar `onBarcode` y `onError`.

## Pantalla de escáner (`src/screens/scanner`)

Props: `lookup(code) → Promise<ScanOutcome>`, `onAdd(answer: ScanAnswer)`, `onCancel()`.

- Al recibir `onBarcode`: valida y normaliza con el dominio; si no es válido, lo ignora y sigue.
  Si lo es y coincide con la lectura válida anterior, pone `active = false`, vibra, llama a
  `lookup` y abre el panel; si no, lo guarda como candidato y sigue leyendo (FR-003, research
  R1). Un código escrito a mano abre el panel igual (FR-009).
- Cámara a pantalla completa con recuadro guía; arriba linterna (solo si `hasFlash`, empieza
  apagada) y "Cancelar"; "Escribir el código" abajo a los 10 s sin lectura, en el panel de no
  encontrado y desde el principio sin cámara o permiso (FR-007, FR-034, FR-035).
- Panel (`result-panel.tsx`, sobre `components/bottom-sheet.tsx`, research R9) con la variante de `ScanOutcome` y "Buscando…"
  mientras llega (FR-036, FR-037). Lectura pausada mientras está abierto; "Volver a escanear"
  u `onDismiss` lo cierran, reanudan la lectura y descartan la respuesta pendiente (FR-022,
  FR-038). "Reintentar" vuelve a llamar a `lookup` (FR-019).
- "Añadir a la toma" → `onAdd({ code, name })`; "Añadir sin nombre" → `onAdd({ code, name: null })`;
  "Cancelar" → `onCancel()` (FR-039).
- Estados de permiso: `granted` → vista; `denied`/`never_ask_again` → mensaje, "Abrir ajustes"
  y "Escribir el código" (FR-006).

## Consulta para el panel (`src/services/scan-lookup.ts`)

`ScanOutcome`:

| `kind` | Datos | Cuándo |
|---|---|---|
| `mine` | `name`, `product \| null` | Hay nombre mío para el código; sin conexión. |
| `found` | `product` | Producto guardado, o consultado y guardado ahora. |
| `not_found` | — | Open Food Facts no lo tiene. |
| `failed` | `reason: 'network' \| 'timeout' \| 'server'` | La consulta falló. |
| `disabled` | — | Consultas desactivadas o aviso rechazado, sin datos locales. |

Orden: mi nombre → producto guardado → aviso (`lookup-gate`) → consulta (FR-011, FR-017). Se
apoya en `resolve-barcode` y en los repositorios; la consulta guarda el producto.

`ScanAnswer = { code: string; name: string | null }` viaja por `scanChannel` al formulario:
con `name`, sustituye el nombre del alimento; con `null`, solo lo enlaza (FR-039).
