# Nguồn nhóm, ghé người bình luận, máy chủ MCP — kế hoạch làm

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mỗi Trang có nhiều nguồn tương tác (bảng tin, nhóm, người bình luận bài của Trang) với lịch và hạn mức riêng, một khối "ghé người" dùng chung, và máy chủ MCP cho phần mềm ngoài.

**Architecture:** Tách phần dùng chung của `chayLuot` thành `phien.mjs`; mỗi loại nguồn là một mô-đun trong `src/nguon/` nhận một phiên đã mở. Hạn mức ba tầng và chống trùng đọc từ `so-ghi.jsonl` (thêm trường `nguon`, loại `ghe`). MCP là một tiến trình stdio riêng dùng chung các thư viện đó, việc dài chạy bằng tiến trình con `chay-mot-luot.mjs`.

**Tech Stack:** Node ≥ 20 ESM, playwright-core + Chrome hệ thống, `node:test`, `@modelcontextprotocol/sdk` + `zod`, SwiftUI (macOS 13).

**Spec:** `docs/superpowers/specs/2026-12-15-nguon-nhom-ghe-mcp-design.md`

## Global Constraints

- Kho công khai: không khoá, không đường dẫn cá nhân, không email trong code / mẫu / test.
- Mọi việc mở hồ sơ Chrome phải qua `giuKhoa` / `nhaKhoa` (`src/lib/khoa-chay.mjs`).
- Mọi bình luận qua `kiemCau` + kiểm "dưới tên <Trang>" (`binhLuan` trong `bang-tin.mjs`) + kiểm chữ đã gõ.
- `BI_CHAN` → tạm dừng 24 giờ, `SAI_DANH_TINH` → 12 giờ, báo Zalo (giữ nguyên hành vi).
- Mặc định khi thiếu trường: lấy đúng các số trong ví dụ cấu hình ở mục 5.1 của spec; `khongGheLaiTrongNgay` 14; `tranNgay` `{binhLuan:15, camXuc:40, ghe:10}`; `cfg.mcp.moiNgay` `{binhLuan:5, camXuc:15, ghe:3}`; `cfg.mcp.choPhepLamThat` false.
- Cấu hình cũ (không có `nguon`) chạy y như 0.2.0.
- Chữ giao diện, nhật ký, lỗi: tiếng Việt có dấu.

## Review Focus

1. Trang không phải thành viên nhóm (hoặc nhóm không cho Trang) → ô bình luận ghi tên cá nhân: phải bỏ nguồn, ghi `TRANG_CHUA_VAO_NHOM`, không gõ chữ nào. (Task 7, test `kiemVaoNhom` trên HTML mẫu.)
2. Cùng một người xuất hiện ở hai bài / hai nguồn trong một lượt → chỉ ghé một lần. (Task 5, test `chonNguoi` khử trùng theo link chuẩn hoá.)
3. Link người dạng `profile.php?id=…&__cft__…`, `m.facebook.com/…`, có `/` cuối → cùng một khoá với cách script ngoài chuẩn hoá. (Task 2, test `chuanHoaNguoi`.)
4. Script sổ ngoài không tồn tại / treo / in dòng lạ → không ghé ai, không làm sập lượt. (Task 4, test lỗi + hết giờ.)
5. MCP gửi `xac_nhan: true` khi Trang đang tạm dừng hoặc ngoài giờ → từ chối có lý do. (Task 10, test `kiemQuyenMCP`.)

---

### Task 1: Đọc nguồn từ cấu hình

**Files:**
- Create: `src/lib/nguon.mjs`
- Test: `tests/nguon.test.mjs`

**Interfaces:**
- Produces:
  - `dsNguon(trang) -> Nguon[]` — nguồn đã điền mặc định. Không có `trang.nguon` → `[{id:'bang-tin', loai:'bang-tin', bat:true, lich:trang.lich??[], moiLuot:trang.moiLuot, moiNgay:trang.moiNgay}]`.
  - `layNguon(trang, id) -> Nguon` (ném lỗi tiếng Việt nếu không có).
  - `idNhom(url) -> string|null` — `https://www.facebook.com/groups/1420769799809927/?x` → `'1420769799809927'`; tên nhóm chữ cũng nhận.
  - `kiemTrang(trang) -> {loi: string[], canhBao: string[]}`.
  - `tranNgay(trang) -> {binhLuan, camXuc, ghe}`, `khongGheLai(trang) -> number`.

- [ ] **Step 1: Viết test**
  - `dsNguon` với Trang cũ (có `lich`, `moiLuot`, `moiNgay`, không `nguon`) trả đúng một nguồn `bang-tin` mang các giá trị đó.
  - `dsNguon` với nguồn `nhom` thiếu `moiLuot` → `{cuon:8, binhLuan:2, camXuc:5, ghe:2}`, `cheDo` mặc định `'tuong-tac'`, `diemToiThieu` 6, `diemBinhLuan` 8, `baiToiDaNgay` 3, `gheTuBai` `{soBai:4, nguoiMoiBai:5}`, `sapXep:'moi'`, `tuNe: []`.
  - `dsNguon` với `bai-minh` thiếu trường → `soBai` 10, `moiLuot.ghe` 4, `moiNgay.ghe` 8, `chiNguoiTrongNgay` 7.
  - `idNhom('https://www.facebook.com/groups/1420769799809927')` = `'1420769799809927'`; `idNhom('https://facebook.com/abc')` = null.
  - `kiemTrang`: url nhóm sai → lỗi chứa "link nhóm"; `id` trùng → lỗi "trùng"; mốc `"8:5"` → lỗi "HH:MM"; tổng `moiNgay.binhLuan` > `tranNgay.binhLuan` → cảnh báo; `tranNgay.binhLuan` 25 → cảnh báo.
- [ ] **Step 2:** `npm test` → FAIL (thiếu mô-đun).
- [ ] **Step 3:** Viết `src/lib/nguon.mjs` theo Interfaces.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `src/lib/nguon.mjs tests/nguon.test.mjs`.

### Task 2: Sổ ghi theo nguồn, đã ghé, hạn mức ba tầng

**Files:**
- Modify: `src/lib/so-ghi.mjs`, `src/lib/nguon.mjs`
- Test: `tests/nguon.test.mjs`

**Interfaces:**
- Consumes: `dsNguon`, `tranNgay`, `khongGheLai` (Task 1).
- Produces:
  - `nguonCua(dong) -> string` — `dong.nguon ?? 'bang-tin'`.
  - `demHomNay(trang, loai, dong?, now?, {nguon?, tinhGhe?}={})` — giữ chữ ký cũ; `nguon` lọc theo `nguonCua`; `tinhGhe:false` bỏ các dòng `ghe:true`.
  - `chuanHoaNguoi(url) -> string` — giống `norm_profile` của script ngoài: `profile.php?id=<số>` → `https://www.facebook.com/profile.php?id=<số>`; còn lại bỏ `?…`/`#…`, bỏ `/` cuối, `m.`/`web.`/không tiền tố → `www.`.
  - `daGhe(trang, khoaNguoi, soNgay, dong?, now?) -> boolean` — có dòng `loai:'ghe'` cùng Trang, `khoa` bằng `chuanHoaNguoi(khoaNguoi)`, trong `soNgay` ngày.
  - `hanMuc(trang, nguon, dong?, now?) -> {camXuc, binhLuan, ghe}` (trong `nguon.mjs`): mỗi giá trị = max(0, min(`nguon.moiLuot.x`, `nguon.moiNgay.x` − đếm hôm nay của nguồn (không tính dòng `ghe:true` cho camXuc/binhLuan), `tranNgay.x` − đếm hôm nay mọi nguồn kể cả `ghe:true`)). Trường không có ở nguồn → chỉ áp `tranNgay`. Nguồn `mcp` dùng `cfg.mcp` (truyền như một nguồn giả `{id:'mcp', moiLuot: cfg.mcp.moiNgay, moiNgay: cfg.mcp.moiNgay}`).

- [ ] **Step 1: Viết test**
  - Dòng cũ không có `nguon` được đếm cho `bang-tin`.
  - Nhóm có `moiNgay.binhLuan` 4, đã có 3 bình luận nhóm hôm nay → `hanMuc(...).binhLuan` = 1; thêm 12 bình luận bảng tin (tổng 15 = `tranNgay`) → 0.
  - Bình luận khi ghé (`ghe:true`) không trừ `binhLuan` của nhóm nhưng trừ `tranNgay`.
  - `chuanHoaNguoi`: `https://m.facebook.com/profile.php?id=100012345&__cft__=x` → `https://www.facebook.com/profile.php?id=100012345`; `https://facebook.com/bin.hung.946179/?ref=a` → `https://www.facebook.com/bin.hung.946179`.
  - `daGhe` đúng trong 14 ngày, sai ở ngày 15, sai cho Trang khác.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Sửa `so-ghi.mjs`, thêm `hanMuc` vào `nguon.mjs`.
- [ ] **Step 4:** `npm test` → PASS (cả 5 test cũ).
- [ ] **Step 5:** Commit.

### Task 3: Phiên chạy dùng chung + nguồn bảng tin + lịch theo nguồn

**Files:**
- Create: `src/lib/phien.mjs`, `src/nguon/bang-tin.mjs`
- Modify: `src/luot.mjs`, `src/lich.mjs`, `src/chay-mot-luot.mjs`, `src/lib/bang-tin.mjs` (`luotBangTin(page, {cuon, url='https://www.facebook.com/'})`)
- Test: `tests/lich.test.mjs`

**Interfaces:**
- Consumes: `dsNguon`, `layNguon`, `hanMuc` (Task 1–2).
- Produces:
  - `chayNguon(cfg, trang, nguon, {thu, coGiaoDien, boQuaGio, nhan='lich'}) -> Promise<Tom>`, `Tom = {camXuc, binhLuan, ghe, loi, duKien: object[]}` (trong `phien.mjs`). Lo: giờ hoạt động, tạm dừng, khoá (`giuKhoa(ma, '<thử|thật> <nguon.id>')`), mở / đóng Chrome, bắt `BI_CHAN`/`SAI_DANH_TINH` ném ra từ mô-đun nguồn, nhật ký `[ma][nguon.id][thử]? …` và dòng `xong lượt …`.
  - `Phien = {cfg, trang, nguon, page, thu, tag, so, han, tom, ghi(msg), ghiSo(muc)}` — `ghiSo` tự thêm `trang`, `nguon`; mô-đun nguồn chỉ dùng `Phien`.
  - Mỗi mô-đun nguồn export `async function chay(phien)`; bảng đăng ký `CHAY = {'bang-tin':…, nhom:…, 'bai-minh':…}` trong `phien.mjs`.
  - `chayLuot(cfg, trang, opts)` (giữ tên, cho app cũ / lệnh tay): chạy lần lượt mọi nguồn đang bật.
  - `mocDenHan(cfg, now, daChay, lech) -> Array<{trang, nguon, moc}>` (thuần, trong `lich.mjs` export) — khoá `<ngày>|<ma>|<nguon.id>|<HH:MM>`; mốc trễ > 45 phút đánh dấu bỏ.
  - `chay-mot-luot.mjs`: thêm `--nguon <id>`.
- [ ] **Step 1: Viết test** `mocDenHan`: hai nguồn cùng Trang cùng mốc 10:15 → hai phần tử; đã có trong `daChay` → không trả lại; Trang `bat:false` hoặc nguồn `bat:false` → bỏ; trễ 50 phút → không chạy, có trong `daChay`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Chuyển thân `chayLuot` hiện tại vào `phien.mjs` + `nguon/bang-tin.mjs` (hành vi không đổi, đếm hạn mức qua `hanMuc`); `lich.mjs` dùng `mocDenHan`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Kiểm thật: `XKFB_DATA="$HOME/Library/Application Support/Xay Kenh Facebook" node src/chay-mot-luot.mjs --thu --nguon bang-tin fb-sooi` → nhật ký `[fb-sooi][bang-tin][thử] … xong lượt`, không có dòng sổ ghi mới (chạy thử). Chỉ chạy khi không có khoá `dang-chay-fb-sooi.json` sống.
- [ ] **Step 6:** Commit.

### Task 4: Sổ ghé ngoài (dùng chung với skill)

**Files:**
- Create: `src/lib/so-ghe-ngoai.mjs`
- Test: `tests/so-ghe-ngoai.test.mjs` (tạo script Python giả trong thư mục tạm của test)

**Interfaces:**
- Produces:
  - `docKetQuaKiem(stdout) -> Map<string, {trangThai:'da-ghe'|'bo-qua'|'chua', luc: Date|null}>` — đọc dòng `PROFILE <url>: ĐÃ GHÉ YYYY-MM-DD HH:MM …` / `ĐÃ BỎ QUA (…)` / `CHƯA GHÉ`; giờ là giờ VN.
  - `kiemNgoai(cfg, urls) -> Promise<Map|null>` — `null` khi `cfg.soGheNgoai` trống; chạy `execFile('python3', ['-I', script, 'check', '--log', log, '--profile', ...urls], {timeout: 20000})`; lỗi / hết giờ / thiếu dòng cho một url → ném `Error('SO_NGOAI …')`.
  - `ghiNgoai(cfg, {loai:'GHE'|'BOQUA', tenTrang, nguoi, profile, camXuc?, bai?, noiDung?, ghiChu?}) -> Promise<void>` — lỗi → nối vào `XKFB_DATA/so-ghe-cho-ghi.jsonl`, không ném.
  - `ghiBuNgoai(cfg) -> Promise<number>` — ghi lại hàng đợi, trả số dòng còn kẹt.
- [ ] **Step 1: Viết test**: phân tích ba loại dòng; script giả in đúng → Map đủ; script thoát mã 1 → ném `SO_NGOAI`; script ngủ 30 giây với timeout test 300 ms (tham số `timeoutMs` tuỳ chọn) → ném; `ghiNgoai` với script lỗi → có một dòng trong hàng đợi; `ghiBuNgoai` với script đúng → hàng đợi rỗng.
- [ ] **Step 2:** FAIL. **Step 3:** Viết mô-đun. **Step 4:** PASS.
- [ ] **Step 5:** Kiểm với script thật của người dùng (không ghi): `node -e` gọi `kiemNgoai` với một link đã có trong sổ → `da-ghe`.
- [ ] **Step 6:** Commit.

### Task 5: Khối ghé người

**Files:**
- Create: `src/lib/ghe.mjs`
- Modify: `src/lib/cham-bai.mjs` (prompt + chuẩn hoá cho ghé), `src/lib/bang-tin.mjs` (export `docBaiTrongTrang` để đọc bài trên trang cá nhân; bổ sung đọc nhãn thời gian bài nếu thấy)
- Test: `tests/ghe.test.mjs`

**Interfaces:**
- Consumes: `Phien` (Task 3), `daGhe`, `chuanHoaNguoi` (Task 2), `kiemNgoai`, `ghiNgoai` (Task 4), `thaCamXuc`, `binhLuan`, `kiemCau`.
- Produces:
  - `Nguoi = {ten, link, tu, binhLuanCuaHo?}`.
  - `chonNguoi(ds, {ma, tenTrang, soNgay, toiDa, tuNe, so, ngoai}) -> Nguoi[]` (thuần): chuẩn hoá link, khử trùng, bỏ chính Trang (so tên), bỏ `daGhe`, bỏ người `ngoai` báo `bo-qua` hoặc `da-ghe` trong `soNgay`, bỏ tên / bình luận có `tuNe`, xáo trộn, cắt `toiDa`.
  - `taoPromptGhe(trang, nguon, nguoi, bai, ganDay)` và `chuanHoaGhe(ketQua, bai) -> {id|null, camXuc, binhLuan|null, boQua:boolean, lyDo}` (trong `cham-bai.mjs`); AI được bảo: trang bán hàng / khoá / không có bài hợp → `bo_qua: true`.
  - `gheNhieu(phien, ds: Nguoi[]) -> Promise<void>` — gọi `kiemNgoai` một lần (lỗi → ghi `loi` `SO_NGOAI`, không ghé ai), rồi `gheMot` từng người, nghỉ 60–150 giây (chạy thử 3–6 giây).
  - `gheMot(phien, nguoi) -> Promise<'ghe'|'bo-qua'>` — mở `nguoi.link`, `kiemBiChan`, đọc tối đa 3 bài (bỏ bài > 30 ngày nếu đọc được tuổi), AI chọn, thả cảm xúc, bình luận nếu `phien.han.binhLuan`… (tính theo `tranNgay`), ghi `ghe` + `cam_xuc`/`binh_luan` với `ghe:true`, `ghiNgoai`. Chạy thử: không thả, gõ thử rồi xoá, đưa `{nguoi, bai, camXuc, binhLuan}` vào `phien.tom.duKien`.
- [ ] **Step 1: Viết test** `chonNguoi` (trùng link hai dạng → một; Trang tự loại; `daGhe` loại; `ngoai` `da-ghe` 3 ngày trước loại, 20 ngày trước giữ; `tuNe:['bán']` loại người bình luận "bán hàng"; `toiDa` 2) và `chuanHoaGhe` (id lạ → `boQua`; câu có link → `binhLuan:null`).
- [ ] **Step 2:** FAIL. **Step 3:** Viết. **Step 4:** PASS.
- [ ] **Step 5:** Commit (kiểm thật ở Task 6).

### Task 6: Nguồn "người bình luận bài của Trang"

**Files:**
- Create: `src/lib/binh-luan.mjs`, `src/nguon/bai-minh.mjs`
- Modify: `config.example.json` (thêm `url` cho Trang, ví dụ `nguon`, `tranNgay`, `khongGheLaiTrongNgay`, `soGheNgoai: null`, `mcp`)
- Test: `tests/ghe.test.mjs` (hàm thuần)

**Interfaces:**
- Consumes: `gheNhieu`, `chonNguoi` (Task 5).
- Produces:
  - `docNguoiBinhLuan(page, baiLocator|null) -> Promise<Array<{ten, link, noiDung, tuoiNgay|null}>>` — mở hộp thoại bài, bấm "Xem thêm bình luận" tối đa 3 lần, đọc tên + href của từng bình luận cấp 1.
  - `tuoiTuNhan(nhan) -> number|null` (thuần): "5 phút" / "3 giờ" → 0; "2 ngày" → 2; "1 tuần" → 7; "12 tháng 12" → số ngày tới hôm nay theo giờ VN; không hiểu → null.
  - `nguon/bai-minh.mjs` `chay(phien)`: mở `trang.url` (thiếu → lỗi cấu hình rõ ràng), đọc `soBai` bài, gom người bình luận có `tuoiNgay ≤ chiNguoiTrongNgay` (null → giữ), `chonNguoi`, `gheNhieu`.
- [ ] **Step 1: Viết test** `tuoiTuNhan` với các nhãn trên (ngày tham chiếu cố định).
- [ ] **Step 2–4:** FAIL → viết → PASS.
- [ ] **Step 5:** Kiểm thật (chạy thử, có cửa sổ): thêm `url` + nguồn `bai-minh` vào cấu hình của Miền Tây, `node src/chay-mot-luot.mjs --thu --giao-dien --nguon bai-minh fb-tap-hoa-nong-trang` → nhật ký liệt kê người, ít nhất một người qua `gheMot` thử với câu dự kiến; không có dòng `ghe` trong sổ. Sửa bộ chọn DOM cho tới khi đạt.
- [ ] **Step 6:** Commit.

### Task 7: Nguồn nhóm

**Files:**
- Create: `src/nguon/nhom.mjs`
- Modify: `src/lib/cham-bai.mjs` (`taoPrompt(trang, bai, ganDay, ngữCảnh?)` với `{tenNhom, chuDe, giongVan}`), `src/lib/bang-tin.mjs` (đọc nhãn thời gian bài nếu có → `tuoiNgay`)
- Test: `tests/nhom.test.mjs` (HTML mẫu nhỏ với JSDOM-free: hàm thuần nhận chuỗi)

**Interfaces:**
- Consumes: `Phien`, `luotBangTin(page, {cuon, url})`, `locBai`, `chamBai`, `thaCamXuc`, `binhLuan`, `docNguoiBinhLuan`, `chonNguoi`, `gheNhieu`, `idNhom`.
- Produces:
  - `urlNhom(nguon) -> string` — thêm `?sorting_setting=CHRONOLOGICAL` khi `sapXep:'moi'`.
  - `danhGiaVaoNhom({coNutThamGia, nhanOSoan, tenTrang}) -> 'ok'|'TRANG_CHUA_VAO_NHOM'` (thuần).
  - `locBaiNhom(bai, nguon) -> bai[]` (thuần): bỏ `tuoiNgay > baiToiDaNgay`, bỏ bài có `tuNe`.
  - `nguon/nhom.mjs` `chay(phien)`: mở `urlNhom`, `kiemBiChan`, đọc tên nhóm (lưu `nguon.ten` vào cấu hình nếu trống, qua hàm ghi an toàn chung — chuyển `ghiCauHinh` từ `dieu-khien.mjs` vào `chung.mjs`), kiểm vào nhóm bằng ô soạn bình luận của bài đầu (mở rồi `Escape`, không gõ) → `TRANG_CHUA_VAO_NHOM` thì ghi `loi` và dừng nguồn (không tạm dừng Trang); `tuong-tac`: chấm với ngữ cảnh nhóm, chỉ chọn `diem ≥ diemToiThieu`, chỉ bình luận khi `diem ≥ diemBinhLuan`; `ghe`: chọn `gheTuBai.soBai` bài nhiều bình luận nhất, `docNguoiBinhLuan`, `chonNguoi`, `gheNhieu`; `ca-hai`: tương tác rồi ghé.
- [ ] **Step 1: Viết test**: `urlNhom`; `danhGiaVaoNhom` (có nút Tham gia → chưa vào; ô ghi "Bình luận dưới tên Nguyễn Văn A" → chưa vào; ô ghi "… dưới tên Số Ơi" → ok); `locBaiNhom`; `taoPrompt` có ngữ cảnh chứa tên nhóm và giọng văn nhóm.
- [ ] **Step 2–4:** FAIL → viết → PASS.
- [ ] **Step 5:** Kiểm thật (chạy thử, có cửa sổ) nhóm `https://www.facebook.com/groups/1420769799809927` lần lượt `cheDo` `tuong-tac`, `ghe`, `ca-hai` cho từng Trang; ghi kết quả vào nhật ký; Trang chưa vào nhóm phải ra `TRANG_CHUA_VAO_NHOM` và không gõ chữ.
- [ ] **Step 6:** Commit.

### Task 8: Lệnh điều khiển theo nguồn

**Files:**
- Modify: `src/dieu-khien.mjs`, `src/lib/chung.mjs` (nhận `ghiCauHinh`)
- Test: `tests/nguon.test.mjs`

**Interfaces:**
- Produces: `trangThai()` thêm cho mỗi Trang `tranNgay: {binhLuan:[đã,trần], camXuc:[…], ghe:[…]}`, `nguon: [{id, loai, ten, bat, cheDo?, lich, keTiep, homNay:{camXuc, binhLuan, ghe}, toiDa:{…}, canhBao: string|null}]` (`canhBao` = `ghiChu` của lỗi `TRANG_CHUA_VAO_NHOM`/`SO_NGOAI` gần nhất hôm nay). Các trường cũ giữ nguyên. Export `trangThai` (chạy CLI chỉ khi là tệp chính).
- [ ] **Step 1:** Test `trangThai` với `XKFB_DATA` tạm (cấu hình + sổ giả): đếm đúng theo nguồn, `canhBao` đúng.
- [ ] **Step 2–4:** FAIL → viết → PASS.
- [ ] **Step 5:** Commit.

### Task 9: App — nguồn, sổ ngoài, MCP

**Files:**
- Modify: `macos/CauHinh.swift`, `macos/Kho.swift`, `macos/CuaSo.swift`, `macos/main.swift`

**Interfaces:**
- Consumes: JSON `trang-thai` (Task 8), cấu hình (spec 5.1), `chay-mot-luot.mjs --nguon`.
- Produces:
  - `NguonCH` Codable (mọi trường spec 5.1, giải mã dễ dãi), `TrangCH.nguon: [NguonCH]?`, `TrangCH.url`, `tranNgay`, `khongGheLaiTrongNgay`; `CauHinh.soGheNgoai`, `CauHinh.mcp`. Lưu: Trang chưa có `nguon` → ghi `nguon` gồm `bang-tin` chuyển từ trường cũ (giữ trường cũ để bản cũ đọc được).
  - `loi` thêm các kiểm như `kiemTrang` (Task 1).
  - Form Trang: "Link Trang", "Trần mỗi ngày", "Không ghé lại trong (ngày)", danh sách Nguồn (+ menu Bảng tin / Nhóm / Người bình luận bài mình; bật/tắt; xoá) và form từng loại.
  - Chung: "Sổ ghé chung" (2 ô chọn tệp + "Kiểm thử"), "MCP" (bật làm thật, hạn mức, 3 nút sao chép cấu hình: `claude mcp add xay-kenh-facebook -e XKFB_DATA=… -- <node> <mcp.mjs>`, JSON `mcpServers`, TOML `[mcp_servers.xay-kenh-facebook]`).
  - Tổng quan: dòng mỗi nguồn (đã làm / tối đa, lượt kế, `canhBao` màu cam); Chạy ngay / Chạy thử có menu chọn nguồn (`Kho.chayThat(ma, nguon:)`, `chayThu(ma, nguon:)`).
  - Nhật ký: `LoaiDong` thêm `.ghe` ("ghé"), `.mcp` (`[mcp`); bộ lọc nguồn (đọc `[ma][nguon]`).
  - Hoạt động: cột "Nguồn", loại "Ghé".
- [ ] **Step 1:** Sửa mô hình + `loi`; `bash macos/dong-goi.sh` biên dịch không lỗi.
- [ ] **Step 2:** Sửa giao diện; dựng lại; cài bằng `bash macos/cai-dat.sh` (tự chờ lượt đang chạy).
- [ ] **Step 3:** Kiểm GUI (computer-use, app `vn.pdl.xay-kenh-facebook.menubar`): mở Cấu hình → thêm nhóm 1420769799809927 cho Số Ơi → Lưu → `config.json` có nguồn đúng, khoá AI không đổi; Tổng quan hiện dòng nguồn; Nhật ký lọc theo nguồn; nút sao chép MCP ra chuỗi đúng đường dẫn app.
- [ ] **Step 4:** Commit.

### Task 10: Máy chủ MCP

**Files:**
- Create: `src/mcp.mjs`, `src/lib/mcp-cong-cu.mjs`, `src/lib/viec.mjs`
- Modify: `package.json` (`@modelcontextprotocol/sdk`, `zod`; script `"mcp": "node src/mcp.mjs"`), `src/chay-mot-luot.mjs` (`--ma-viec <id>` ghi kết quả)
- Test: `tests/mcp.test.mjs`

**Interfaces:**
- Consumes: `trangThai` (Task 8), `docSo`, `hanMuc`, `chayNguon`, `gheMot`, `thaCamXuc`/`binhLuan` (trên trang bài mở trực tiếp: thêm `moBai(page, url) -> locator` trong `bang-tin.mjs` để dùng lại hai hàm với bài trong hộp thoại / trang bài), `giuKhoa`, `dangTamDung`, `trongGioHoatDong`, `tamDung`.
- Produces:
  - `kiemQuyenMCP(cfg, trang, {xacNhan, loai}, so, now) -> {lamThat: boolean, tuChoi: string|null}` (thuần): không `xacNhan` → `{lamThat:false}`; có `xacNhan` mà `!cfg.mcp?.choPhepLamThat` → tuChoi "Chưa bật “Cho phép MCP làm thật” trong app (Cấu hình → Chung → MCP)"; ngoài giờ → tuChoi; tạm dừng → tuChoi kèm lý do; `hanMuc` nguồn `mcp` của `loai` (`camXuc`/`binhLuan`/`ghe`) = 0 → tuChoi; `loai:'luot'` (chạy cả lượt) không xét hạn mức `mcp` vì việc của nó tính vào chính nguồn được chạy.
  - `cheKhoa(apiKey) -> string` (`sk-…abcd`).
  - `viec.mjs`: `taoViec(ma, nguon, thu) -> maViec` (spawn tách rời `node chay-mot-luot.mjs [--thu] --nguon <id> --ma-viec <maViec> <ma>`, ghi `XKFB_DATA/viec/<maViec>.json` `{trangThai:'dang-chay', pid, ...}`), `docViec(maViec)`, `ghiKetQuaViec(maViec, tom)`.
  - Công cụ (`mcp.mjs`, tên và tham số đúng bảng spec 5.4, sau sửa): `trang_thai`, `nhat_ky`, `hoat_dong`, `cau_hinh`, `xem_trang_web` (chỉ `https://www.facebook.com/…`, trả text + `image/png` base64), `chay_luot`, `ket_qua_viec`, `tha_cam_xuc`, `binh_luan`, `ghe_nguoi`, `tam_dung`. Công cụ hành động có `annotations: {destructiveHint: true}`. Trang bận → lỗi `DANG_BAN: <việc> từ <lúc>`.
- [ ] **Step 1: Viết test** `kiemQuyenMCP` (5 trường hợp: không xác nhận, chưa bật quyền, ngoài giờ, tạm dừng, hết hạn mức mcp; và trường hợp đủ điều kiện → `lamThat:true`), `cheKhoa`, `docViec` sau `ghiKetQuaViec`.
- [ ] **Step 2–4:** FAIL → viết → PASS.
- [ ] **Step 5:** Kiểm bằng client SDK (script trong scratchpad, stdio): `listTools` đủ 11 công cụ; `trang_thai` trả JSON; `cau_hinh` không lộ khoá; `binh_luan` không `xac_nhan` → trả "chạy thử" + câu dự kiến; `binh_luan` có `xac_nhan` khi quyền tắt → từ chối.
- [ ] **Step 6:** `npm install`, commit (kèm `package-lock.json`).

### Task 11: Tài liệu, đóng gói, phát hành 0.3.0

**Files:**
- Modify: `README.md` (nguồn, nhóm, ghé, sổ chung, MCP + cách thêm vào Claude Code / Codex / Antigravity), `package.json` + `package-lock.json` (`0.3.0`)
- [ ] **Step 1:** `npm test` PASS; `bash macos/dong-goi.sh` → `dist/Xay-Kenh-Facebook-0.3.0.zip`; quét tệp sẽ đẩy (`git diff --stat`, grep khoá / email / `/Users/`).
- [ ] **Step 2:** Cài lại, kiểm app chạy, dịch vụ nền chạy `lich.mjs` mới, nhật ký có `[lich] bắt đầu`.
- [ ] **Step 3:** Hỏi người dùng trước khi: chạy ghé thật lần đầu có giám sát; đẩy lên GitHub; tạo bản phát hành v0.3.0.
- [ ] **Step 4:** Sau khi được đồng ý: `git push`, `gh release create v0.3.0 dist/Xay-Kenh-Facebook-0.3.0.zip …`, app 0.2.0 thấy bản mới.
