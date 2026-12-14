#!/bin/bash
# Gỡ 2 dịch vụ launchd và app thanh menu (không đụng dữ liệu ở ~/Library/Application Support/Xay Kenh Facebook:
# hồ sơ đăng nhập, sổ ghi, cấu hình vẫn giữ).
UIDN="$(id -u)"
for n in vn.pdl.xay-kenh-facebook vn.pdl.xay-kenh-facebook.menubar; do
  launchctl bootout "gui/$UIDN/$n" 2>/dev/null && echo "đã dừng $n"
  rm -f "$HOME/Library/LaunchAgents/$n.plist"
done
rm -rf "$HOME/Applications/Xây Kênh Facebook.app"
echo "Đã gỡ."
