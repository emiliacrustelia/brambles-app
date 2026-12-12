// Next-launch diagnostics reader, iOS (PLAN §6.13, C8 v3, A45). Local module, no network.
// - MetricKit: diagnostic payloads (crash, hang, CPU, disk-write, launch) arrive through a
//   subscriber registered on the first read, i.e. after the first render; the read waits briefly
//   for that delivery. Each payload is reduced
//   here to its diagnostic kinds and counts (no call stacks, no device or OS fields) and queued
//   in the caches directory (not backed up, A44) for the next read. Each record is returned once.
// - Clean-exit marker: "running" while the app is in the foreground, "clean" once it reaches the
//   background. The value left by the previous run is captured when the module is created.
// - Info.plist drift: keys that A38 forbids. Build provenance from the bundle and the keys the
//   withMathFactsNative config plugin writes.
// Nothing here throws to JS: every fallible call uses `try?` and falls back. The module is
// off unless Info.plist has MathFactsNativeDiagnostics = true. Changes need `human-reviewed`.
import ExpoModulesCore
import Foundation
import MetricKit

private let runStateKey = "mathfacts.diagnostics.runState"
private let running = "running"
private let clean = "clean"

public class MathFactsDiagnosticsModule: Module {
  private var previousRunState: String?
  private var previousRunStateRead = false

  private static let deliveryWait: Double = 3

  private static var enabled: Bool {
    (Bundle.main.object(forInfoDictionaryKey: "MathFactsNativeDiagnostics") as? Bool) ?? false
  }

  public func definition() -> ModuleDefinition {
    Name("MathFactsDiagnostics")

    OnCreate {
      guard Self.enabled else { return }
      let defaults = UserDefaults.standard
      self.previousRunState = defaults.string(forKey: runStateKey)
      self.previousRunStateRead = true
      defaults.set(running, forKey: runStateKey)
    }

    OnAppEntersForeground {
      guard Self.enabled else { return }
      UserDefaults.standard.set(running, forKey: runStateKey)
    }

    OnAppEntersBackground {
      guard Self.enabled else { return }
      UserDefaults.standard.set(clean, forKey: runStateKey)
    }

    // Subscribes to MetricKit (after the first render, when JS calls this), then waits up to
    // `deliveryWait` seconds off the main thread for the payloads iOS delivers right after
    // subscribing, so a crash in the previous run is reported on this launch. Anything delivered
    // later stays queued for the next read. With nothing pending (the usual case) the wait times
    // out, so this launch's marker, drift and provenance events land about 3 s after the first
    // render; play is unaffected.
    AsyncFunction("readNextLaunch") { (promise: Promise) in
      guard Self.enabled else {
        promise.resolve(nil)
        return
      }
      MetricKitStore.shared.subscribe()
      DispatchQueue.global(qos: .utility).async {
        MetricKitStore.shared.waitForDelivery(seconds: Self.deliveryWait)
        promise.resolve(self.read())
      }
    }
  }

  private func read() -> [String: Any] {
    let records: [[String: Any]] = MetricKitStore.shared.drain().map { ["source": "metricKit", "raw": $0] }

    var previousExitClean: Any = NSNull()
    if previousRunStateRead, let state = previousRunState {
      previousExitClean = state == clean
    }
    // Report the marker once per launch.
    previousRunStateRead = false

    return [
      "records": records,
      "previousExitClean": previousExitClean,
      "permissionDrift": Self.infoPlistDrift(),
      "provenance": Self.provenance(),
    ]
  }

  /// Info.plist keys outside the A38 allowlist (names only).
  private static func infoPlistDrift() -> [String] {
    guard let info = Bundle.main.infoDictionary else { return [] }
    #if DEBUG
    // The development client's local-network key; release builds strip it (check-permissions).
    let devOnly: Set<String> = ["NSLocalNetworkUsageDescription"]
    #else
    let devOnly: Set<String> = []
    #endif
    var drift: [String] = []
    for key in info.keys.sorted() where !devOnly.contains(key) {
      if key.hasPrefix("NS") && key.hasSuffix("UsageDescription") {
        drift.append(key)
      } else if key == "UIBackgroundModes" || key.hasPrefix("CADisableMinimumFrameDuration") {
        drift.append(key)
      }
    }
    return Array(drift.prefix(50))
  }

  private static func provenance() -> [String: Any] {
    let info = Bundle.main.infoDictionary ?? [:]
    func nonEmpty(_ key: String) -> Any {
      if let v = info[key] as? String, !v.isEmpty { return v }
      return NSNull()
    }
    #if DEBUG
    let debuggable = true
    #else
    let debuggable = false
    #endif
    return [
      "bundleId": Bundle.main.bundleIdentifier ?? "",
      "gitSha": nonEmpty("MathFactsGitSha"),
      "buildNumber": (info["CFBundleVersion"] as? String) ?? "",
      "easBuildId": nonEmpty("MathFactsEasBuildId"),
      "debuggable": debuggable,
      "embeddedProvision": Bundle.main.path(forResource: "embedded", ofType: "mobileprovision") != nil,
    ]
  }
}

/// Queues reduced MetricKit payloads in the caches directory until the next read.
final class MetricKitStore: NSObject, MXMetricManagerSubscriber {
  static let shared = MetricKitStore()

  private static let kinds = [
    "crashDiagnostics", "hangDiagnostics", "cpuExceptionDiagnostics",
    "diskWriteExceptionDiagnostics", "appLaunchDiagnostics",
  ]
  private static let maxQueued = 20
  private static let maxPerKind = 50

  private let lock = NSLock()
  private var subscribed = false
  private let delivered = DispatchSemaphore(value: 0)

  private var fileURL: URL? {
    FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first?
      .appendingPathComponent("mathfacts-diagnostics", isDirectory: true)
      .appendingPathComponent("metrickit.json")
  }

  func subscribe() {
    lock.lock()
    defer { lock.unlock() }
    guard !subscribed else { return }
    subscribed = true
    MXMetricManager.shared.add(self)
  }

  func didReceive(_ payloads: [MXDiagnosticPayload]) {
    let reduced = payloads.compactMap { Self.reduce($0.jsonRepresentation()) }
    guard !reduced.isEmpty else { return }
    lock.lock()
    defer { lock.unlock() }
    var queue = load()
    queue.append(contentsOf: reduced)
    save(Array(queue.suffix(Self.maxQueued)))
    delivered.signal()
  }

  /// Blocks the calling (background) thread until a delivery or the timeout.
  func waitForDelivery(seconds: Double) {
    _ = delivered.wait(timeout: .now() + seconds)
  }

  /// Returns the queued records and empties the queue.
  func drain() -> [String] {
    lock.lock()
    defer { lock.unlock() }
    let queue = load()
    if !queue.isEmpty, let url = fileURL { try? FileManager.default.removeItem(at: url) }
    return queue
  }

  /// Keeps only the diagnostic kinds and how many of each, as `{"crashDiagnostics":[{},{}]}`.
  static func reduce(_ data: Data) -> String? {
    guard let object = try? JSONSerialization.jsonObject(with: data),
          let payload = object as? [String: Any] else { return nil }
    var out: [String: Any] = [:]
    for kind in kinds {
      if let list = payload[kind] as? [Any], !list.isEmpty {
        out[kind] = Array(repeating: [String: Any](), count: min(list.count, maxPerKind))
      }
    }
    guard !out.isEmpty, let json = try? JSONSerialization.data(withJSONObject: out) else { return nil }
    return String(data: json, encoding: .utf8)
  }

  private func load() -> [String] {
    guard let url = fileURL, let data = try? Data(contentsOf: url),
          let list = try? JSONSerialization.jsonObject(with: data) as? [String] else { return [] }
    return list
  }

  private func save(_ list: [String]) {
    guard let url = fileURL else { return }
    try? FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    if let data = try? JSONSerialization.data(withJSONObject: list) {
      try? data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }
  }
}
