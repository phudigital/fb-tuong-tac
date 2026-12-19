# Dọn rác thông minh — thiết kế ngắn (đã duyệt 19/12/2026)

## Vì sao
Phần mềm chạy hằng ngày trên máy ổ gần đầy (còn 5,5 GB) và RAM 16 GB. Cơ chế dọn hiện có (18/12) chỉ nhìn trong thư mục
dữ liệu, nên bỏ sót chỗ rác lớn nhất:

- **Cache web của Chrome không nằm trong hồ sơ.** Hồ sơ ở `~/Library/Application Support/Xay Kenh Facebook/ho-so/<ma>`, nên
  macOS/Chrome đưa `Cache` và `Code Cache` sang `~/Library/Caches/Xay Kenh Facebook/ho-so/<ma>/Default/`. Đo 19/12: 2,6 GB cho
  3 Trang (~900 MB mỗi Trang, tích trong hơn một ngày). `donCacheHoSo` chỉ xoá được 7–8 MB cache đồ hoạ.
- Lượt chạy bị ngắt giữa chừng có thể để lại Chrome sống (≈1 GB RAM, khoá hồ sơ).
- Thư mục tạm `xkfb-*` trong `$TMPDIR` (bộ kiểm thử, cập nhật, lấy cookie Firefox) không ai dọn: 190 thư mục / 27 MB.

## Mục tiêu / không làm
- Chạy hằng ngày mà rác của phần mềm có trần, không cần người dọn tay; thấy được đã dọn gì.
- **Không bao giờ tự xoá:** cookie / đăng nhập (`ho-so/` ngoài các thư mục cache), cấu hình, trạng thái, hồ sơ của Trang đã gỡ
  khỏi cấu hình (chỉ báo), bất cứ thứ gì của hồ sơ đang có Chrome mở.
- Không đụng rác không phải của mình (`com.google.Chrome.*` trong `$TMPDIR`, cache Chrome cá nhân của người dùng).
- Không thêm tuỳ chọn cấu hình: các con số là hằng số trong mã.

## Cách làm đã chọn: chặn từ gốc + dọn theo ngân sách và sức ép ổ
1. **Trần cache từ gốc:** mở Chrome với `--disk-cache-size` = 150 MB mỗi Trang. Chrome tự bỏ phần cũ, cache vẫn ấm
   (tải nhanh, giống người dùng thật).
2. **Biết đúng chỗ:** `noiCache(ma)` trả các thư mục cache web của một Trang — trong hồ sơ và bản tương ứng dưới
   `~/Library/Caches` (tính theo đường dẫn thật của hồ sơ).
3. **Ngân sách:** mỗi thư mục cache web (`Cache`, `Code Cache`) tối đa 300 MB; vượt thì xoá cả thư mục đó (lưới an toàn
   khi trần của Chrome không ăn). Cache đồ hoạ trong hồ sơ vẫn dọn mỗi ngày như cũ.
4. **Sức ép ổ:** dịch vụ lịch kiểm ổ trống mỗi vòng (trước mỗi lượt). Dưới 5 GB → xoá sạch cache web của mọi Trang không
   đang mở Chrome, tối đa mỗi giờ một lần. Dọn xong vẫn dưới 2 GB → báo Zalo (có khoá chống lặp).
5. **Đồ mồ côi:**
   - cache dưới `~/Library/Caches/…/ho-so/<ma>` của Trang không còn trong cấu hình → xoá (cấu hình đọc được và có Trang);
   - hồ sơ `ho-so/<ma>` của Trang đã gỡ → chỉ báo kèm dung lượng;
   - tệp `*.tmp` / `*.tam` dở dang trong thư mục dữ liệu cũ hơn 1 giờ → xoá;
   - mục `xkfb-*` trong `$TMPDIR` cũ hơn 24 giờ → xoá;
   - Chrome mồ côi: tiến trình Chrome chính có `--user-data-dir=<dữ liệu>/ho-so/<ma>`, **cha đã chết (ppid = 1)** và Trang
     không có khoá đang chạy còn sống → SIGTERM đúng PID, 5 giây sau còn sống thì SIGKILL. Kiểm mỗi 10 phút.
6. **"Đang mở" chính xác hơn:** `SingletonLock` trỏ tới `máy-PID`; PID đã chết thì coi như không mở (trước đây khoá sót làm
   bỏ dọn mãi).
7. **Thấy được:** kết quả dọn có thêm `tomTat` (từng loại: trước → sau) và `canhBao`; dòng `[don-rac]` và hộp thoại
   **Dọn rác ngay** trong app hiện các dòng đó. `truoc` / `sau` nay tính cả cache Chrome.
8. **Bộ kiểm thử tự dọn:** `npm test` nạp một tệp móc ghi lại các thư mục `mkdtemp` tạo ra và xoá khi tiến trình thoát.

## Các cách đã cân nhắc
- **Chỉ sửa đường dẫn, xoá cache mỗi ngày:** đơn giản nhất, nhưng giữa hai lần dọn cache phình lại gần 1 GB mỗi Trang.
- **Xoá sạch cache sau mỗi lượt:** ổ nhẹ nhất, nhưng lượt nào cũng tải lại từ đầu — chậm, tốn mạng, kém giống người thật.
- **Trần từ gốc + ngân sách + sức ép ổ (chọn):** rác có trần ngay cả khi không ai dọn, bộ dọn chỉ là lưới an toàn.

## Để người làm tự quyết
Tên hàm, cách chia tệp, câu chữ trong nhật ký / hộp thoại. Sau khi làm xong phải đo lại trên máy thật: cache mỗi Trang sau
vài lượt có dừng quanh 150 MB không.
