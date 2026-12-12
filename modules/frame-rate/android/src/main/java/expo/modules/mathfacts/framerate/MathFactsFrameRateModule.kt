// Play frame-rate request, Android 11+ (PLAN §6.9 "Refresh rate", A32, §12.4 item 2). Local module.
// During the 3-2-1 and play, ask the window for the display mode closest to 60 Hz at the current
// resolution, so a 90/120 Hz screen does not run faster than the game needs; release on pause and
// results. Older Android and screens without a 60 Hz mode keep the system's choice. There is no iOS
// side: iOS keeps its default (never CADisableMinimumFrameDuration). Never throws to JS.
// Changes need `human-reviewed`.
package expo.modules.mathfacts.framerate

import android.os.Build
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlin.math.abs

private const val TARGET_HZ = 60f
private const val TOLERANCE_HZ = 1f

class MathFactsFrameRateModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("MathFactsFrameRate")

    AsyncFunction("requestPlayRate") {
      applyRequest(request = true)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("release") {
      applyRequest(request = false)
    }.runOnQueue(Queues.MAIN)
  }

  private fun applyRequest(request: Boolean) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return
    try {
      val activity = appContext.currentActivity ?: return
      val window = activity.window ?: return
      val params = window.attributes
      if (request) {
        val display = activity.display ?: return
        val current = display.mode
        val best = display.supportedModes
          .filter { it.physicalWidth == current.physicalWidth && it.physicalHeight == current.physicalHeight }
          .minByOrNull { abs(it.refreshRate - TARGET_HZ) } ?: return
        if (abs(best.refreshRate - TARGET_HZ) > TOLERANCE_HZ) return
        if (params.preferredDisplayModeId == best.modeId) return
        params.preferredDisplayModeId = best.modeId
      } else {
        if (params.preferredDisplayModeId == 0) return
        params.preferredDisplayModeId = 0
      }
      window.attributes = params
    } catch (e: Throwable) {
      // A refused request leaves the system's choice; play is unaffected.
    }
  }
}
