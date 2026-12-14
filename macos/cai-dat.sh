#!/bin/bash
# Cài "Xây Kênh Facebook.app" từ mã nguồn vào ~/Applications (người dùng thường chỉ cần tải bản .zip ở GitHub Releases).
#  1. Đóng gói (macos/dong-goi.sh)
#  2. Dời dữ liệu cũ ./data (nếu còn là thư mục thật) sang ~/Library/Application Support/Xay Kenh Facebook, để symlink lại
#  3. Thay app, mở app — app tự cài / sửa 2 dịch vụ launchd (lịch chạy nền + mở thanh menu khi đăng nhập máy).
set -euo pipefail
GOC="$(cd "$(dirname "$0")/.." && pwd)"
cd "$GOC"
TEN="Xây Kênh Facebook"
APP="$HOME/Applications/$TEN.app"
DL="$HOME/Library/Application Support/Xay Kenh Facebook"
U=$(id -u)

bash macos/dong-goi.sh

# Có lượt đang chạy thì chờ xong (tối đa 15 phút) để không cắt ngang.
for i in $(seq 1 90); do
  dang=0
  for f in "$DL"/dang-chay-*.json; do
    [ -f "$f" ] || continue
    pid=$(python3 -I -c 'import json,sys;print(json.load(open(sys.argv[1])).get("pid",0))' "$f" 2>/dev/null || echo 0)
    kill -0 "$pid" 2>/dev/null && dang=1
  done
  [ $dang = 0 ] && break
  [ $i = 1 ] && echo "• Đang có lượt chạy — chờ xong…"
  sleep 10
done

echo "• Dừng dịch vụ và app cũ…"
for n in vn.pdl.xay-kenh-facebook vn.pdl.xay-kenh-facebook.menubar; do
  launchctl bootout "gui/$U/$n" 2>/dev/null || true
done
for p in $(pgrep -f "/Contents/MacOS/(XayKenhFacebook|XayKenhMenu)$" || true); do kill "$p" 2>/dev/null || true; done
sleep 1

if [ -d data ] && [ ! -L data ]; then
  if [ -e "$DL" ]; then
    echo "Có cả ./data và \"$DL\" — tự gộp tay rồi chạy lại."; exit 1
  fi
  echo "• Dời dữ liệu ./data → $DL"
  mv data "$DL" && ln -s "$DL" data
fi
mkdir -p "$DL"

echo "• Cài app vào $APP"
mkdir -p "$HOME/Applications"
rm -rf "$APP"
ditto "dist/$TEN.app" "$APP"
xattr -dr com.apple.quarantine "$APP" 2>/dev/null || true
rm -f "$HOME/Library/LaunchAgents/vn.pdl.xay-kenh-facebook.plist" "$HOME/Library/LaunchAgents/vn.pdl.xay-kenh-facebook.menubar.plist"
open "$APP"
echo "✓ Đã cài. Dữ liệu: $DL"
