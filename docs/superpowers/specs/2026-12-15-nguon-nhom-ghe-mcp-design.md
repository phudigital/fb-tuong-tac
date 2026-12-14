# Thiết kế: nhiều nguồn tương tác (nhóm, người bình luận) + máy chủ MCP

Ngày: 2026-12-15 · Phiên bản đích: 0.3.0 · Trạng thái: chờ duyệt

## 1. Mục đích

Hiện tại Xây Kênh Facebook chỉ lướt **bảng tin của Trang**. Mục tiêu là để Trang có mặt ở nhiều chỗ hơn, nơi có người
thật đang nói chuyện về chủ đề của Trang:

1. **Nhóm Trang đã tham gia** (vd. `https://www.facebook.com/groups/1420769799809927`). Mỗi nhóm chọn một chế độ:
   - *tương tác tại nhóm*: lướt bài trong nhóm, AI chấm, thả cảm xúc và bình luận dưới bài;
   - *ghé người bình luận*: lấy những người đang bình luận trong nhóm, vào trang cá nhân của họ, thả cảm xúc và bình luận
     bài gần nhất của họ;
   - *cả hai*.
2. **Người đã bình luận trên bài của Trang**: vào trang của họ, thả cảm xúc và bình luận bài gần nhất (bình luận chéo,
   trả lễ). Việc *trả lời* bình luận trên chính bài của Trang không thuộc phạm vi này (đã có công cụ khác lo).
3. **Máy chủ MCP**: phần mềm bên ngoài (Claude Code / Claude Desktop, Codex, Antigravity…) kết nối vào để xem tình trạng,
   nhật ký, hoạt động, phân tích, và thao tác giống người dùng (mở bài, chạy thử, thả cảm xúc, bình luận) qua đúng bộ máy
   này, trong các rào an toàn của nó.

Mọi thứ cấu hình được sâu, tới từng nhóm, và xem được trong app.

## 2. Mục tiêu / không làm / không được xảy ra

**Mục tiêu**
- Mỗi Trang có danh sách **nguồn**. Mỗi nguồn có lịch, hạn mức, chủ đề và giọng văn riêng (để trống thì theo Trang).
- Nguồn tự chạy theo lịch như bảng tin hiện nay; nút Chạy ngay / Chạy thử áp dụng được cho từng nguồn.
- Một **khối "ghé người"** dùng chung cho nhóm và cho bài của Trang.
- App: sửa nguồn trong mục Cấu hình; Tổng quan / Nhật ký / Hoạt động thể hiện theo nguồn; có mục MCP.
- MCP: các công cụ đọc và hành động. Hành động mặc định là chạy thử; muốn làm thật phải bật quyền trong app **và** gửi
  `xac_nhan: true`.

**Không làm**
- Không tự tham gia nhóm, không đăng bài mới vào nhóm, không nhắn tin, không kết bạn, không theo dõi người khác.
- Không trả lời bình luận trên bài của Trang.
- Không gom hồ sơ cá nhân: với người được ghé, chỉ lưu tên hiển thị, link trang, ngày ghé và câu đã đăng.

**Không được xảy ra (dù chạy "đúng")**
- Bình luận dưới tên tài khoản cá nhân thay vì dưới tên Trang (nhóm không cho Trang tham gia → phải bỏ qua, không đăng).
- Ghé lại cùng một người dồn dập (mỗi người tối đa một lần trong N ngày, tính chung mọi nguồn của Trang).
- Vượt **trần tổng mỗi ngày của Trang** vì cộng dồn nhiều nguồn.
- Phần mềm ngoài qua MCP vượt trần, bỏ qua kiểm danh tính, hoặc đăng thật khi người dùng chưa bật quyền.
- Vượt CAPTCHA / checkpoint. Gặp chặn → tạm dừng Trang như hiện nay.

## 3. Ràng buộc

- Kho GitHub **công khai**: không khoá, không đường dẫn cá nhân, không thông tin riêng trong code hay mẫu cấu hình.
- Node ≥ 20, `playwright-core` + Chrome hệ thống, hồ sơ Chrome riêng mỗi Trang; khoá `dang-chay-<ma>.json` giữ cho mỗi hồ sơ
  chỉ một việc một lúc (lịch, app, MCP đều phải đi qua khoá này).
- Giao diện Facebook tiếng Việt; bộ đọc dựa trên `aria-label` / `data-ad-rendering-role` như `src/lib/bang-tin.mjs`.
- Dữ liệu ở `XKFB_DATA` (`~/Library/Application Support/Xay Kenh Facebook`). Cấu hình cũ phải chạy tiếp được không cần sửa tay.
- App macOS 13+, SwiftUI; bộ máy nằm trong `Contents/Resources/engine`, kèm `node_modules`.

## 4. Các cách đã cân nhắc

| Cách | Ưu | Nhược |
|---|---|---|
| **A. Mở rộng bộ máy thành nhiều "nguồn"** (đã chọn) | Một lịch, một khoá, một sổ ghi, một bộ kiểm an toàn; app hiển thị gộp; MCP dùng chung mọi rào | Phải đổi cấu trúc cấu hình (có chuyển đổi tự động) |
| B. Công cụ riêng cho từng tính năng | Nhanh lúc đầu | Trùng code, nhiều lịch tranh nhau một hồ sơ Chrome, app khó gộp |
| C. Chỉ làm MCP, để AI ngoài tự đi nhóm theo skill | Rẻ nhất | Không tự chạy theo lịch, cần AI agent đang mở, tốn lượt |

Người dùng chọn **A** (15/12/2026).

## 5. Thiết kế

### 5.1 Cấu hình

Thêm `trang[].nguon[]` và `trang[].tranNgay`. Các trường cũ của Trang (`lich`, `moiLuot`, `moiNgay`, `chuDeUuTien`,
`giongVan`) vẫn đọc được: nếu Trang không có `nguon`, bộ máy coi như có một nguồn `bang-tin` lấy từ các trường đó
(không ghi đè tệp). App khi lưu lần đầu sẽ ghi dạng mới.

```jsonc
{
  "ma": "fb-sooi", "ten": "Số Ơi", "bat": true,
  "gioiThieu": "…", "giongVan": "…", "chuDeUuTien": ["…"],
  "tranNgay": { "binhLuan": 15, "camXuc": 40, "ghe": 10 },      // trần tổng mọi nguồn trong ngày
  "khongGheLaiTrongNgay": 14,                                    // một người chỉ được ghé 1 lần / 14 ngày
  "nguon": [
    { "id": "bang-tin", "loai": "bang-tin", "bat": true,
      "lich": ["08:40", "12:20", "20:10"],
      "moiLuot": { "cuon": 10, "binhLuan": 3, "camXuc": 6 },
      "moiNgay": { "binhLuan": 8, "camXuc": 20 } },

    { "id": "nhom-1420769799809927", "loai": "nhom", "bat": true,
      "url": "https://www.facebook.com/groups/1420769799809927",
      "ten": "(tự điền khi chạy lần đầu)",
      "cheDo": "ca-hai",                       // "tuong-tac" | "ghe" | "ca-hai"
      "lich": ["10:15", "16:30"],              // để trống = không tự chạy (chỉ chạy tay / MCP)
      "sapXep": "moi",                         // "moi" (bài mới nhất) | "noi-bat" (mặc định của nhóm)
      "moiLuot": { "cuon": 8, "binhLuan": 2, "camXuc": 5, "ghe": 2 },
      "moiNgay": { "binhLuan": 4, "camXuc": 10, "ghe": 4 },
      "diemToiThieu": 6,                       // AI chấm ≥ mức này mới tương tác
      "diemBinhLuan": 8,                       // ≥ mức này mới được bình luận (dưới mức chỉ thả cảm xúc)
      "chuDeUuTien": [], "giongVan": "",       // trống = theo Trang
      "tuNe": ["bán", "inbox", "ib"],          // bài / người có từ này thì bỏ
      "baiToiDaNgay": 3,                       // bỏ bài cũ hơn 3 ngày
      "gheTuBai": { "soBai": 4, "nguoiMoiBai": 5 } },  // chế độ ghé: lấy người bình luận ở 4 bài nhiều bình luận nhất

    { "id": "bai-minh", "loai": "bai-minh", "bat": true,
      "lich": ["21:00"],
      "soBai": 10,                             // quét bình luận của 10 bài gần nhất của Trang
      "moiLuot": { "ghe": 4 }, "moiNgay": { "ghe": 8 },
      "chiNguoiTrongNgay": 7 }                 // chỉ người bình luận trong 7 ngày qua
  ]
}
```

Quy tắc:
- `id` duy nhất trong Trang, dạng `^[a-z0-9-]+$`; nhóm mặc định là `nhom-<số nhóm>`.
- Hạn mức thực tế mỗi lượt = min(`moiLuot`, `moiNgay` của nguồn − đã làm hôm nay ở nguồn đó, `tranNgay` của Trang − đã làm hôm nay ở mọi nguồn).
- **Ghé tính hạn mức thế nào** (quyết định của người làm thiết kế): mỗi người ghé tốn 1 `ghe` của nguồn và tối đa
  1 cảm xúc + 1 bình luận. Cảm xúc / bình luận khi ghé **chỉ** tính vào `ghe` của nguồn và vào `tranNgay` của Trang,
  không trừ vào `binhLuan` / `camXuc` của nguồn — nên ở chế độ `ca-hai`, phần tương tác tại nhóm dùng hết hạn mức bình
  luận vẫn không chặn phần ghé. `tranNgay.binhLuan` là trần cuối cùng cho mọi bình luận của Trang.
- Mặc định an toàn khi thiếu trường (bộ máy và app dùng cùng giá trị): như ví dụ trên.
- Kiểm hợp lệ (app + bộ máy): url nhóm đúng dạng `facebook.com/groups/<số hoặc tên>`; mốc giờ `HH:MM`; số ≥ 0;
  cảnh báo khi tổng `moiNgay.binhLuan` các nguồn > `tranNgay.binhLuan`, hoặc `tranNgay.binhLuan` > 20.

### 5.2 Sổ ghi (`so-ghi.jsonl`)

Mỗi dòng thêm trường `nguon` (id nguồn; `mcp` cho việc làm qua MCP; dòng cũ không có = `bang-tin`).
Loại mới: `ghe` — đã ghé một người. Trường: `khoa` = link trang người đó đã chuẩn hoá (bỏ query trừ `id` của
`profile.php`), `tacGia` = tên, `link` = bài của họ đã tương tác, `camXuc`, `noiDung` (câu đã đăng hoặc null), `tu` =
từ đâu biết người này (link bài nhóm / bài của Trang).
- Thả cảm xúc / bình luận khi ghé vẫn ghi dòng `cam_xuc` / `binh_luan` như cũ (để đếm hạn mức và chống trùng bài), kèm
  `nguon` và `ghe: true`.
- Hàm mới: `daGhe(ma, khoaNguoi, soNgay)`, `demHomNay(ma, loai, {nguon})` (lọc theo nguồn, bỏ trống = mọi nguồn).

Sổ "đã ghé" dùng chung với skill bình luận chéo (người dùng chọn **dùng chung**, 15/12/2026). Tuỳ chọn, tắt khi trống:

```jsonc
"soGheNgoai": { "script": "<đường dẫn engagement_log.py>", "log": "<đường dẫn engagement-log.md>" }
```

Đường dẫn chỉ nằm trong cấu hình của người dùng (`XKFB_DATA/config.json`), không ở code hay `config.example.json`.
Cách nói chuyện với script (giao diện hiện có của nó, không sửa script):
- **Kiểm** trước khi ghé, một lần cho cả danh sách:
  `python3 -I <script> check --log <log> --profile <url1> <url2> …` → mỗi người một dòng
  `PROFILE <url>: ĐÃ GHÉ <YYYY-MM-DD HH:MM> …` / `PROFILE <url>: ĐÃ BỎ QUA (…)` / `PROFILE <url>: CHƯA GHÉ`.
  Bỏ người nếu `ĐÃ BỎ QUA`, hoặc `ĐÃ GHÉ` trong vòng `khongGheLaiTrongNgay` ngày. Sổ đó không tách theo Trang, nên một
  người đã được **bất kỳ** Trang nào ghé cũng bị bỏ (chặt hơn, an toàn hơn).
- **Ghi** ngay sau mỗi lần ghé thành công:
  `python3 -I <script> add --log <log> --loai GHE --trang "<tên Trang>" --nguoi "<tên>" --profile <url> --cam-xuc <cảm xúc>
  --bai "<link hoặc 80 ký tự đầu bài>" --noi-dung "<câu đã đăng>"` (không có câu thì bỏ `--noi-dung`).
  Bỏ qua có chủ ý (trang khoá, trang bán hàng) ghi `--loai BOQUA --ghi-chu "<lý do>"`.
- Gọi bằng `execFile` (không qua shell), hết giờ sau 20 giây.
- **Lệnh kiểm lỗi / hết giờ → không ghé ai trong lượt đó** (ghi nhật ký cảnh báo, app hiện việc cần xử lý), vì không
  chắc tránh được trùng. Lệnh ghi lỗi → vẫn giữ dòng `ghe` trong `so-ghi.jsonl`, ghi cảnh báo, lượt sau thử ghi bù
  (hàng đợi `XKFB_DATA/so-ghe-cho-ghi.jsonl`).
- Chuẩn hoá link người trong app giống `norm_profile` của script: `profile.php?id=<số>` giữ id; còn lại bỏ `?…`/`#…`, bỏ
  `/` cuối, đổi `m.`/`web.` thành `www.`.
- App: mục Cấu hình → Chung có ô chọn hai tệp này và nút "Kiểm thử" (chạy `check` với một link giả).

### 5.3 Bộ máy

Tách `src/luot.mjs` thành:
- `src/lib/phien.mjs` — mở / đóng trình duyệt, giữ / nhả khoá, kiểm giờ hoạt động, tạm dừng, tính hạn mức (5.1),
  xử lý `BI_CHAN` / `SAI_DANH_TINH` (tạm dừng + báo Zalo) — phần dùng chung hiện đang nằm trong `chayLuot`.
- `src/nguon/bang-tin.mjs` — đúng hành vi hiện tại.
- `src/nguon/nhom.mjs`:
  1. Mở url nhóm (thêm `?sorting_setting=CHRONOLOGICAL` khi `sapXep: "moi"`), kiểm bị chặn, đọc tên nhóm (lưu vào cấu
     hình nếu `ten` trống — ghi qua cùng hàm ghi an toàn của `dieu-khien.mjs`).
  2. **Kiểm Trang dùng được nhóm**: nếu trang nhóm hiện nút "Tham gia nhóm" hoặc không có ô "Viết bình luận…" dưới tên
     Trang ở bài đầu tiên → ghi `loi` với `ghiChu: "TRANG_CHUA_VAO_NHOM"`, bỏ nguồn trong lượt này, **không** tạm dừng
     Trang. App hiện cảnh báo ở nguồn đó.
  3. Chế độ tương tác: dùng lại `luotBangTin` (nhận url) + `locBai` + `chamBai` (prompt thêm tên nhóm, chủ đề / giọng của
     nguồn, `diemToiThieu`, `diemBinhLuan`, `tuNe`, bỏ bài cũ hơn `baiToiDaNgay`) + `thaCamXuc` + `binhLuan` (đã có kiểm
     "dưới tên <Trang>").
  4. Chế độ ghé: chọn `gheTuBai.soBai` bài nhiều bình luận nhất trong số bài đã đọc, mở từng bài (hộp thoại), đọc người
     bình luận (tên + link trang), bỏ: chính Trang, quản trị viên/tác giả bài của nhóm, người đã ghé trong
     `khongGheLaiTrongNgay`, người có tên/bình luận chứa `tuNe`; lấy tối đa `nguoiMoiBai` mỗi bài → đưa danh sách cho khối ghé.
  5. `ca-hai`: tương tác trước, ghé sau, trong cùng một phiên trình duyệt.
- `src/nguon/bai-minh.mjs`: mở trang của Trang (url lấy từ cấu hình `trang[].url`, nếu trống thì lấy từ trang cá nhân của
  phiên đăng nhập), đọc `soBai` bài gần nhất, mở bình luận từng bài, lấy người bình luận trong `chiNguoiTrongNgay` ngày
  (bỏ chính Trang) → khối ghé. Chỉ dùng trình duyệt; không phụ thuộc API hay công cụ bên ngoài.
- `src/lib/ghe.mjs` — **khối ghé người** (dùng chung):
  1. Với từng người (theo thứ tự ngẫu nhiên, tối đa hạn mức `ghe`): `daGhe` (+ sổ ngoài nếu có) → bỏ nếu đã ghé.
  2. Mở link trang người đó; nếu là trang khoá / không có bài công khai / là Trang bán hàng (AI xét) → ghi `bo_qua`.
  3. Đọc 3 bài đầu (dùng lại bộ đọc bài, sửa để chạy được trên trang cá nhân), bỏ bài ghim cũ, bài chia sẻ lại không có chữ,
     bài cũ hơn 30 ngày.
  4. AI (prompt "ghé người", cho biết người này đã bình luận gì ở đâu) chọn **một** bài, cảm xúc, và câu bình luận (hoặc
     null). Kiểm câu bằng `kiemCau` như hiện nay.
  5. Thả cảm xúc; nếu có câu và còn hạn mức bình luận → `binhLuan` (kiểm danh tính, kiểm chữ). Ghi `ghe` + `cam_xuc` / `binh_luan`.
  6. Nghỉ 60–150 giây giữa hai người.
- `src/lich.mjs`: lặp Trang → nguồn đang bật → mốc trong `lich`; khoá trùng mốc theo `<ngày>|<ma>|<nguon>|<HH:MM>`.
  Mỗi lượt một nguồn; các nguồn của cùng một Trang chạy lần lượt (khoá). Lệch ngẫu nhiên 0–12 phút như cũ.
- `src/chay-mot-luot.mjs`: thêm `--nguon <id>` (mặc định: mọi nguồn đang bật của Trang, lần lượt).
- `src/dieu-khien.mjs trang-thai`: mỗi Trang thêm `nguon[]` với số làm hôm nay, lượt kế tiếp, lỗi gần nhất (gồm
  `TRANG_CHUA_VAO_NHOM`), và `tranNgay` đã dùng.

### 5.4 Máy chủ MCP

`src/mcp.mjs`, chạy kiểu stdio, thư viện `@modelcontextprotocol/sdk` (thêm vào `dependencies`, đóng gói kèm app).
Lệnh chạy: `node "<app>/Contents/Resources/engine/src/mcp.mjs"` với env `XKFB_DATA`.

Công cụ đọc (luôn có):
| Tên | Vào | Ra |
|---|---|---|
| `trang_thai` | — | như `dieu-khien trang-thai` |
| `nhat_ky` | `so_dong` (≤ 500), `trang?`, `loai?` (binh_luan / cam_xuc / loi / thu / he_thong), `tim?` | các dòng nhật ký |
| `hoat_dong` | `trang?`, `nguon?`, `loai?`, `tu_ngay?`, `gioi_han` (≤ 500) | dòng sổ ghi |
| `cau_hinh` | — | cấu hình, **khoá AI che** (`sk-…abcd`) |
| `xem_trang_web` | `trang` (mã), `url` (chỉ `facebook.com`), `chup_anh?` | chữ các bài đọc được + ảnh chụp (image content) — mở bằng hồ sơ Chrome của Trang, cần khoá |

Công cụ hành động (đánh dấu `destructiveHint`):
| Tên | Vào | Ghi chú |
|---|---|---|
| `chay_luot` | `trang`, `nguon?`, `thu` (mặc định true), `xac_nhan` | như Chạy ngay / Chạy thử; chạy nền, trả ngay `ma_viec` |
| `ket_qua_viec` | `ma_viec` | đang chạy / xong + tóm tắt (số cảm xúc, bình luận, ghé, lỗi, câu dự kiến khi chạy thử) |
| `tha_cam_xuc` | `trang`, `url_bai`, `cam_xuc`, `xac_nhan` | |
| `binh_luan` | `trang`, `url_bai`, `cau`, `xac_nhan` | qua `kiemCau` + kiểm danh tính + kiểm chữ |
| `ghe_nguoi` | `trang`, `url_nguoi`, `xac_nhan` | dùng khối ghé, AI chọn bài + câu (trả lại câu khi `xac_nhan` false) |
| `tam_dung` | `trang`, `gio` | chỉ tạm dừng (hướng an toàn); **không có** `bo_tam_dung` qua MCP |

Rào an toàn MCP:
- `chay_luot` thật cũng cần `xac_nhan: true` + quyền "làm thật" như các hành động khác. Việc nó làm tính vào hạn mức của
  **chính nguồn được chạy** (như bấm Chạy ngay), không tính vào hạn mức `mcp`; nhật ký ghi `[ma][mcp→<nguồn>]`.
- Hành động thật qua MCP tôn trọng giờ hoạt động và trạng thái tạm dừng (đang tạm dừng → từ chối). Gỡ tạm dừng chỉ làm
  trong app.
- `tha_cam_xuc`, `binh_luan`, `ghe_nguoi`, `xem_trang_web` chạy xong mới trả (thường 1–3 phút, một bài / một người);
  `chay_luot` chạy nền (một lượt có thể 10–30 phút), theo dõi bằng `ket_qua_viec`, `trang_thai`, `hoat_dong`.
- Không có `xac_nhan: true` → chạy thử (đọc, chọn, gõ thử rồi xoá) và trả kết quả dự kiến.
- `xac_nhan: true` nhưng app chưa bật "Cho phép MCP làm thật" (`cfg.mcp.choPhepLamThat`, mặc định false) → từ chối, nói rõ cách bật.
- Mọi hành động thật tính vào hạn mức nguồn `mcp` (`cfg.mcp.moiNgay`, mặc định 5 bình luận / 15 cảm xúc / 3 ghé) **và**
  `tranNgay` của Trang; bị chặn / sai danh tính xử lý như lượt thường.
- Trang đang bận (khoá) → trả lỗi `DANG_BAN` kèm việc đang chạy, không chờ.
- Ghi nhật ký `[ma][mcp] …` và sổ ghi `nguon: "mcp"`.
- Không có công cụ sửa cấu hình, nhập mật khẩu, đăng nhập hay đăng bài mới.

### 5.5 App macOS

- **Cấu hình → Trang**: thêm phần "Trần mỗi ngày" và danh sách **Nguồn** (Bảng tin / Nhóm / Người bình luận bài mình) với
  nút thêm (+ menu chọn loại), bật/tắt, xoá, và form riêng mỗi loại theo các trường ở 5.1. Nhóm: dán link → tự tạo `id`.
- **Cấu hình → Chung**: mục **MCP**: bật "Cho phép MCP làm thật", hạn mức MCP, và các nút "Sao chép cấu hình cho Claude Code"
  (`claude mcp add …`), "… cho Claude Desktop / Antigravity" (JSON `mcpServers`), "… cho Codex" (TOML `[mcp_servers.…]`),
  mỗi cái đã điền sẵn đường dẫn node + `mcp.mjs` + `XKFB_DATA`.
- **Tổng quan**: thẻ Trang thêm dòng cho từng nguồn (đã làm / hạn mức, lượt kế, cảnh báo như "Trang chưa vào nhóm").
  Nút Chạy ngay / Chạy thử có menu chọn nguồn.
- **Nhật ký**: lọc theo nguồn; loại mới "Ghé" và "MCP".
- **Hoạt động**: cột "Nguồn"; loại "Ghé".

### 5.6 Kiểm thử

- Đơn vị (`npm test`): chuyển cấu hình cũ → nguồn `bang-tin`; tính hạn mức ba tầng; `daGhe` theo số ngày; chuẩn hoá link
  người; kiểm hợp lệ nguồn; rào MCP (không `xac_nhan` → thử; chưa bật quyền → từ chối; hết hạn mức → từ chối).
- Thật trên máy (chạy thử, không đăng): nhóm 1420769799809927 với cả ba chế độ cho từng Trang; nguồn `bai-minh`; một lần
  ghé thật có giám sát sau khi người dùng đồng ý; MCP từ Claude Code: `trang_thai`, `xem_trang_web`, `binh_luan` không xác nhận.

### 5.7 Thứ tự làm

1. Cấu hình nguồn + chuyển đổi + tách `phien.mjs` + nguồn `bang-tin` (hành vi không đổi).
2. Khối ghé + nguồn `bai-minh`.
3. Nguồn `nhom` (tương tác, ghé, cả hai) + kiểm "Trang chưa vào nhóm".
4. App: cấu hình nguồn, tổng quan / nhật ký / hoạt động theo nguồn.
5. MCP + mục MCP trong app.
6. Phát hành 0.3.0.

## 6. Để người làm tự quyết

- Bộ chọn DOM cụ thể cho trang nhóm, hộp thoại bình luận, trang cá nhân (kiểm trên giao diện thật bằng chạy thử).
- Câu chữ prompt "ghé người" và prompt nhóm (theo khung của `taoPrompt` hiện có).
- Bố cục chi tiết form nguồn trong app.
- Tên hàm / tệp phụ.
