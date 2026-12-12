package expo.modules.barcodescanner

import android.content.Context
import androidx.camera.view.PreviewView
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView
import zxingcpp.BarcodeReader

/** Placeholder for T001: proves zxing-cpp and CameraX compile. Camera wiring comes in T029. */
class BarcodeScannerView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val preview = PreviewView(context)
  private val reader = BarcodeReader().apply {
    options.formats = setOf(
      BarcodeReader.Format.EAN_13,
      BarcodeReader.Format.EAN_8,
      BarcodeReader.Format.UPC_A,
      BarcodeReader.Format.UPC_E,
    )
  }
  private var active = false

  init {
    addView(preview, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
  }

  fun setActive(value: Boolean) {
    active = value
  }

  fun release() {
    active = false
  }
}
