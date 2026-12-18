# Lịch theo nhịp + Tổng quan dạng hàng gọn — thiết kế ngắn (2026-12-18)

## Vì sao
Lịch mốc cố định (07:50 / 11:40 / 19:30) không có cơ chế bù: một lượt hỏng (0 tương tác) vẫn bị đánh dấu "đã chạy",
"Lượt kế" nhảy sang mốc sau, cả buổi sáng không làm được gì. Người dùng muốn: **06:00–18:00 phải hoàn thành kế hoạch
ngày, buổi tối chỉ để bù khi còn thiếu.** Trang Tổng quan dài, thông tin quan trọng (lượt vừa, lượt kế, nút thao tác) bị
chìm dưới bình luận gần đây.

## Cách chạy theo nhịp (mặc định bật, `lichNhip.bat:false` → quay lại mốc giờ cũ)
- Mỗi nguồn đang bật có **chỉ tiêu ngày** cho loại chính: bảng tin → cảm xúc; người bình luận bài Trang → ghé;
  feed nhóm → cảm xúc (hoặc bình luận nếu "chỉ bình luận"); nhóm → theo chế độ (tương tác / ghé / cả hai).
  Chỉ tiêu = min(moiNgay, trần Trang).
- **Kỳ vọng** lúc t = chỉ tiêu × (t − 06:00) / (17:00 − 06:00) — xong trước 18:00 một giờ để có chỗ bù.
  Nguồn **chậm** khi đã làm < kỳ vọng → được chạy. Nhiều nguồn chậm → nguồn chậm nhất (theo tỷ lệ) chạy trước.
- Sau lượt có tương tác: nguồn nghỉ 40–90 phút. Lượt **0 tương tác** (hỏng): bù sau 30–45 phút; 4 lượt rỗng liền
  → dừng nguồn đó hết hôm nay + báo Zalo một lần. Lượt bị bỏ qua (Trang đang bận, ngoài giờ…) → thử lại sau 10 phút.
- Giữa hai lượt bất kỳ (cùng tài khoản) nghỉ chung 5–10 phút. Trước 06:00 không chạy.
- **18:00 → hết giờ hoạt động:** chỉ chạy nguồn còn thiếu (chưa đủ hạn mức), nghỉ 60–120 phút giữa các lượt.
- Giữ nguyên mọi trần, hạn mức mỗi lượt, tạm dừng, khoá cùng tài khoản. Chạy tay / MCP cũng tính vào tiến độ.
- Trạng thái nhịp lưu `<DATA>/lich-nhip.json` (lượt vừa, sớm nhất được chạy lại, số lượt rỗng liền, dừng hôm nay).

## Hiển thị
- Mỗi nguồn: **lượt vừa** (giờ · cảm xúc/bình luận/ghé/lỗi hoặc lý do bỏ qua) và **lượt kế** (giờ dự kiến + lý do:
  "đang chậm 8 cảm xúc", "đúng nhịp", "bù sau lượt hỏng", "đã đủ hôm nay", "dừng hôm nay: 4 lượt rỗng").
- Trang Tổng quan (người dùng chọn kiểu "hàng gọn + mở rộng"):
  một dải trên cùng gộp chạy nền / nhịp / đăng nhập / lỗi + nút; mỗi Trang một hàng gọn: tên, trạng thái đăng nhập,
  thanh tiến độ ba loại so với nhịp, lượt vừa, lượt kế, nút Chạy ngay / Tạm dừng / Bật-tắt, nút mở chi tiết
  (nguồn + bình luận gần đây). Hàng có cảnh báo (chậm nhiều, lỗi, chưa đăng nhập) nổi màu.

## Cách đã cân nhắc
- Giữ mốc giờ + thêm thử lại sau lượt hỏng: ít sửa nhưng vẫn không bảo đảm xong kế hoạch trước 18:00. Loại.
- Chia đều số lượt cố định trong ngày: không tự bù khi lượt hỏng/thiếu. Loại.
- **Chạy theo tiến độ so với kỳ vọng (chọn):** tự bù, tự giãn khi đã đủ, không cần nhập giờ.
