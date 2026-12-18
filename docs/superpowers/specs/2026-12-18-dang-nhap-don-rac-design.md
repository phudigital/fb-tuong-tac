# Trạng thái đăng nhập + dọn rác — thiết kế ngắn (đã duyệt 18/12/2026)

## A. Biết Trang nào đăng nhập được
**Vì sao:** app chỉ báo "Chưa đăng nhập" khi hồ sơ không có file Cookies; phiên hết hạn hay sai danh nghĩa Trang vẫn hiện như bình thường.

- Bản ghi `dang-nhap.json` trong thư mục dữ liệu: `{ <ma>: { ts, kq, chiTiet, tu } }`,
  kq ∈ `tot | het-phien | bi-chan | sai-trang | loi`. Ghi khi:
  - bấm **Kiểm đăng nhập** (Chrome ẩn, chỉ đọc: mở `/me`, xem có bị đẩy ra login / checkpoint, có ra đúng Trang không);
  - một lượt chạy có ≥ 1 hành động (tot, tu "lượt chạy");
  - lượt hỏng vì hết phiên / BI_CHAN / SAI_DANH_TINH;
  - lấy đăng nhập từ Firefox thành công (tot) / thất bại (không đổi bản ghi, phiên cũ được giữ).
- Tình trạng hiển thị (hàm thuần): không có Cookies → **Chưa đăng nhập** (đỏ); bản ghi gần nhất không phải tot → **Hết phiên / Bị chặn / Sai Trang / Lỗi** (cam, kèm chi tiết);
  tot trong 48 giờ → **Tốt** (xanh, kèm giờ); còn lại → **Chưa kiểm** (xám).
- App: dòng tổng "Đăng nhập: x/y Trang tốt" + nút **Kiểm đăng nhập** ở đầu Tổng quan; mỗi thẻ Trang một nhãn đăng nhập;
  khi không tốt, hiện nút "Lấy từ Firefox" / "Đăng nhập lại" ngay trên thẻ.
- Kiểm bỏ qua Trang đang chạy lượt (khoá Trang); không chờ cả tài khoản (chỉ đọc, như đăng nhập).

## B. Dọn rác
**Vì sao:** chay.log, sổ ghi, thư mục thu/ viec/ nhip/ và log dịch vụ dồn lên mãi.

| Thứ | Giữ |
|---|---|
| chay.log | 30 ngày gần nhất |
| so-ghi.jsonl | 60 ngày (luật không ghé lại 14 ngày + đếm hôm nay cần) |
| thu/, viec/, file ngày nhip/*.json | 14 ngày |
| loi/ (ảnh + dấu vết lỗi) | 7 ngày |
| *-out.log, *-err.log (gốc dữ liệu và nhip/) | 1 MB cuối |

- Tự dọn mỗi ngày một lần trong dịch vụ lịch (dấu `.don-rac.json`); nút **Dọn ngay** trong app báo dung lượng trước / sau.
- Mỗi lần dọn ghi một dòng `[don-rac]` vào nhật ký.
- Cắt file đang được ghi thêm: đọc → lọc → ghi tệp tạm → kiểm kích thước không đổi → đổi tên (đổi thì thử lại, tối đa 3 lần).
- **Không đụng:** config, ho-so (cache Chrome đã có cơ chế riêng), tam-dung.json, lich-da-chay.json, dang-nhap.json,
  firefox-tu-lay.json, thư mục tạm Playwright trong $TMPDIR (không phân biệt được của app nào; macOS tự dọn).

## C. Lỗi "bài không còn trên bảng tin" (chưa rõ gốc)
- Khi không tìm lại được bài: lưu ảnh chụp + trạng thái trang (url, vị trí cuộn, số bài đang gắn, hộp thoại đang mở) vào `loi/`; thông báo lỗi kèm tên tệp.
- Bài đầu tiên của lượt đã không tìm thấy → dừng lượt sớm (đỡ ~6 phút vô ích).
- Có dấu vết vài lượt hỏng rồi mới sửa gốc.

## Cách làm
Phần bộ máy (Node) có hàm thuần + kiểm thử; app chỉ đọc JSON từ `dieu-khien.mjs` (lệnh mới `kiem-dang-nhap`, `don-rac`).
Phương án gộp kiểm đăng nhập vào mỗi lượt chạy bị loại: tốn một lần mở Chrome thêm mỗi lượt.
