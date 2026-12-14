#!/bin/bash
# Đóng gói "Xây Kênh Facebook.app" tự chứa: app Swift (arm64 + x86_64) + bộ máy Node (src, node_modules) + icon.
# Ra: dist/Xay-Kenh-Facebook-<phiên bản>.zip (và dist/Xây Kênh Facebook.app).
# Dùng: bash macos/dong-goi.sh            (phiên bản lấy từ package.json)
# Máy chạy app cần Node ≥ 20 (app tự tìm ở nvm / Homebrew / /usr/local) và Google Chrome.
set -euo pipefail
GOC="$(cd "$(dirname "$0")/.." && pwd)"
cd "$GOC"
PB="$(node -p "require('./package.json').version")"
TEN="Xây Kênh Facebook"
TEP="XayKenhFacebook"
NHAN="vn.pdl.xay-kenh-facebook.menubar"
TAM="$(mktemp -d "${TMPDIR:-/tmp}/xkfb-dong-goi.XXXXXX")"
trap 'rm -rf "$TAM"' EXIT
APP="$TAM/$TEN.app"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources/engine"

echo "• Biên dịch app $PB (arm64 + x86_64)…"
for kien_truc in arm64 x86_64; do
  swiftc -O -swift-version 5 -target "$kien_truc-apple-macos13.0" -o "$TAM/$TEP-$kien_truc" \
    macos/*.swift -framework Cocoa -framework SwiftUI 2>&1 | grep -v "^$" || true
  [ -f "$TAM/$TEP-$kien_truc" ] || { echo "Biên dịch $kien_truc lỗi"; exit 1; }
done
lipo -create "$TAM/$TEP-arm64" "$TAM/$TEP-x86_64" -output "$APP/Contents/MacOS/$TEP"

echo "• Icon…"
ICONSET="$TAM/AppIcon.iconset"; mkdir -p "$ICONSET"
for s in 16 32 128 256 512; do
  sips -z $s $s macos/AppIcon.png --out "$ICONSET/icon_${s}x${s}.png" >/dev/null
  sips -z $((s*2)) $((s*2)) macos/AppIcon.png --out "$ICONSET/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$ICONSET" -o "$APP/Contents/Resources/AppIcon.icns"

echo "• Bộ máy Node…"
cp -R src package.json package-lock.json config.example.json "$APP/Contents/Resources/engine/"
(cd "$APP/Contents/Resources/engine" && npm ci --omit=dev --ignore-scripts --no-audit --no-fund --loglevel=error >/dev/null)

cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleIdentifier</key><string>$NHAN</string>
  <key>CFBundleName</key><string>$TEN</string>
  <key>CFBundleDisplayName</key><string>$TEN</string>
  <key>CFBundleExecutable</key><string>$TEP</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>$PB</string>
  <key>CFBundleVersion</key><string>$PB</string>
  <key>CFBundleDevelopmentRegion</key><string>vi</string>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>LSUIElement</key><true/>
  <key>LSApplicationCategoryType</key><string>public.app-category.social-networking</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSHumanReadableCopyright</key><string>Tương tác Facebook dưới tên Fanpage — mã nguồn mở</string>
  <key>XKRepo</key><string>phudigital/fb-tuong-tac</string>
</dict></plist>
PLIST

echo "• Ký ad-hoc…"
codesign --force --deep --sign - "$APP" >/dev/null 2>&1

mkdir -p dist
rm -rf "dist/$TEN.app" dist/Xay-Kenh-Facebook-*.zip
ditto -c -k --keepParent "$APP" "dist/Xay-Kenh-Facebook-$PB.zip"
ditto "$APP" "dist/$TEN.app"
echo "✓ dist/Xay-Kenh-Facebook-$PB.zip ($(du -h "dist/Xay-Kenh-Facebook-$PB.zip" | cut -f1))"
