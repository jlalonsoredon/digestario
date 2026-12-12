package expo.modules.barcodescanner

import android.content.Context
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.view.CameraController
import androidx.camera.view.LifecycleCameraController
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import zxingcpp.BarcodeReader

/**
 * Camera preview that reads retail barcodes on the device (contracts/scanner.md, research R3).
 * Each frame is analysed in memory and closed at once: nothing is saved or sent (FR-004, FR-005).
 * Permissions are asked by the JS screen before this view is mounted.
 */
class BarcodeScannerView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onBarcode by EventDispatcher()
  private val onError by EventDispatcher()
  private val onReady by EventDispatcher()

  // React Native does not measure native children: let Android lay out the preview, or its
  // surface is never created and the camera session cannot start.
  override val shouldUseAndroidLayout = true

  private val preview = PreviewView(context).apply {
    implementationMode = PreviewView.ImplementationMode.COMPATIBLE
  }
  private val reader = BarcodeReader().apply {
    options.formats = FORMATS.keys
    options.tryHarder = true
    // A code must come out the same on 4 scan lines of the frame, not 2: fewer misreads that
    // pass the check digit (spec 2, research R1).
    options.minLineCount = 4
    options.tryRotate = true
  }
  private var analysis: ExecutorService? = null
  private var controller: LifecycleCameraController? = null

  @Volatile private var active = false
  private var torch = false

  init {
    addView(preview, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
  }

  fun setActive(value: Boolean) {
    active = value
  }

  /** Flash on or off (spec 2, FR-035, research R10); a failure is ignored and reading goes on. */
  fun setTorch(value: Boolean) {
    torch = value
    applyTorch()
  }

  private fun applyTorch() {
    val camera = controller ?: return
    if (camera.cameraInfo?.hasFlashUnit() != true) return
    runCatching { camera.enableTorch(torch) }
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    start()
  }

  override fun onDetachedFromWindow() {
    release()
    super.onDetachedFromWindow()
  }

  private fun start() {
    if (controller != null) return
    val owner = appContext.currentActivity as? LifecycleOwner
    if (owner == null) {
      cameraUnavailable()
      return
    }
    val executor = Executors.newSingleThreadExecutor()
    try {
      val camera = LifecycleCameraController(context).apply {
        cameraSelector = CameraSelector.DEFAULT_BACK_CAMERA
        setEnabledUseCases(CameraController.IMAGE_ANALYSIS)
        imageAnalysisBackpressureStrategy = ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST
        setImageAnalysisAnalyzer(executor) { image -> image.use { if (active) analyse(it) } }
      }
      preview.controller = camera
      camera.bindToLifecycle(owner)
      camera.initializationFuture.addListener(
        {
          val ready = runCatching { camera.initializationFuture.get() }.isSuccess
          if (!ready || !camera.hasCamera(CameraSelector.DEFAULT_BACK_CAMERA)) {
            cameraUnavailable()
          } else {
            onReady(mapOf("hasFlash" to (camera.cameraInfo?.hasFlashUnit() == true)))
            applyTorch()
          }
        },
        ContextCompat.getMainExecutor(context),
      )
      controller = camera
      analysis = executor
    } catch (e: Exception) {
      executor.shutdown()
      cameraUnavailable()
    }
  }

  private fun analyse(image: androidx.camera.core.ImageProxy) {
    val found = runCatching { reader.read(image) }.getOrNull() ?: return
    val result = found.firstOrNull { it.error == null && FORMATS.containsKey(it.format) } ?: return
    val text = result.text ?: return
    val format = FORMATS[result.format] ?: return
    post { onBarcode(mapOf("text" to text, "format" to format)) }
  }

  private fun cameraUnavailable() {
    post { onError(mapOf("code" to "camera_unavailable")) }
  }

  /** Frees the camera and the analysis thread; called when the view goes away (the flash too). */
  fun release() {
    active = false
    torch = false
    controller?.let {
      it.clearImageAnalysisAnalyzer()
      it.unbind()
    }
    controller = null
    preview.controller = null
    analysis?.shutdown()
    analysis = null
  }

  private companion object {
    val FORMATS = mapOf(
      BarcodeReader.Format.EAN_13 to "EAN_13",
      BarcodeReader.Format.EAN_8 to "EAN_8",
      BarcodeReader.Format.UPC_A to "UPC_A",
      BarcodeReader.Format.UPC_E to "UPC_E",
    )
  }
}
