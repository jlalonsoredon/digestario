package expo.modules.barcodescanner

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class BarcodeScannerModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BarcodeScanner")

    View(BarcodeScannerView::class) {
      Events("onBarcode", "onError", "onReady")
      Prop("active") { view: BarcodeScannerView, active: Boolean -> view.setActive(active) }
      Prop("torch") { view: BarcodeScannerView, torch: Boolean -> view.setTorch(torch) }
      OnViewDestroys { view: BarcodeScannerView -> view.release() }
    }
  }
}
