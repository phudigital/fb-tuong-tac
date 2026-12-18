# Feed nhóm + trạng thái đăng nhập + dọn rác — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Thêm nguồn "Feed nhóm", ghi dấu vết lỗi "bài không còn", trạng thái đăng nhập từng Trang và dọn rác tự động; app hiển thị các phần mới.

**Architecture:** Bộ máy Node (ESM) thêm module thuần có kiểm thử: `src/nguon/nhom-feed.mjs`, `src/lib/dang-nhap-tt.mjs`, `src/lib/don-rac.mjs`, `src/lib/dau-vet.mjs`. App Swift chỉ đọc JSON từ `src/dieu-khien.mjs` (thêm trường `dangNhap`, lệnh `kiem-dang-nhap`, `don-rac`).

**Tech Stack:** Node 22, node:test, playwright-core; SwiftUI (macOS 13).

**Spec:** `docs/superpowers/specs/2026-12-17-feed-nhom-design.md`, `docs/superpowers/specs/2026-12-18-dang-nhap-don-rac-design.md`

## Global Constraints
- Repo công khai: không đưa khoá, đường dẫn cá nhân, tên thật, email vào code / test / commit. Quét diff trước mỗi commit.
- Không bao giờ gõ / bấm khi nhãn ô soạn không phải tên Trang; BI_CHAN / SAI_DANH_TINH vẫn ném lên như cũ.
- Tests: `npm test` (node:test), PATH Node 22 nvm. Test đặt XKFB_DATA tạm trước khi import động.
- Chữ giao diện / nhật ký tiếng Việt có dấu.
- Dọn rác không đụng: config.json, ho-so/, tam-dung.json, lich-da-chay.json, dang-nhap.json, firefox-tu-lay.json, $TMPDIR.

## Review Focus
1. Sổ ghi đang được lượt khác ghi thêm khi dọn → không mất dòng (kiểm kích thước trước khi đổi tên) — test ở Task 4.
2. Dòng nhật ký / sổ không có thời gian hợp lệ → giữ lại, không làm hỏng tệp — test ở Task 4.
3. Feed toàn bài một nhóm → tối đa 2 bài / nhóm — test ở Task 1.
4. Nhãn ô soạn rỗng (không mở được ô) ở feed → bỏ bài, không tạm dừng Trang — test ở Task 1.
5. Bản ghi đăng nhập hỏng (JSON lỗi) → coi như chưa kiểm, không làm app mất tình trạng — test ở Task 3.

---

### Task 1: Nguồn `nhom-feed`
**Files:** Create `src/nguon/nhom-feed.mjs`; Modify `src/lib/nguon.mjs`, `src/lib/phien.mjs`, `src/nguon/bang-tin.mjs` (tuỳ chọn `kiemNhan`), `src/lib/cham-bai.mjs` (trường `nhom` mỗi bài); Test `tests/nhom-feed.test.mjs`.

**Interfaces — Produces:**
- `LOAI_NGUON` có `'nhom-feed'`; `MAC_DINH['nhom-feed']()` = `{ ten:'Feed nhóm', moiLuot:{cuon:8,binhLuan:3,camXuc:5}, moiNgay:{binhLuan:8,camXuc:15}, diemToiThieu:5, diemBinhLuan:5, baiToiDaNgay:3, moiNhomLuot:2, chiBinhLuan:false, kichBan:[], quyTac:'', giongVan:'', chuDeUuTien:[], tuNe:[] }`.
- `URL_FEED_NHOM = 'https://www.facebook.com/groups/feed/'`.
- `chuThat(noiDung: string): boolean` — false khi < 15 ký tự sau trim hoặc khớp `/^\S{1,20} — [A-Za-z0-9]{15,}$/`.
- `locBaiFeed(bai, nguon): bai[]` — giữ `laNhom && !quangCao && (tuoiNgay==null||tuoiNgay<=baiToiDaNgay) && chuThat && !coTuNe(noiDung|tacGia)`, tối đa `moiNhomLuot` bài mỗi `nhom` theo thứ tự.
- `chay(phien)`: goto feed, `kiemBiChan` ném BI_CHAN như nhóm, `luotBangTin(page,{url:null,cuon})`, `tuongTacBai(phien, locBaiFeed(...), { ngCanh:{ tenNhom:'các nhóm Trang đã tham gia (tên nhóm ở trường "nhom" của từng bài)', tuongTacCheo:true, chiBinhLuan, kichBan, quyTac, giongVan, chuDe }, diemToiThieu, diemBinhLuan, nhanDem:'feed nhóm', kiemNhan:true })`.
- `tuongTacBai(..., { kiemNhan })`: khi `kiemNhan && !thu`, trước cảm xúc / bình luận mỗi bài gọi `docNhanOSoan(page,id,{khoa})` (qua `phien.cc`); `!coTenTrang(nhan, trang.ten)` → `ghiSo({loai:'bo_qua', khoa, tacGia, ghiChu:'không bình luận được dưới tên Trang'})`, ghi nhật ký, sang bài sau.
- `taoPrompt` thêm `nhom: b.nhom` vào mỗi bài khi có.

- [ ] Test (đỏ): `locBaiFeed` — 3 bài cùng nhóm "A" + 1 bài nhóm "B" → giữ 2 của A + 1 của B; bỏ bài `quangCao`, bài `laNhom:false`, bài nội dung `"Miền — oFjMX4icj0OHNdRBk9bDveX"`, bài `tuoiNgay:5`.
- [ ] Test (đỏ): `tuongTacBai` với `kiemNhan:true`, `cc.docNhanOSoan` trả `''` cho bài a và `'Bình luận dưới tên Trang A'` cho b → không cảm xúc / bình luận ở a, có ở b; `tom.loi === 0`; không ném.
- [ ] Test (đỏ): `kiemTrang` chấp nhận nguồn `{id:'feed-nhom',loai:'nhom-feed'}`; `CHAY['nhom-feed']` là hàm; `taoPrompt` có `"nhom": "Nhóm X"` khi bài có `nhom`.
- [ ] Chạy `npm test` → các test mới FAIL.
- [ ] Làm code; `npm test` → PASS hết.
- [ ] Commit "Nguồn Feed nhóm (groups/feed): kiểm nhãn ô soạn từng bài, bình luận cả bài tương tác chéo".

### Task 2: Dấu vết lỗi "bài không còn" + dừng sớm
**Files:** Create `src/lib/dau-vet.mjs`; Modify `src/lib/bang-tin.mjs` (2 chỗ ném), `src/nguon/bang-tin.mjs`; Test `tests/dau-vet.test.mjs`.

**Interfaces — Produces:**
- `async ghiDauVet(page, lyDo: string, { now=new Date() }={}): Promise<string|null>` — ghi `DATA/loi/<YYYYMMDD-HHmmss>-<rand4>.jpg` (screenshot jpeg q60) + `.json` `{ lyDo, ts, url, scrollY, cao, soBaiGan, soAo, hopThoai: [chữ 120 ký tự đầu mỗi [role=dialog]] }`; trả tên tệp gốc (không đuôi), lỗi bất kỳ → null (không ném).
- Lỗi ném thành `bài không còn trên bảng tin (dấu vết: loi/<tên>)`.
- `tuongTacBai`: bài **đầu tiên** của vòng lỗi khớp `/bài không còn trên bảng tin/` → ghi `dừng lượt sớm: không tìm lại được bài đầu tiên` và thoát vòng.

- [ ] Test (đỏ): `ghiDauVet` với page giả (`screenshot` trả Buffer, `evaluate` trả object) → có 2 tệp trong `DATA/loi/`, JSON có `lyDo`; page có `screenshot` ném → trả null, không ném.
- [ ] Test (đỏ): `tuongTacBai` với `cc.thaCamXuc` ném `bài không còn trên bảng tin` ở bài đầu → chỉ 1 lần gọi, `tom.loi===1`; khi bài đầu thành công và bài 2 ném lỗi đó → vẫn thử bài 3.
- [ ] `npm test` FAIL → làm code → PASS.
- [ ] Commit "Bảng tin: lưu dấu vết khi không tìm lại được bài, dừng lượt sớm khi bài đầu đã mất".

### Task 3: Trạng thái đăng nhập
**Files:** Create `src/lib/dang-nhap-tt.mjs`; Modify `src/lib/phien.mjs`, `src/lib/firefox.mjs`, `src/dieu-khien.mjs`; Test `tests/dang-nhap-tt.test.mjs`.

**Interfaces — Produces:**
- `docDangNhap(): Record<ma,{ts,kq,chiTiet,tu}>` (JSON lỗi → `{}`); `ghiDangNhap(ma, kq, chiTiet='', tu='')`.
- `tinhDangNhap({ coHoSo, banGhi, now=Date.now() }) → { tinhTrang:'chua'|'loi'|'tot'|'chua-kiem', kq?, ts?, chiTiet? }` — thứ tự: không Cookies → chua; banGhi.kq≠tot → loi; tot và ≤ 48 giờ → tot; còn lại → chua-kiem.
- `phanLoaiLoi(msg) → 'het-phien'|'bi-chan'|'sai-trang'|null` (laHetPhien → het-phien; SAI_DANH_TINH → sai-trang; BI_CHAN → bi-chan).
- `async kiemDangNhap(cfg, trang, { mo=moTrinhDuyet }) → {kq, chiTiet}`: giữ khoá `chiTrang:true` (bận → `{kq:null, chiTiet:'đang chạy lượt khác'}`, không ghi), mở `/me`, url có `/login` → het-phien, `/checkpoint` → bi-chan, có `trang.url` mà `!khopTrang` → sai-trang, còn lại tot; ghi bản ghi `tu:'kiểm tay'`.
- phien: sau lượt không thử, `tom.camXuc+binhLuan+ghe>0` → ghi tot `tu:'lượt chạy'`; lỗi có `phanLoaiLoi` → ghi loại đó. firefox: lấy được → ghi tot `tu:'Firefox'`.
- `trangThai()` mỗi Trang thêm `dangNhap: tinhDangNhap(...)`; lệnh `node src/dieu-khien.mjs kiem-dang-nhap [ma]` in JSON `[{ma,ten,kq,chiTiet}]`.

- [ ] Test (đỏ): `tinhDangNhap` bốn nhánh (tot 47 giờ trước → tot; 49 giờ → chua-kiem; kq het-phien → loi; coHoSo false → chua); `docDangNhap` với tệp JSON hỏng → `{}`; `phanLoaiLoi` ba loại + null.
- [ ] Test (đỏ): `kiemDangNhap` với `mo` giả mở page có `url()` = `https://www.facebook.com/login/?next=…` → `het-phien` và bản ghi đã ghi.
- [ ] `npm test` FAIL → làm → PASS.
- [ ] Commit "Trạng thái đăng nhập từng Trang + lệnh kiểm đăng nhập".

### Task 4: Dọn rác
**Files:** Create `src/lib/don-rac.mjs`; Modify `src/lich.mjs`, `src/dieu-khien.mjs`; Test `tests/don-rac.test.mjs`.

**Interfaces — Produces:**
- `GIU = { nhatKyNgay:30, soGhiNgay:60, tamNgay:14, loiNgay:7, logByte:1_048_576 }`.
- `catTep(file, loc: (noiDung:string)=>string): number` — đọc, lọc, ghi `.tmp`, so kích thước tệp gốc với lúc đọc; khác thì thử lại (tối đa 3), rồi `rename`; trả số byte bớt được.
- `locNhatKy(text, mocISO)`: bỏ dòng có `[ISO]` < moc; dòng không có thời gian đi theo dòng trước (ở đầu tệp thì giữ).
- `locSoGhi(text, mocISO)`: bỏ dòng JSON có `ts` < moc; dòng không parse được thì giữ.
- `catDuoi(text, byte)`: giữ `byte` cuối, bắt đầu sau ký tự xuống dòng đầu tiên.
- `donRac({ now=new Date(), data=DATA }) → { truoc, sau, chiTiet: string[] }` — áp bảng giữ của spec; `thu/ viec/ loi/` theo mtime, `nhip/` chỉ tệp tên `^\d{4}-\d{2}-\d{2}.*\.json$` theo ngày trong tên; log `*-out.log|*-err.log` ở gốc và `nhip/`.
- `donRacMoiNgay({now})`: dấu `.don-rac.json` `{luc}`; < 24 giờ → không làm; xong ghi `[don-rac] …` vào nhật ký.
- lich gọi `donRacMoiNgay()` mỗi vòng (bọc try). Lệnh `dieu-khien don-rac` in JSON kết quả và ghi dòng `[don-rac]`.

- [ ] Test (đỏ): `locNhatKy` bỏ dòng 31 ngày trước, giữ dòng 29 ngày, dòng tiếp nối không có ts theo dòng cha; `locSoGhi` giữ dòng hỏng; `catDuoi` không cắt giữa dòng.
- [ ] Test (đỏ): `donRac` trên DATA tạm: thu/ tệp mtime 15 ngày → xoá, 13 ngày → giữ; nhip/`2026-11-01.json` xoá, `nhip/2026-12-17.json` giữ; config.json, tam-dung.json, ho-so/ còn nguyên; log 2 MB → ≤ 1 MB.
- [ ] Test (đỏ): `catTep` khi tệp gốc bị ghi thêm giữa lúc đọc (hàm `loc` tự append vào tệp lần đầu) → dòng thêm vào vẫn còn sau khi cắt.
- [ ] `npm test` FAIL → làm → PASS.
- [ ] Commit "Dọn rác tự động mỗi ngày + lệnh don-rac".

### Task 5: App
**Files:** Modify `macos/Kho.swift`, `macos/CuaSo.swift`, `macos/CauHinh.swift`.
- `TrangTT.dangNhap: DangNhapTT?` (`tinhTrang, kq?, ts?, chiTiet?`).
- Tổng quan: dòng "Đăng nhập: x/y Trang tốt" + nút "Kiểm đăng nhập" (gọi `kiem-dang-nhap`, báo kết quả từng Trang); mỗi thẻ nhãn đăng nhập (Tốt xanh + giờ / Hết phiên·Bị chặn·Sai Trang·Lỗi cam + chi tiết / Chưa đăng nhập đỏ / Chưa kiểm xám); không tốt → nút "Lấy từ Firefox", "Đăng nhập lại".
- `canXuLy` dùng `dangNhap` thay `coHoSo`.
- Nhật ký menu "…": "Dọn rác ngay" (gọi `don-rac`, báo trước/sau MB).
- CauHinh: loại nguồn `nhom-feed` ("Feed nhóm", biểu tượng `rectangle.stack.person.crop`), thêm được một lần; mã hoá các trường như nhóm trừ url/cheDo/sapXep/gheTuBai; `NguonTT` tên/biểu tượng.
- [ ] `swiftc -typecheck` sạch.
- [ ] Commit "App: trạng thái đăng nhập, Kiểm đăng nhập, Dọn rác ngay, nguồn Feed nhóm".

### Task 6: Kiểm, gộp, cài
- [ ] `npm test` toàn bộ PASS; `node --check` các tệp sửa; quét diff tìm dữ liệu riêng.
- [ ] Review toàn nhánh bằng subagent; sửa Critical/Important.
- [ ] Chạy thử thật (chỉ đọc): `dieu-khien kiem-dang-nhap`, `dieu-khien don-rac`, `chay-mot-luot --thu --nguon feed-nhom` cho một Trang có nguồn feed (chỉ khi người dùng đã thêm nguồn; không thì thử bằng script tạm không sửa config).
- [ ] Gộp fast-forward vào main, push, `bash macos/dong-goi.sh && bash macos/cai-dat.sh`.
- [ ] README: nguồn Feed nhóm, dang-nhap.json, loi/, dọn rác.
