# Nguồn "Feed nhóm" — thiết kế ngắn (đã duyệt 17/12/2026)

## Mục đích
Trang hiện diện đều trong các nhóm đã tham gia mà không phải cấu hình từng nhóm: lướt trang tổng hợp
`https://www.facebook.com/groups/feed/` dưới danh nghĩa Trang, thả cảm xúc và bình luận.

## Đã kiểm thật (17/12, chỉ đọc, Trang Miền Tây Mình Thương)
- Trang mở được dưới danh nghĩa Trang, không bị chặn; `luotBangTin(url:null)` đọc được bài, mỗi bài có `laNhom` + `nhom` (tên nhóm).
- Ô bình luận 3 bài đầu ghi "Bình luận dưới tên <Trang>".
- Phần lớn bài là bài tương tác chéo ("xoá xanh", "ai còn thức chấm"); vài bài chỉ có ảnh đọc ra nội dung rác (`"<chữ> — <mã ngẫu nhiên>"`).

## Mục tiêu
- Loại nguồn mới `nhom-feed` trong `LOAI_NGUON`, bật riêng từng Trang, chạy theo lịch / nhịp như nguồn khác.
- Mỗi lượt: mở feed, cuộn `moiLuot.cuon` (mặc định 8), đọc bài.
- Lọc: bỏ quảng cáo, bài không phải bài nhóm, bài cũ hơn `baiToiDaNgay` (3), bài có từ né, bài đã xử lý,
  bài không có chữ thật (nội dung < 15 ký tự hoặc dạng `"… — <mã>"`); tối đa `moiNhomLuot` (2) bài mỗi nhóm.
- **Bình luận cả bài tương tác chéo** (người dùng chọn): ngữ cảnh AI `tuongTacCheo: true` (prompt chéo sẵn có),
  ngưỡng điểm thấp như worker bình luận nhóm (diemToiThieu 5, diemBinhLuan 5).
- Tên nhóm lấy theo từng bài (`b.nhom`) đưa vào ngữ cảnh AI.
- Trước khi gõ mỗi bài: đọc nhãn ô soạn (`docNhanOSoan`); không phải tên Trang → bỏ bài đó, ghi sổ
  `bo_qua` lý do "không bình luận được dưới tên Trang", **không** tạm dừng Trang.
- Hạn mức mặc định: moiLuot { cuon 8, binhLuan 3, camXuc 5 }, moiNgay { binhLuan 8, camXuc 15 }; vẫn chịu trần ngày của Trang.

## Không làm
- Không ghé trang cá nhân; không tự tham gia nhóm; không đăng bài.

## Cách làm (chọn)
Tái dùng `tuongTacBai` (nguồn bảng tin) với thêm tuỳ chọn kiểm nhãn ô soạn trước khi bình luận, thay vì viết vòng tương tác riêng —
ít mã mới, giữ đúng các chốt an toàn sẵn có (SAI_DANH_TINH, BI_CHAN, sổ ghi). Phương án viết riêng bị loại vì lặp lại logic hạn mức / sổ.

## App
Cấu hình: thêm được nguồn "Feed nhóm" (không cần link). Tổng quan / Nhật ký hiện tên nguồn "Feed nhóm".
