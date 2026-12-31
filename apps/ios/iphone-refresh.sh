#!/bin/bash
# Keeps Pi Roam on the iPhone signed and current, as Markup's scripts/iphone-refresh.sh does for Markup. A free team's
# signing lasts 7 days, so launchd runs this every 10 minutes and right after a push from this checkout; set it up once
# with `apps/ios/iphone-refresh.sh --install-agent`. Logs go to ~/Library/Logs/Pi Roam: iphone-refresh.log has a line
# for each run that did something, iphone-install.log the last build and install.
#
# Each run copies pushed main into a private clone, so half-finished edits never reach the phone, and builds and
# installs it when:
#   - the installed signing has under 4 days left, or
#   - pushed main changed apps/ios (other than its README).
# An install closes the app if it is open.
#
# The phone is reached over this Mac's Wi-Fi, or away from home over Tailscale through a RoamRun bridge (the one
# Markup uses, `roamrun up iPhone`). When it is out of reach and 3 or more days are left, it stays quiet and retries.
# Other failures post a Mac notification, at most once every 6 hours for the same commit.
set -uo pipefail
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
LABEL=dev.tung.piroam.iphone-refresh
STATE="${PIROAM_REFRESH_STATE:-$HOME/Library/Application Support/Pi Roam iPhone}"
CLONE="$STATE/pi-roam-plugins"
LOGS="$HOME/Library/Logs/Pi Roam"
LOG="$LOGS/iphone-refresh.log"
BUILD_LOG="$LOGS/iphone-install.log"
DEVICE=00008150-000643291EF0401C
TEAM=2SK6735C5G
RENEW_DAYS=4
RETRY=$((6 * 3600))
ROAMRUN=/opt/homebrew/bin/roamrun
PROFILES="$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles"
APP="$STATE/build/Build/Products/Debug-iphoneos/Pi Roam.app"
export PATH=/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
mkdir -p "$STATE" "$LOGS"

profile_expiry() { # profile_expiry <file.mobileprovision>: its end, in seconds since 1970
    date -j -u -f '%Y-%m-%dT%H:%M:%SZ' "$(security cms -D -i "$1" 2>/dev/null | plutil -extract ExpirationDate raw -o - -)" +%s
}

if [ "${1:-}" = --install-agent ]; then
    PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
    # A push from this checkout rewrites its origin/main ref in this folder, which wakes the job at once.
    PUSHED="$(cd "$REPO" && cd "$(git rev-parse --git-common-dir)" && pwd)/refs/remotes/origin"
    # The app installed now counts as installed, so setting this up doesn't reinstall it.
    [ -e "$STATE/commit" ] || git -C "$REPO" rev-parse origin/main > "$STATE/commit"
    built="$REPO/apps/ios/build/Build/Products/Debug-iphoneos/Pi Roam.app/embedded.mobileprovision"
    [ -e "$STATE/expiry" ] || { [ -e "$built" ] && profile_expiry "$built" > "$STATE/expiry"; }
    cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>$LABEL</string>
<key>ProgramArguments</key><array><string>/bin/bash</string><string>$REPO/apps/ios/iphone-refresh.sh</string></array>
<key>StartInterval</key><integer>600</integer>
<key>WatchPaths</key><array><string>$PUSHED</string></array>
<key>StandardOutPath</key><string>$LOG</string>
<key>StandardErrorPath</key><string>$LOG</string>
<key>ProcessType</key><string>Background</string>
</dict></plist>
EOF
    launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null
    launchctl bootstrap "gui/$(id -u)" "$PLIST" && echo "Installed $PLIST. Run now with: launchctl kickstart gui/$(id -u)/$LABEL"
    exit
fi

log() { echo "$(date '+%Y-%m-%d %H:%M:%S') $*"; }
now=$(date +%s)
expiry=$(cat "$STATE/expiry" 2>/dev/null || echo 0)
installed=$(cat "$STATE/commit" 2>/dev/null)
days_left=$(( (expiry - now) / 86400 ))
tail -n 1000 "$LOG" > "$LOG.tmp" 2>/dev/null && cat "$LOG.tmp" > "$LOG"; rm -f "$LOG.tmp"

fail() { # fail <exit code> <reason>
    local when="It stops opening in $days_left days."
    [ "$expiry" -le "$now" ] && when="It may have stopped opening already."
    if [ "$1" -eq 3 ] && [ "$days_left" -ge 3 ]; then log "Phone out of reach; $days_left days left, retrying later."; exit 0; fi
    log "FAILED: $2 $when"
    [ "$1" -ne 3 ] && echo "$head $now" > "$STATE/failed"
    if [ "$(cat "$STATE/alerted" 2>/dev/null)" != "$head $2" ] || [ $((now - $(stat -f %m "$STATE/alerted"))) -ge $RETRY ]; then
        echo "$head $2" > "$STATE/alerted"
        osascript -e 'on run {m}' -e 'display notification m with title "Pi Roam iPhone install failed"' -e 'end run' \
            "$2 $when Details are in ~/Library/Logs/Pi Roam."
    fi
    exit 1
}

head=unknown
# Pushed main from GitHub, or this checkout's copy of it when GitHub can't be reached.
{ [ -d "$CLONE/.git" ] || git clone --quiet "$REPO" "$CLONE"; } &&
    { git -C "$CLONE" fetch --quiet "$(git -C "$REPO" remote get-url origin)" main 2>/dev/null ||
      git -C "$CLONE" fetch --quiet origin refs/remotes/origin/main; } &&
    git -C "$CLONE" reset --quiet --hard FETCH_HEAD && git -C "$CLONE" clean -fdq ||
    fail 1 "Couldn't copy the latest Pi Roam code."
head=$(git -C "$CLONE" rev-parse HEAD)

if [ "$days_left" -ge "$RENEW_DAYS" ]; then
    [ "$head" = "$installed" ] && exit 0
    if [ -n "$installed" ] && changes=$(git -C "$CLONE" diff --name-only "$installed" "$head" -- apps/ios ':!apps/ios/*.md') && [ -z "$changes" ]; then
        log "No iPhone changes in ${installed:0:7}..${head:0:7}; $days_left days left."
        echo "$head" > "$STATE/commit"
        exit 0
    fi
    read -r failed_head failed_at 2>/dev/null < "$STATE/failed"
    [ "${failed_head:-}" = "$head" ] && [ $((now - failed_at)) -lt $RETRY ] && exit 0
fi

log "Installing ${head:0:7} ($days_left days left)."
install() {
    set -e
    # "info details" answers from a cache when the phone is gone; the lock state needs a live connection.
    reachable() { xcrun devicectl device info lockState --device "$DEVICE" --timeout 30 --quiet > /dev/null 2>&1; }
    if ! reachable; then
        if [ -x "$ROAMRUN" ] && "$ROAMRUN" up iPhone -d && reachable; then
            echo "Reaching the iPhone over Tailscale through RoamRun."
            trap '"$ROAMRUN" down iPhone > /dev/null 2>&1' EXIT
        else
            [ -x "$ROAMRUN" ] && "$ROAMRUN" down iPhone > /dev/null 2>&1 || true
            echo "iPhone $DEVICE is not reachable." >&2
            return 3
        fi
    fi
    # Xcode keeps using a cached profile until it ends, so drop one this close to its end to get 7 fresh days.
    for profile in "$PROFILES"/*.mobileprovision; do
        [ -e "$profile" ] || continue
        case "$(security cms -D -i "$profile" 2>/dev/null | plutil -extract Entitlements.application-identifier raw -o - -)" in
            "$TEAM.com.tungdu.pi"|"$TEAM.com.tungdu.pi.share")
                if [ $(( ($(profile_expiry "$profile") - now) / 86400 )) -lt "$RENEW_DAYS" ]; then echo "Renewing $profile"; rm -f "$profile"; fi ;;
        esac
    done
    cd "$CLONE/apps/ios"
    xcodegen -q
    xcodebuild -project PiRoam.xcodeproj -scheme PiRoam -destination "id=$DEVICE" -derivedDataPath "$STATE/build" \
        -allowProvisioningUpdates build -quiet
    xcrun devicectl device install app --device "$DEVICE" --timeout 300 "$APP"
}
(install) > "$BUILD_LOG" 2>&1
status=$?
[ $status -eq 3 ] && fail 3 "The iPhone was out of reach: not on this Mac's Wi-Fi, and not on another Wi-Fi with Tailscale on."
[ $status -ne 0 ] && fail $status "The build or install failed (exit $status)."

profile_expiry "$APP/embedded.mobileprovision" > "$STATE/expiry"
echo "$head" > "$STATE/commit"
rm -f "$STATE/failed" "$STATE/alerted"
log "Installed ${head:0:7}$(grep -q 'through RoamRun' "$BUILD_LOG" && echo ' over Tailscale'); signed for $(( ($(cat "$STATE/expiry") - now) / 86400 )) days."
