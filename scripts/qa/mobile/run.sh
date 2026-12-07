#!/usr/bin/env bash
# Serve a built game and test real browser/OS prompts, using emulator GPS rather than JS overrides.
set -euo pipefail
platform="${1:?Provide ios or android}"
cases=(allow deny)
private_browsing=false
if [[ "${2:-}" == "private-motion" && "$platform" == "ios" ]]; then
  cases=(motion)
  private_browsing=true
elif [[ "${2:-}" == "motion" && "$platform" == "ios" ]]; then
  cases=(motion)
elif [[ -n "${2:-}" ]]; then
  echo "Usage: $0 ios [motion|private-motion] | android" >&2
  exit 2
fi
asset_prefix="${ASSET_URL_PREFIX:-}"
mkdir -p mobile-qa-output
export MAESTRO_CLI_NO_ANALYTICS=true
export MAESTRO_DRIVER_STARTUP_TIMEOUT="${MAESTRO_DRIVER_STARTUP_TIMEOUT:-90000}"
pnpm --filter @gopher/web preview --host 127.0.0.1 --port 4173 --strictPort >mobile-qa-output/site.log 2>&1 &
server=$!
cleanup() {
  if [[ "$platform" == "ios" ]]; then
    node scripts/qa/mobile/with-deadline.mjs 15 xcrun simctl io "$IOS_DEVICE" screenshot \
      mobile-qa-output/final.png || true
    node scripts/qa/mobile/with-deadline.mjs 45 xcrun simctl spawn "$IOS_DEVICE" log show \
      --last 15m --style compact \
      --predicate 'eventMessage CONTAINS[c] "memorystatus" OR eventMessage CONTAINS[c] "processDidTerminate" OR eventMessage CONTAINS[c] "WebProcessProxy::didClose" OR eventMessage CONTAINS[c] "exceeded mem limit" OR (eventMessage CONTAINS[c] "jetsam" AND eventMessage CONTAINS[c] "kill")' \
      >mobile-qa-output/ios-webkit.log 2>&1 || true
    if [[ -d "$HOME/Library/Logs/maestro/xctest_runner_logs" ]]; then
      cp -R "$HOME/Library/Logs/maestro/xctest_runner_logs" mobile-qa-output/ || true
    fi
  else
    adb exec-out screencap -p >mobile-qa-output/final.png || true
    adb logcat -d -s chromium >mobile-qa-output/chromium.log || true
  fi
  kill "$server" 2>/dev/null || true
}
trap cleanup EXIT
for (( attempt=0; attempt<60; attempt++ )); do
  if curl -fsS "http://127.0.0.1:4173${asset_prefix}/" -o /dev/null; then break; fi
  sleep 1
done
curl -fsS "http://127.0.0.1:4173${asset_prefix}/" -o /dev/null
if [[ "$platform" == "android" ]]; then
  adb reverse tcp:4173 tcp:4173
  adb emu geo fix -121.31 44.06
  adb shell pm path com.android.chrome
  device="$(adb get-serialno)"
  browser=com.android.chrome
else
  device="${IOS_DEVICE:?}"
  browser=com.apple.mobilesafari
fi
# Separate loopback origins prevent sharing site permission, localStorage, and service worker state.
report=0
for case_name in "${cases[@]}"; do
  host=127.0.0.1
  if [[ "$case_name" != "deny" ]]; then host=localhost; fi
  deadline=210
  if [[ "$case_name" == "motion" ]]; then
    # Test the site and Motion prompts, not Safari's unrelated initial OS location dialog.
    xcrun simctl privacy "$device" grant location "$browser" || true
    # Cold XCTest startup in the previous run consumed most of the original deadline.
    deadline="${NATIVE_MOTION_DEADLINE:-420}"
  fi
  node scripts/qa/mobile/with-deadline.mjs "$deadline" maestro --device "$device" test \
    -e "BROWSER_ID=$browser" -e "PLATFORM_NAME=$platform" \
    -e "PRIVATE_BROWSING=$private_browsing" -e "WARMUP_URL=http://$host:4173${asset_prefix}/street-view-lab/current-build.json" \
    -e "ROOM_URL=http://$host:4173${asset_prefix}/me/world/5/easy/QANATIVE?solo=1" \
    --test-output-dir "mobile-qa-output/$case_name" \
    --debug-output "mobile-qa-output/$case_name/debug" \
    --format JUNIT --output "mobile-qa-output/$case_name.xml" \
    "scripts/qa/mobile/$case_name.yaml" || report=1
done
exit "$report"
