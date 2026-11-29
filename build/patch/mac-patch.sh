#!/bin/bash
# ABUD OS patch for macOS: swaps Contents/Resources/app.asar of an installed ABUD, then re-signs it ad hoc
# with the same entitlements as the original build. Usage: mac-patch.sh "/Applications/ABUD OS.app" app.asar entitlements.plist
set -euo pipefail
APP="$1"; ASAR="$2"; ENT="$3"; R="$APP/Contents/Resources"; PLIST="$APP/Contents/Info.plist"
ID=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$PLIST" 2>/dev/null || true)
[ "$ID" = "id.abud.desktop" ] || { echo "Ini bukan ABUD OS ($ID)." >&2; exit 3; }
[ -f "$R/app.asar" ] || { echo "app.asar tidak ditemukan di $R." >&2; exit 4; }
TMP=$(mktemp -d); cp -f "$PLIST" "$TMP/Info.plist"; cp -f "$R/app.asar" "$TMP/app.asar"
restore() { cp -f "$TMP/app.asar" "$R/app.asar"; cp -f "$TMP/Info.plist" "$PLIST"; /usr/bin/codesign --force --deep --sign - --options runtime --entitlements "$ENT" "$APP" >/dev/null 2>&1 || true; echo "Patch gagal; versi lama dikembalikan." >&2; }
trap restore ERR
cp -f "$R/app.asar" "$R/app.asar.sebelum-patch"
cp -f "$ASAR" "$R/app.asar.new"
mv -f "$R/app.asar.new" "$R/app.asar"
# The new app.asar has a different hash; Electron only enforces this key when its integrity fuse is on.
/usr/libexec/PlistBuddy -c 'Delete :ElectronAsarIntegrity' "$PLIST" 2>/dev/null || true
/usr/bin/codesign --force --deep --sign - --options runtime --entitlements "$ENT" "$APP"
/usr/bin/codesign --verify --deep --strict "$APP"
trap - ERR
rm -rf "$TMP"
echo "OK"
