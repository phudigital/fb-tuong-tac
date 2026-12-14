# Xây Kênh Facebook (fb-tuong-tac)

App macOS giúp Fanpage tương tác như người thật: lướt bảng tin của Trang → AI chấm bài nào đáng tương tác →
thả cảm xúc (Thích / Yêu thích / Thương thương…) và bình luận **dưới tên Trang**, tự chạy theo lịch, trong giới hạn giờ
và số lượng. Có cửa sổ quản lý (tổng quan, nhật ký trực tiếp, hoạt động, cấu hình) và tự cập nhật từ GitHub Releases.

![icon](macos/AppIcon.png)

## Cài (người dùng)

1. Cần: macOS 13 trở lên, **Google Chrome**, **Node.js 20+** (vd. `brew install node` hoặc nvm).
2. Tải `Xay-Kenh-Facebook-<phiên bản>.zip` ở mục [Releases](https://github.com/phudigital/fb-tuong-tac/releases/latest),
   giải nén, kéo **Xây Kênh Facebook.app** vào thư mục Applications (hoặc `~/Applications`).
3. Lần đầu mở: chuột phải vào app → **Mở** (app ký ad-hoc, chưa công chứng với Apple).
4. Trong app, mục **Cấu hình**: nhập khoá AI (DeepSeek / OpenAI / Anthropic), sửa / thêm Trang (tên phải đúng tên hiển thị
   trên Facebook), lịch chạy, hạn mức → **Lưu**.
5. Mục **Tổng quan** → nút **⋯** của từng Trang → **Đăng nhập lại…**: một cửa sổ Chrome riêng mở ra, bạn tự đăng nhập
   Facebook, chuyển sang danh nghĩa Trang, rồi thoát cửa sổ đó (⌘Q).

App tự cài 2 dịch vụ nền (launchd): `vn.pdl.xay-kenh-facebook` chạy lịch, và mở biểu tượng thanh menu khi đăng nhập máy.

## Dùng

- **Thanh menu** (👍, ⟳ khi đang chạy, ⚠ khi cần xử lý): số cảm xúc / bình luận hôm nay, lượt kế tiếp, Chạy ngay,
  Chạy thử, Tạm dừng, Bật/Tắt khỏi lịch, Đăng nhập lại, bình luận gần đây.
- **Cửa sổ** (bấm "Mở Xây Kênh Facebook…"):
  - *Tổng quan*: tình trạng từng Trang, hạn mức hôm nay, việc cần xử lý.
  - *Nhật ký*: xem trực tiếp, lọc theo loại (bình luận / cảm xúc / lỗi / chạy thử) và theo Trang, tìm chữ.
  - *Hoạt động*: bảng mọi cảm xúc, bình luận, lỗi; bấm đúp để mở bài.
  - *Cấu hình*: sửa mọi tuỳ chọn, thử khoá AI.
  - *Cập nhật*: kiểm và cài bản mới từ GitHub (tự kiểm khi mở app và mỗi 6 giờ).

Dữ liệu (cấu hình có khoá AI, hồ sơ đăng nhập Chrome, sổ ghi, nhật ký) nằm ở
`~/Library/Application Support/Xay Kenh Facebook/` — cập nhật hay gỡ app đều không đụng tới.

## An toàn

- Trước khi gõ, kiểm ô bình luận ghi đúng "… dưới tên <Tên Trang>"; sai danh tính → dừng Trang đó 12 giờ.
- Gõ xong kiểm lại chữ trong ô; khác → xoá, không đăng.
- Câu AI viết bị loại nếu có link, số điện thoại, email, hashtag, "inbox/zalo", hoặc dài quá 200 ký tự.
- Facebook báo chặn / checkpoint / đăng xuất → tạm dừng Trang 24 giờ. Không bao giờ vượt CAPTCHA.
- Bỏ quảng cáo, bài đã thả cảm xúc, bài đã xử lý; nghỉ 40–110 giây sau mỗi bình luận; có trần mỗi lượt và mỗi ngày.
- Mỗi hồ sơ Chrome chỉ chạy một việc một lúc (khoá `dang-chay-<mã>.json`).

Tự động hoá tài khoản có thể trái điều khoản của Facebook. Hãy để hạn mức thấp và tự chịu trách nhiệm khi dùng.

## Phát triển

```bash
npm install
npm test
XKFB_DATA=./data node src/chay-mot-luot.mjs --thu fb-sooi   # chạy thử: lướt + AI chấm, không đăng gì
node src/dieu-khien.mjs trang-thai | tam-dung <ma> 24 | bo-tam-dung <ma> | bat <ma> | tat <ma> | thu-ai
bash macos/dong-goi.sh        # đóng gói → dist/Xay-Kenh-Facebook-<phiên bản>.zip
bash macos/cai-dat.sh         # đóng gói + cài vào ~/Applications (chờ lượt đang chạy xong)
bash macos/go-cai-dat.sh      # gỡ app + dịch vụ (dữ liệu giữ nguyên)
```

Không đặt `XKFB_DATA` thì dùng `./data` trong thư mục dự án.

- `src/` — bộ máy Node (Playwright + Chrome hệ thống): `lich.mjs` (lịch), `chay-mot-luot.mjs`, `dang-nhap.mjs`,
  `dieu-khien.mjs` (lệnh cho app), `lib/` (đọc bảng tin, AI chấm bài, sổ ghi, khoá chạy).
- `macos/` — app SwiftUI/AppKit: `main.swift` (thanh menu), `CuaSo.swift` (cửa sổ), `CauHinh.swift`, `Kho.swift`,
  `CapNhat.swift` (cập nhật từ GitHub), `MoiTruong.swift` (tìm Node, launchd), `cong-cu/ve-icon.swift` (vẽ icon).

### Phát hành bản mới

1. Tăng `version` trong `package.json`.
2. `bash macos/dong-goi.sh`
3. `gh release create v<phiên bản> dist/Xay-Kenh-Facebook-<phiên bản>.zip --notes "…"`

App đang chạy sẽ thấy bản mới (so `tag_name` với phiên bản app), tải zip, kiểm mã gói + phiên bản, thay app và khởi động lại.
