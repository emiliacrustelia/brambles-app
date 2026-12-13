// Next-launch diagnostics reader, Android (PLAN §6.13, C8 v3, A45). Local module, no network.
// - ApplicationExitInfo (Android 11+, API 30): exits newer than the last one reported, each reduced
//   to its reason number only (no trace, process name, description or timestamp leaves this file).
//   Each exit is returned once. Android 10 and older keep only the clean-exit marker.
// - Clean-exit marker: "running" while an activity is in the foreground, "clean" once it goes to
//   the background. The value left by the previous run is captured when the module is created.
// - Permission drift: requested permissions outside the A38 allowlist (names only).
// - Build provenance from the package and the meta-data the withMathFactsNative plugin writes.
// Every read is wrapped so nothing throws to JS. The module is off unless the manifest meta-data
// `mathfacts.nativeDiagnostics` is "v:true". Records are acknowledged when read (high-water mark),
// so one lost between this read and the JS write is not reported again. Changes need
// `human-reviewed`.
package expo.modules.mathfacts.diagnostics

import android.app.ActivityManager
import android.content.Context
import android.content.SharedPreferences
import android.content.pm.ApplicationInfo
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONArray
import org.json.JSONObject

private const val PREFS = "mathfacts.diagnostics"
private const val RUN_STATE = "runState"
private const val EXIT_SEEN = "exitSeenTimestamp"
private const val RUNNING = "running"
private const val CLEAN = "clean"
private const val MAX_EXITS = 16
private const val MAX_DRIFT = 50

class MathFactsDiagnosticsModule : Module() {
  private var previousRunState: String? = null
  private var previousRunStateRead = false
  // Read once in OnCreate, so lifecycle events make no binder call on the main thread.
  @Volatile private var enabled = false
  @Volatile private var devPermissions = false

  private val context: Context?
    get() = appContext.reactContext

  private fun prefs(): SharedPreferences? = context?.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  override fun definition() = ModuleDefinition {
    Name("MathFactsDiagnostics")

    OnCreate {
      safely {
        enabled = meta("mathfacts.nativeDiagnostics") == "true"
        devPermissions = meta("mathfacts.devPermissions") == "true"
        if (!enabled) return@safely
        val p = prefs() ?: return@safely
        previousRunState = p.getString(RUN_STATE, null)
        previousRunStateRead = true
        val edit = p.edit().putString(RUN_STATE, RUNNING)
        // First run with this module: exits from before it existed are not reported.
        if (!p.contains(EXIT_SEEN)) edit.putLong(EXIT_SEEN, System.currentTimeMillis())
        edit.apply()
      }
    }

    OnActivityEntersForeground {
      safely { if (enabled) prefs()?.edit()?.putString(RUN_STATE, RUNNING)?.apply() }
    }

    // Also fires when a system sheet (share, document picker) covers the activity, so a crash
    // under one of those counts as clean here; ExitInfo still reports it on Android 11+.
    OnActivityEntersBackground {
      safely { if (enabled) prefs()?.edit()?.putString(RUN_STATE, CLEAN)?.apply() }
    }

    AsyncFunction("readNextLaunch") {
      try {
        if (enabled) read() else null
      } catch (e: Throwable) {
        null
      }
    }
  }

  private inline fun safely(block: () -> Unit) {
    try {
      block()
    } catch (e: Throwable) {
      // Diagnostics never break the app.
    }
  }

  private fun metaData(): android.os.Bundle? {
    val ctx = context ?: return null
    val info = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      ctx.packageManager.getApplicationInfo(ctx.packageName, PackageManager.ApplicationInfoFlags.of(PackageManager.GET_META_DATA.toLong()))
    } else {
      @Suppress("DEPRECATION")
      ctx.packageManager.getApplicationInfo(ctx.packageName, PackageManager.GET_META_DATA)
    }
    return info.metaData
  }

  /** Meta-data values are written as "v:<value>" so Android never reads them as numbers or booleans. */
  private fun meta(key: String): String? {
    val raw = metaData()?.getString(key) ?: return null
    if (!raw.startsWith("v:")) return null
    return raw.removePrefix("v:").ifEmpty { null }
  }

  private fun read(): Map<String, Any?>? {
    val ctx = context ?: return null
    val records = mutableListOf<Map<String, Any?>>()
    exitRecord(ctx)?.let { records.add(mapOf("source" to "exitInfo", "raw" to it)) }

    val previousExitClean: Boolean? = if (previousRunStateRead && previousRunState != null) previousRunState == CLEAN else null
    previousRunStateRead = false // report the marker once per launch

    return mapOf(
      "records" to records,
      "previousExitClean" to previousExitClean,
      "permissionDrift" to permissionDrift(ctx),
      "provenance" to provenance(ctx),
    )
  }

  /** Exits since the last read, as `[{"reason":4}, ...]`, or null when there are none. */
  private fun exitRecord(ctx: Context): String? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return null
    val p = prefs() ?: return null
    val am = ctx.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager ?: return null
    val seen = p.getLong(EXIT_SEEN, 0L)
    val fresh = am.getHistoricalProcessExitReasons(ctx.packageName, 0, MAX_EXITS).filter { it.timestamp > seen }
    if (fresh.isEmpty()) return null
    p.edit().putLong(EXIT_SEEN, fresh.maxOf { it.timestamp }).apply()
    val out = JSONArray()
    for (exit in fresh) out.put(JSONObject().put("reason", exit.reason))
    return out.toString()
  }

  private fun permissionDrift(ctx: Context): List<String> {
    val devAllowed = devPermissions
    val info: PackageInfo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      ctx.packageManager.getPackageInfo(ctx.packageName, PackageManager.PackageInfoFlags.of(PackageManager.GET_PERMISSIONS.toLong()))
    } else {
      @Suppress("DEPRECATION")
      ctx.packageManager.getPackageInfo(ctx.packageName, PackageManager.GET_PERMISSIONS)
    }
    val requested = info.requestedPermissions ?: return emptyList()
    return requested.filterNotNull().filter { !allowedPermission(it, devAllowed) }.sorted().take(MAX_DRIFT)
  }

  private fun provenance(ctx: Context): Map<String, Any?> {
    val pkg: PackageInfo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      ctx.packageManager.getPackageInfo(ctx.packageName, PackageManager.PackageInfoFlags.of(0))
    } else {
      @Suppress("DEPRECATION")
      ctx.packageManager.getPackageInfo(ctx.packageName, 0)
    }
    val buildNumber = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      pkg.longVersionCode.toString()
    } else {
      @Suppress("DEPRECATION")
      pkg.versionCode.toString()
    }
    return mapOf(
      "bundleId" to ctx.packageName,
      "gitSha" to meta("mathfacts.gitSha"),
      "buildNumber" to buildNumber,
      "easBuildId" to meta("mathfacts.easBuildId"),
      "debuggable" to ((ctx.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0),
      "embeddedProvision" to false,
    )
  }

  companion object {
    private val ALWAYS = setOf("android.permission.VIBRATE")

    /** Development builds only: Metro's network access, the dev overlay, and a merged library permission. */
    private val DEV_ONLY = setOf(
      "android.permission.INTERNET",
      "android.permission.ACCESS_NETWORK_STATE",
      "android.permission.ACCESS_WIFI_STATE",
      "android.permission.SYSTEM_ALERT_WINDOW",
      "android.permission.WAKE_LOCK",
    )

    /** A38, mirroring scripts/check-permissions.mjs. */
    fun allowedPermission(name: String, devAllowed: Boolean): Boolean =
      name in ALWAYS ||
        name.endsWith(".DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION") ||
        (devAllowed && name in DEV_ONLY)
  }
}
