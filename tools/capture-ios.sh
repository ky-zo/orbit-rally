#!/bin/bash
# Capture real menus and races using the simulator-only launch scenarios.
set -euo pipefail
cd "$(dirname "$0")/.."
device=${1:?Pass the UDID of an iPhone 17 Pro Max simulator in portrait orientation}
out=build/simulator-shots
mkdir -p "$out"
ios/prepare.sh
xcrun simctl bootstatus "$device" -b
xcodebuild -quiet -project ios/OrbitRally.xcodeproj -scheme OrbitRally -configuration Debug \
  -destination "platform=iOS Simulator,id=$device" -derivedDataPath build/simulator build
xcrun simctl install "$device" build/simulator/Build/Products/Debug-iphonesimulator/OrbitRally.app

capture_scene() {
  local scenario=$1 track=$2 delay=$3 file="$out/rally-$4.png"
  SIMCTL_CHILD_RALLY_SCENARIO="$scenario" SIMCTL_CHILD_RALLY_TRACK="$track" \
    xcrun simctl launch --terminate-running-process "$device" com.kyzo.orbitrally
  sleep "$delay"
  xcrun simctl io "$device" screenshot --mask=ignored "$file"
  if sips -g pixelHeight "$file" | grep -q 'pixelHeight: 2868'; then
    sips -r 270 "$file" >/dev/null
  fi
  sips -g pixelWidth "$file" | grep -q 'pixelWidth: 2868'
}
capture_scene practice 0 4 practice
capture_scene garage 0 4 garage
capture_scene championship 0 3 championship
capture_scene grand-prix 0 3 grand-prix
capture_scene free-drive 4 6 free-drive
capture_scene race 8 9 monaco
capture_scene race 0 9 race
echo "Review $out, then run node tools/store-art.mjs $out to refresh the listing."
