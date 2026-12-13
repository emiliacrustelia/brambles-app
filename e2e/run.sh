#!/usr/bin/env bash
# Local runner for the Maestro flows (PLAN §14.3, §6.2; threat-assessment Maestro row).
# Pins Maestro 2.13.0 and Temurin JDK 17, verifies checksums and the version, and refuses to run
# on a mismatch. It NEVER downloads anything: if a tool is missing it prints where to get it and exits.
#
# Usage:   e2e/run.sh ios|android [flow files or folders...]
# Env:     MAESTRO_HOME      unpacked Maestro folder (contains bin/maestro)
#          E2E_JAVA_HOME     JDK home
#          MAESTRO_ZIP       the downloaded zip, checksummed when present
#          E2E_DEVICE        simulator UDID or adb serial (optional, passed as --device)
# Nothing is written to shell profiles.
set -euo pipefail

MAESTRO_VERSION="2.13.0"
MAESTRO_URL="https://github.com/mobile-dev-inc/maestro/releases/download/cli-2.13.0/maestro.zip"
MAESTRO_SHA256="ccc536679ed35e3a84b7e9e5c364f2371204c291fb331fec8c00e3e496dda5ff"
JDK_URL="https://github.com/adoptium/temurin17-binaries/releases/download/jdk-17.0.21.1%2B2/OpenJDK17U-jdk_aarch64_mac_hotspot_17.0.21.1_2.tar.gz"
JDK_SHA256="2a88ccb044a8fb00957be93245da6357c11b55717511509d147cbcc5d93b2109"

MAESTRO_HOME="${MAESTRO_HOME:-$HOME/tools/e2e/maestro-2.13.0/maestro}"
E2E_JAVA_HOME="${E2E_JAVA_HOME:-$HOME/tools/e2e/jdk/jdk-17.0.21.1+2/Contents/Home}"
MAESTRO_ZIP="${MAESTRO_ZIP:-$HOME/tools/e2e/downloads/maestro-2.13.0.zip}"

# Maestro's CLI sends usage analytics to its vendor by default; this project allows no telemetry.
export MAESTRO_CLI_NO_ANALYTICS=1
export MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED=true

die() { echo "e2e/run.sh: $*" >&2; exit 1; }

missing() {
  cat >&2 <<EOF
e2e/run.sh: $1 is missing. This script never downloads. Get it yourself and verify the SHA-256:
  Maestro $MAESTRO_VERSION: $MAESTRO_URL
    sha256 $MAESTRO_SHA256   (unzip so that \$MAESTRO_HOME/bin/maestro exists)
  Java (Temurin 17.0.21.1+2, aarch64 macOS): $JDK_URL
    sha256 $JDK_SHA256       (E2E_JAVA_HOME must point at its Contents/Home)
EOF
  exit 1
}

platform="${1:-}"
case "$platform" in ios | android) shift ;; *) die "usage: e2e/run.sh ios|android [flows...]" ;; esac

[ -x "$MAESTRO_HOME/bin/maestro" ] || missing "Maestro ($MAESTRO_HOME/bin/maestro)"
[ -x "$E2E_JAVA_HOME/bin/java" ] || missing "the JDK ($E2E_JAVA_HOME/bin/java)"

if [ -f "$MAESTRO_ZIP" ]; then
  actual="$(shasum -a 256 "$MAESTRO_ZIP" | awk '{print $1}')"
  [ "$actual" = "$MAESTRO_SHA256" ] || die "checksum mismatch for $MAESTRO_ZIP (got $actual). Refusing to run."
else
  echo "e2e/run.sh: note: $MAESTRO_ZIP not found, zip checksum not re-verified; checking the version only." >&2
fi

export JAVA_HOME="$E2E_JAVA_HOME"
export PATH="$JAVA_HOME/bin:$MAESTRO_HOME/bin:$PATH"

version="$(maestro --version 2>/dev/null | tail -n 1 | tr -d '[:space:]')"
[ "$version" = "$MAESTRO_VERSION" ] || die "maestro --version printed '$version', expected exactly $MAESTRO_VERSION. Refusing to run."

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
out="e2e/artifacts/$platform-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$out"

args=(test --test-output-dir "$out")
[ -n "${E2E_DEVICE:-}" ] && args+=(--device "$E2E_DEVICE")
# Flow 7 (airplane mode) is Android only; flow 6b needs the backup fixture in the device's Downloads.
exclude=()
[ "$platform" = ios ] && exclude+=(android-only)
fixture="e2e/fixtures/mathfacts-backup.json"
if [ ! -f "$fixture" ]; then
  exclude+=(needs-fixture)
  echo "e2e/run.sh: note: $fixture not found, skipping flows tagged needs-fixture (06b restore)." >&2
elif [ "$platform" = android ]; then
  command -v adb >/dev/null 2>&1 || die "adb not found on PATH (needed to push the backup fixture)"
  adb ${E2E_DEVICE:+-s "$E2E_DEVICE"} push "$fixture" /sdcard/Download/mathfacts-backup.json >/dev/null
else
  echo "e2e/run.sh: note: the fixture is not pushed on iOS; flow 6b needs it added to the Simulator's Files by hand." >&2
fi
if [ "${#exclude[@]}" -gt 0 ]; then
  joined="$(IFS=,; echo "${exclude[*]}")"
  args+=(--exclude-tags "$joined")
fi
args+=(-e "PLATFORM=$platform")

if [ "$#" -gt 0 ]; then args+=("$@"); else args+=(e2e/flows); fi
echo "e2e/run.sh: maestro $MAESTRO_VERSION, platform $platform, output $out"
exec maestro "${args[@]}"
