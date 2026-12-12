# Contrato: módulo `barcode-scanner`

Módulo local (`modules/barcode-scanner`), solo Android. La lógica de formatos, validación y
normalización vive en TypeScript (`src/domain/barcode.ts`), no en el módulo.

## Vista nativa `BarcodeScannerView`

| Prop / evento | Tipo | Contrato |
|---|---|---|
| `active` | `boolean` | `true`: analiza fotogramas. `false`: deja de analizar (la vista previa puede seguir). |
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

- Al recibir `onBarcode`: valida y normaliza con el dominio; si no es válido, lo ignora y sigue.
  Si lo es y coincide con la lectura válida anterior, pone `active = false`, vibra y devuelve el
  código normalizado; si no, lo guarda como candidato y sigue leyendo (FR-003, research R1).
- Botón "Escribir el código" siempre visible (FR-007).
- Estados de permiso: `granted` → vista; `denied`/`never_ask_again` → mensaje, "Abrir ajustes"
  y "Escribir el código" (FR-006).
