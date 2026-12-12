package expo.modules.barcodescanner

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class BarcodeScannerModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BarcodeScanner")

    View(BarcodeScannerView::class) {
      Events("onBarcode", "onError")
      Prop("active") { view: BarcodeScannerView, active: Boolean -> view.setActive(active) }
      OnViewDestroys { view: BarcodeScannerView -> view.release() }
    }
  }
}
