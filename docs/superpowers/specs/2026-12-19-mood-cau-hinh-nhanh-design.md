# Mood — bộ cấu hình nhanh dùng chung giữa các Trang (thiết kế, 2026-12-19)

Đây là phần 1 trong ba phần người dùng yêu cầu. Phần 2 và 3 chỉ ghi hướng ở cuối tài liệu, chưa thiết kế.

## Vì sao

Người dùng muốn phần mềm tự nuôi Trang, đỡ làm tay nhất. Hôm nay muốn đổi cường độ thì phải sửa từng con số ở từng
Trang: 3 Trang, mỗi Trang 2–3 nguồn, riêng nguồn nhóm có hơn 12 ô. Các con số giữa các Trang gần giống nhau nhưng
không có gì nối chúng lại, nên thêm một Trang mới hay muốn "chạy nhẹ lại vài hôm" đều là việc chép tay.

**Mood** là một gói con số đặt tên sẵn. Chọn mood cho một Trang (hoặc mọi Trang) là xong phần cường độ.
Sửa mood một lần, mọi Trang đang dùng mood đó đổi theo.

## Mục tiêu

- Đổi cường độ một Trang bằng một lần chọn: trong màn Cấu hình, trên thanh menu, hoặc bằng dòng lệnh.
- Một mood dùng chung nhiều Trang; sửa mood là sửa cho mọi Trang đang dùng.
- Vẫn chỉnh riêng được từng ô ở từng Trang; ô chỉnh riêng thắng mood và được đánh dấu.
- Lưu cấu hình của một Trang đang chạy tốt thành mood mới.
- Có sẵn 4 mood: Khởi động, Đều đặn, Tăng tốc, Nghỉ.

## Không làm trong phần này

- Gemini / Antigravity, viết bài, đăng bài (phần 2). AI tự đổi mood (phần 3).
- Mood **không** chứa giọng văn, giới thiệu, chủ đề ưu tiên, danh sách nhóm, kịch bản, quy tắc, từ né. Những thứ đó
  là cá tính của Trang, vẫn riêng từng Trang.
- Mood không chứa mốc giờ. Phần mềm đang chạy theo nhịp (tự chia đều chỉ tiêu ngày từ 06:00 đến 18:00), nên "lịch"
  của một Trang do chỉ tiêu ngày quyết định, không cần nhập giờ. Khi tắt nhịp, mốc giờ của từng nguồn dùng như cũ.
- Không có mood theo giờ hay theo thứ trong tuần.
- Không đổi module Kêu gọi tương tác chéo. Hạn của nó vốn bằng min(số cài đặt, 65% trần bình luận của Trang), nên
  tự co giãn theo trần mà mood đặt.

## Điều không được xảy ra

- Cập nhật xong, Trang chưa chọn mood bị đổi số. Trang không có mood phải chạy y như hôm nay.
- Một lệnh ghi cấu hình (app bản cũ, `dieu-khien.mjs bat/tat`, lấy đăng nhập từ Firefox) làm mất mood hay danh sách
  ô chỉnh riêng.
- Mood đẩy Trang vượt mức an toàn: mood không được đặt trần ngày cao hơn mức tối đa app đang cho nhập tay
  (40 bình luận, 100 cảm xúc, 30 lần ghé).
- Mood bị xoá hoặc gõ sai mã làm Trang ngừng chạy hay chạy bằng số 0.

## Các cách đã cân nhắc

1. **Liên kết + chỉnh riêng (chọn).** Trang ghi tên mood; bộ máy tính ra con số thật mỗi lần đọc cấu hình. Sửa mood
   lan ngay sang mọi Trang. Đổi lại: phải có danh sách "ô chỉnh riêng" cho từng Trang, và app phải hiểu con số đang
   hiện là của mood hay của Trang.
2. **Chép số một lần.** Chọn mood thì chép con số vào Trang, sau đó không còn liên hệ. Dễ làm nhất, nhưng sửa mood
   không lan sang Trang nào, tức vẫn phải áp lại từng Trang. Không đạt mục tiêu "cấu hình chung".
3. **Thanh cường độ (%).** Mỗi Trang giữ số gốc, mood chỉ là hệ số nhân 50% / 100% / 150%. Rất nhanh, nhưng không
   gói được ngưỡng điểm chọn bài, và số gốc của từng Trang vẫn phải chép tay.

Người dùng đã chọn cách 1 ("Trang liên kết với mood chứ không chép").

## Mood quản những ô nào

| Nơi | Ô |
|---|---|
| Trang | `tranNgay.binhLuan`, `tranNgay.camXuc`, `tranNgay.ghe` |
| Nguồn bảng tin | `moiLuot.{cuon,binhLuan,camXuc}`, `moiNgay.{binhLuan,camXuc}` |
| Nguồn nhóm | `moiLuot.{cuon,binhLuan,camXuc,ghe}`, `moiNgay.{binhLuan,camXuc,ghe}`, `diemToiThieu`, `diemBinhLuan` |
| Nguồn feed nhóm | `moiLuot.{cuon,binhLuan,camXuc}`, `moiNgay.{binhLuan,camXuc}`, `diemToiThieu`, `diemBinhLuan` |
| Nguồn người bình luận bài của Trang | `moiLuot.ghe`, `moiNgay.ghe` |

Mọi ô khác không thuộc mood. Một Trang có nhiều nguồn nhóm thì mọi nguồn nhóm nhận cùng khối số "nhóm" của mood.

## Dữ liệu

Trong `config.json`:

```json
{
  "mood": [
    { "ma": "deu-dan", "ten": "Đều đặn", "moTa": "Nhịp thường ngày",
      "tranNgay": { "binhLuan": 20, "camXuc": 40, "ghe": 10 },
      "nguon": {
        "bang-tin":  { "moiLuot": { "cuon": 10, "binhLuan": 3, "camXuc": 6 }, "moiNgay": { "binhLuan": 8, "camXuc": 20 } },
        "nhom":      { "moiLuot": { "cuon": 8, "binhLuan": 2, "camXuc": 5, "ghe": 2 },
                       "moiNgay": { "binhLuan": 8, "camXuc": 15, "ghe": 4 }, "diemToiThieu": 6, "diemBinhLuan": 8 },
        "nhom-feed": { "moiLuot": { "cuon": 8, "binhLuan": 3, "camXuc": 5 }, "moiNgay": { "binhLuan": 8, "camXuc": 15 },
                       "diemToiThieu": 5, "diemBinhLuan": 5 },
        "bai-minh":  { "moiLuot": { "ghe": 4 }, "moiNgay": { "ghe": 8 } }
      } }
  ],
  "trang": [
    { "ma": "fb-sooi", "mood": "deu-dan",
      "chinhRieng": ["tranNgay.binhLuan", "nguon.nhom-1420769799809927.moiNgay.binhLuan"] }
  ]
}
```

- `trang[].mood`: mã mood, hoặc không có / rỗng = Trang không dùng mood.
- `trang[].chinhRieng`: danh sách đường dẫn các ô Trang tự giữ số riêng. Đường dẫn của nguồn có dạng
  `nguon.<id nguồn>.<ô>`.
- Mood có sẵn nằm trong mã nguồn của bộ máy. Mục trong `cfg.mood` trùng `ma` với mood có sẵn thì thắng (đó là cách
  "sửa mood có sẵn"); xoá mục đó là về lại số gốc.

### Quy tắc tính con số thật

Làm một lần, ngay trong `docCauHinh()`, bằng một hàm thuần kiểm thử được. Mọi chỗ trong bộ máy cần hạn mức đều đọc
cấu hình qua hàm này; riêng `lib/don-rac.mjs` đọc thẳng tệp nhưng chỉ lấy mã Trang và `khongGheLaiTrongNgay`, không
dính tới mood. Với mỗi Trang có `mood`:

1. Tìm mood theo mã: `cfg.mood` trước, rồi tới mood có sẵn.
2. Không tìm thấy → giữ nguyên số của Trang, đánh dấu "mood không còn" để hiện cảnh báo. Không đổi gì khác.
3. Tìm thấy → với từng ô mood quản: ô có trong `chinhRieng` thì giữ số của Trang, không thì lấy số của mood.
4. Trần ngày lấy từ mood bị chặn ở 40 bình luận / 100 cảm xúc / 30 lần ghé. Ô chỉnh riêng không bị chặn thêm
   (vẫn theo giới hạn nhập tay và cảnh báo hiện có).
5. Mood thiếu khối cho một loại nguồn, hoặc thiếu một ô → ô đó giữ số của Trang.
6. Trang kiểu cũ (không có mảng `nguon`): khối "bảng tin" của mood áp vào nguồn bảng tin ngầm.

`ghiCauHinh()` vẫn đọc và ghi tệp thô, nên con số đã tính không bao giờ bị ghi ngược vào tệp bởi bộ máy.

### Số riêng của Trang luôn đi theo con số thật

Mọi thao tác ghi có dính tới mood đều ghi luôn con số thật vào các ô của những Trang bị ảnh hưởng: gắn mood, bỏ mood
(bằng lệnh hay trong app), và Lưu sau khi sửa một mood (ghi lại cho mọi Trang đang dùng mood đó). Bộ máy không cần
các số này khi mood còn (mood vẫn thắng), nhưng nhờ vậy:

- **Bỏ mood thì Trang giữ nguyên con số đang chạy**, không nhảy về số cũ từ trước khi có mood. Bỏ mood cũng xoá
  `chinhRieng` (không còn ý nghĩa).
- Mood bị xoá hay gõ sai mã (quy tắc 2) thì Trang chạy tiếp bằng đúng số đang thấy.
- Quay về bản phần mềm cũ, Trang vẫn chạy đúng số đang thấy.

Chỉ khi sửa tay `config.json` thì số riêng mới có thể lệch; khi đó mood vẫn thắng như quy tắc trên.

Đổi mood giữa ngày: hạn mức mới có hiệu lực từ lượt kế tiếp. Số đã làm hôm nay giữ nguyên; hạn mới thấp hơn số đã
làm thì nguồn tự coi là đủ.

## Bốn mood có sẵn

Con số là đề xuất của người viết thiết kế, sửa được trong app.

| | Khởi động | Đều đặn | Tăng tốc | Nghỉ |
|---|---|---|---|---|
| Dùng khi | Trang mới, hoặc vừa bị cảnh báo | Thường ngày | Đẩy theo dõi | Giữ Trang "còn sống", không bình luận, không ghé |
| Trần ngày: bình luận / cảm xúc / ghé | 8 / 20 / 5 | 20 / 40 / 10 | 40 / 60 / 15 | 0 / 10 / 0 |
| Bảng tin, mỗi lượt: cuộn / BL / CX | 8 / 1 / 3 | 10 / 3 / 6 | 12 / 3 / 8 | 8 / 0 / 3 |
| Bảng tin, mỗi ngày: BL / CX | 3 / 10 | 8 / 20 | 12 / 30 | 0 / 10 |
| Nhóm, mỗi lượt: cuộn / BL / CX / ghé | 6 / 1 / 3 / 1 | 8 / 2 / 5 / 2 | 10 / 3 / 6 / 3 | 6 / 0 / 3 / 0 |
| Nhóm, mỗi ngày: BL / CX / ghé | 3 / 8 / 2 | 8 / 15 / 4 | 25 / 30 / 8 | 0 / 5 / 0 |
| Nhóm, điểm chọn bài / điểm bình luận | 7 / 9 | 6 / 8 | 5 / 7 | 7 / 9 |
| Feed nhóm, mỗi lượt: cuộn / BL / CX | 6 / 1 / 3 | 8 / 3 / 5 | 10 / 3 / 6 | 6 / 0 / 3 |
| Feed nhóm, mỗi ngày: BL / CX | 3 / 8 | 8 / 15 | 15 / 25 | 0 / 5 |
| Feed nhóm, điểm chọn bài / điểm bình luận | 6 / 7 | 5 / 5 | 5 / 5 | 6 / 7 |
| Người bình luận bài Trang: ghé mỗi lượt / mỗi ngày | 2 / 4 | 4 / 8 | 5 / 12 | 0 / 0 |

Bảng này là chuẩn. Cột "Đều đặn" gần với mặc định hiện có của bộ máy (bảng tin, feed nhóm, người bình luận bài Trang
khớp hẳn; trần bình luận 20 thay vì 15 và nhóm mỗi ngày 8 / 15 / 4 thay vì 4 / 10 / 4 là cố ý). "Tăng tốc" bám theo
mức người dùng đang chạy thật. Mặc định của bộ máy cho Trang không dùng mood giữ nguyên, không đổi theo bảng này.

## Người dùng thấy gì

**Cấu hình → mục "Mood"** (trong cột trái, trên danh sách Trang):

```
Mood
  Khởi động    8 bình luận · 20 cảm xúc · 5 ghé / ngày     chưa Trang nào dùng
  Đều đặn      20 · 40 · 10                                 Số Ơi, Giỏi Việc Bếp
  Tăng tốc     40 · 60 · 15                                 Miền Tây Mình Thương
  Nghỉ         0 · 10 · 0                                   —
  [+ Mood mới]
```

Chọn một mood mở bảng số của nó (trần ngày + từng loại nguồn), với các nút: **Áp cho mọi Trang**, **Nhân bản**,
**Xoá** (chỉ mood tự tạo, và chỉ khi không Trang nào đang dùng), **Về số gốc** (chỉ mood có sẵn đã bị sửa).

**Cấu hình → từng Trang**, thêm một mục ở trên cùng:

```
Mood:  [ Đều đặn ▾ ]     Đang chỉnh riêng 2 ô · [Về theo mood]     [Lưu thành mood mới…]
```

- Lựa chọn đầu tiên trong danh sách là "Không dùng mood".
- Khi Trang có mood, các ô mood quản hiện con số của mood. Sửa một ô khác đi thì ô đó có nhãn "chỉnh riêng" và được
  ghi vào `chinhRieng` khi Lưu. Sửa về đúng bằng số của mood thì nhãn mất.
- "Về theo mood" xoá hết ô chỉnh riêng của Trang.
- "Lưu thành mood mới…" hỏi tên, tạo mood từ con số thật đang hiện của Trang (nguồn nhóm lấy theo nguồn nhóm đầu
  tiên), rồi gắn Trang vào mood đó. **Không con số thật nào của Trang được đổi vì thao tác này:** ô nào của Trang
  khác với mood vừa tạo (ví dụ nguồn nhóm thứ hai có số khác nhóm đầu) tự thành ô chỉnh riêng; ô chỉnh riêng cũ mà
  nay trùng số mood thì hết là chỉnh riêng.

Màn Cấu hình vốn là biểu mẫu có **Lưu / Hoàn tác**, và mood theo đúng lối đó: chọn mood cho Trang, sửa số của mood,
tạo, nhân bản, xoá mood, "Về số gốc", "Về theo mood", "Lưu thành mood mới" đều chỉ đổi biểu mẫu và có hiệu lực khi
bấm Lưu. App tự ghi tệp như hiện nay (không qua dòng lệnh), nên phần kiểm hợp lệ mood khi lưu nằm ở app. Chọn mood
trong biểu mẫu thì các ô mood quản đổi số ngay trước mắt, không cần hộp xác nhận.

**Đổi nhanh ngoài màn Cấu hình** (thanh menu, Tổng quan) có hiệu lực ngay, nên trước khi đổi hiện bảng xác nhận
chỉ gồm các dòng thay đổi, ví dụ "Bình luận mỗi ngày: 40 → 20". Đổi mood giữ nguyên các ô đang chỉnh riêng; bảng xác
nhận nói rõ ô nào được giữ. Nếu màn Cấu hình đang sửa dở, xử lý như các lệnh ghi nhanh sẵn có (Bật/Tắt Trang).

**Tổng quan:** mỗi hàng Trang có nhãn tên mood (kèm "+2 chỉnh riêng" nếu có). Trang có mood không còn tồn tại hiện
cảnh báo cam.

**Thanh menu:** trong menu con của từng Trang có "Mood ▸" để đổi nhanh; ở mức trên có "Mood cho mọi Trang ▸".

**Dòng lệnh** (thanh menu và Tổng quan dùng chính các lệnh này để đổi nhanh):

```bash
node src/dieu-khien.mjs mood                       # liệt kê mood (có sẵn kèm số gốc + tự tạo) và Trang đang dùng, dạng JSON
node src/dieu-khien.mjs mood <mã Trang> <mã mood>  # gắn mood; "khong" = bỏ mood
node src/dieu-khien.mjs mood --tat-ca <mã mood>
node src/dieu-khien.mjs mood <mã Trang> <mã mood> --xem   # chỉ in các dòng sẽ thay đổi, không ghi (cho bảng xác nhận)
```

Tạo, sửa, xoá mood không có lệnh riêng: làm trong app, hoặc sửa `config.json`.

**MCP:** công cụ `cau_hinh` và `trang_thai` trả con số thật kèm tên mood và số ô chỉnh riêng. Chưa thêm công cụ
đổi mood qua MCP (để dành cho phần 3).

**Nhật ký:** mỗi lần đổi mood của một Trang ghi một dòng `[mã] mood: Đều đặn → Tăng tốc`.

## Ràng buộc kỹ thuật

- App macOS đọc thẳng `config.json` và ghi đè các khoá nó biết, giữ khoá lạ. `mood` và `chinhRieng` phải được app
  bản mới đọc và ghi; app bản cũ lưu cấu hình cũng không làm mất chúng (đã đúng với cách ghi hiện tại).
- App cần biết con số của mood có sẵn mà không chép bảng số sang Swift: lấy từ lệnh `mood` ở trên. Phần "ô nào lấy
  của mood, ô nào của Trang" thì app phải tự tính để hiện trong biểu mẫu; quy tắc đó chỉ có một bản chuẩn là hàm
  của bộ máy, kiểm thử ở phía Node.
- Hai chỗ đang đọc số thô của Trang phải chuyển sang con số thật: dòng tiêu đề Trang trên thanh menu lấy hạn mức
  từ `moiNgay` kiểu cũ của Trang (`dieu-khien.mjs` → `camXucToiDa` / `binhLuanToiDa`, `main.swift`); và app tính hạn
  Kêu gọi chéo cùng cảnh báo "> 20 bình luận" trên số trong biểu mẫu (`CauHinh.swift`).
- Kiểm hợp lệ khi lưu mood: mã chỉ gồm chữ thường không dấu, số, gạch nối; không trùng; con số ≥ 0; trần ngày không
  quá 40 / 100 / 30. Mood sai dạng trong tệp (sửa tay) không được làm sập vòng lịch: ô sai thì bỏ qua ô đó.
- Cảnh báo sẵn có "trần bình luận > 20 khá cao" giữ nguyên, tính trên con số thật.

## Để người làm tự quyết

- Tên tệp, tên hàm, cách chia màn hình Swift.
- Cách hiện nhãn "chỉnh riêng" cạnh từng ô (chấm màu, chữ nhỏ, hay nút hoàn tác).
- Dòng nhật ký đổi mood ghi ở đâu trong luồng (lệnh `mood`, hay vòng lịch phát hiện thay đổi).
- Kiểm thử phía Node cho hàm tính con số: Trang không mood, có mood, có ô chỉnh riêng, mood mất, mood thiếu khối,
  Trang kiểu cũ, chặn trần, Kêu gọi chéo co theo trần.

## Lộ trình sau phần này (chưa thiết kế)

- **Phần 2 — Gemini viết và đăng bài.** Antigravity CLI (`agy`) trên máy chạy được một lệnh không cần cửa sổ và trả
  kết quả có cấu trúc: dùng nó mỗi sáng để tìm trend theo chủ đề từng Trang và viết bài theo giọng Trang. Gemini bản
  web chỉ dùng cho việc CLI không làm được (như tạo ảnh). Hai tuần đầu bài gửi Zalo để duyệt rồi mới đăng.
  **Còn chờ người dùng trả lời:** hiện các Trang đang đăng bài bằng gì (tay, hay công cụ hẹn giờ sẵn có) — câu trả
  lời quyết định phần 2 tự đăng qua trình duyệt hay chỉ đẩy bài vào công cụ sẵn có.
- **Phần 3 — Tự điều chỉnh.** Mỗi tuần AI xem số theo dõi và tương tác, đề xuất đổi mood hoặc chủ đề, chỉ đổi trong
  khung người dùng cho phép. Lệnh `mood` ở phần này là thứ phần 3 sẽ gọi.
