# Dọn rác thông minh — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rác do phần mềm sinh ra (cache Chrome, tệp tạm, Chrome mồ côi) có trần và tự được dọn, kể cả khi ổ gần đầy.

**Architecture:** Chặn từ gốc bằng trần cache của Chrome; một mô-đun mới `rac-chrome.mjs` biết mọi chỗ Chrome để cache và tìm Chrome mồ côi; `don-rac.mjs` gom tất cả thành một lần dọn có báo cáo theo loại và thêm chế độ "ổ thấp". Dịch vụ lịch gọi mỗi vòng.

**Tech Stack:** Node ≥ 20 (ESM, `node:test`, `fs.statfsSync`), playwright-core, Swift (hộp thoại trong app).

**Spec:** `docs/superpowers/specs/2026-12-19-don-rac-thong-minh-design.md`

## Global Constraints

- Không bao giờ xoá: cookie / đăng nhập (mọi thứ trong `ho-so/<ma>` ngoài các thư mục cache), `config.json`, tệp trạng thái, hồ sơ của Trang đã gỡ (chỉ báo), bất cứ gì của hồ sơ đang có Chrome mở.
- Không đụng rác không phải của mình: chỉ `xkfb-*` trong `$TMPDIR`; chỉ Chrome có `--user-data-dir=<dữ liệu>/ho-so/<ma>`.
- Hằng số (không thêm tuỳ chọn cấu hình): trần cache Chrome 150 MB; ngân sách mỗi thư mục cache web 300 MB; ổ thấp < 5 GB (dọn tối đa mỗi giờ một lần); báo Zalo khi dọn xong vẫn < 2 GB; `*.tmp`/`*.tam` cũ hơn 1 giờ; `xkfb-*` cũ hơn 24 giờ; Chrome mồ côi kiểm mỗi 10 phút, SIGTERM rồi 5 giây sau SIGKILL.
- Dừng tiến trình theo đúng PID, không theo tên.
- Mọi hàm dọn nhận đường dẫn qua tham số (`data`, `home`, `tmp`) để test không đụng máy thật; lỗi dọn không được làm chết dịch vụ lịch.
- Commit từng task theo đường dẫn (`git commit … -- <tệp>`), không đẩy lên GitHub.

## Review Focus

1. Chrome đang mở hồ sơ lúc dọn → cache của Trang đó không bị xoá (Task 1, Task 2).
2. `config.json` hỏng hoặc không có Trang → không coi cache nào là "mồ côi", không xoá (Task 2).
3. Thư mục dữ liệu là symlink (`./data` → Application Support) → vẫn tìm đúng cache dưới `~/Library/Caches` (Task 1).
4. Chrome của người dùng hoặc công cụ khác (hồ sơ khác, hoặc tiến trình cha còn sống, hoặc Trang đang có khoá chạy) → không bao giờ bị dừng (Task 3).
5. `statfs` / `ps` lỗi → hàm trả null / mảng rỗng, không ném lỗi ra vòng lịch (Task 2, Task 3).

---

### Task 1: `rac-chrome.mjs` — biết chỗ cache, biết Chrome đang mở; trần cache từ gốc

**Files:**
- Create: `src/lib/rac-chrome.mjs`
- Modify: `src/lib/trinh-duyet.mjs` (dùng `dungLuong`, `chromeDangMo`, thêm tham số Chrome)
- Test: `tests/rac-chrome.test.mjs`, sửa `tests/ho-so.test.mjs`

**Interfaces:**
- Produces:
  - `CACHE = { tranByte: 157_286_400, nganSachByte: 314_572_800 }`
  - `dungLuong(p: string): number` — byte của tệp / thư mục (không theo symlink), không có → 0
  - `chromeDangMo(dirHoSo: string, { conSong? }): boolean` — đọc `SingletonLock` (symlink tới `<máy>-<pid>`); true khi pid còn sống hoặc đích không đọc ra pid; không có khoá hoặc pid chết → false
  - `gocCacheNgoai({ data, home }): string | null` — `<home>/Library/Caches/<phần sau Application Support>` khi đường dẫn thật của `data` nằm dưới `<home>/Library/Application Support/`; ngược lại null
  - `noiCache(ma, { data, home }): string[]` — `Default/Cache` và `Default/Code Cache` trong hồ sơ, cộng hai thư mục cùng tên dưới `gocCacheNgoai/ho-so/<ma>` (nếu có gốc ngoài)

- [ ] **Step 1: Viết test hỏng** trong `tests/rac-chrome.test.mjs` (HOME giả = thư mục tạm; `data = <HOME>/Library/Application Support/XK`):
  - `gocCacheNgoai` → `<HOME>/Library/Caches/XK`; `data` ngoài Application Support → `null`; `data` là symlink trỏ vào Application Support → vẫn ra `<HOME>/Library/Caches/XK`.
  - `noiCache('fb-a')` có đúng 4 đường dẫn: 2 trong hồ sơ, 2 dưới `Library/Caches/XK/ho-so/fb-a/Default/`.
  - `chromeDangMo`: không có `SingletonLock` → false; trỏ `may-${process.pid}` → true; trỏ `may-2147483646` → false; trỏ `khong-co-so` → true.
  - `dungLuong`: thư mục 2 tệp 4 KB + 8 KB → 12288; không có → 0.
- [ ] **Step 2: Chạy** `node --test tests/rac-chrome.test.mjs` → FAIL (không tìm thấy mô-đun).
- [ ] **Step 3: Viết `src/lib/rac-chrome.mjs`** theo Interfaces. So đường dẫn bằng `fs.realpathSync` cho cả `data` và `home` (thư mục tạm macOS là symlink `/var` → `/private/var`); `data` chưa tồn tại thì dùng nguyên văn.
- [ ] **Step 4: Sửa `trinh-duyet.mjs`:** bỏ `dungLuong` riêng, nhập từ `rac-chrome.mjs`; `donCacheHoSo` thay kiểm `lstat(SingletonLock)` bằng `chromeDangMo(dir)`; `moTrinhDuyet` thêm `` `--disk-cache-size=${CACHE.tranByte}` `` vào `args`.
- [ ] **Step 5: Sửa `tests/ho-so.test.mjs`:** test "Chrome đang mở" dùng `` `may-${process.pid}` ``; thêm test "khoá sót của Chrome đã chết (`may-2147483646`) → vẫn dọn" (`daDon === true`).
- [ ] **Step 6: Chạy** `node --test tests/rac-chrome.test.mjs tests/ho-so.test.mjs` → PASS.
- [ ] **Step 7: Commit** `Rác Chrome: biết chỗ cache ngoài hồ sơ, trần cache 150 MB, khoá sót không chặn dọn`.

### Task 2: Dọn cache web theo ngân sách, theo sức ép ổ, và cache / hồ sơ mồ côi

**Files:**
- Modify: `src/lib/rac-chrome.mjs`, `src/lib/don-rac.mjs`
- Test: `tests/rac-chrome.test.mjs`, `tests/don-rac.test.mjs`

**Interfaces:**
- Consumes: Task 1.
- Produces (rac-chrome):
  - `donCacheWeb({ data, home, dsMa, sach = false, dangMo = chromeDangMo }): { byte: number, chiTiet: string[] }` — `dsMa`: mảng mã Trang trong cấu hình hoặc `null` (không biết). Với mỗi mã có thư mục trong `ho-so/` (dữ liệu hoặc gốc ngoài): mã không thuộc `dsMa` (khi `dsMa` khác null và không rỗng) → xoá cả `gocCacheNgoai/ho-so/<ma>`, không đụng hồ sơ; hồ sơ đang mở → bỏ qua; còn lại xoá từng thư mục `noiCache` khi `sach` hoặc lớn hơn `CACHE.nganSachByte`.
  - `kichThuocCacheWeb({ data, home }): number`
  - `hoSoMoCoi({ data, dsMa }): { ma: string, byte: number }[]` — `dsMa` null / rỗng → `[]`
- Produces (don-rac):
  - `O_DIA = { thapByte: 5 * 2 ** 30, baoByte: 2 * 2 ** 30, moiGio: 1 }`
  - `oTrong(data): number` — `fs.statfsSync`, `bavail * bsize`
  - `donKhiOThap({ now, data, home, oTrong: fn }): null | { truoc: number, sau: number, byte: number, canBao: boolean }` — null khi ổ ≥ 5 GB, khi vừa dọn trong 1 giờ, hoặc khi đo ổ lỗi; ghi mốc `apLuc` vào `.don-rac.json` (giữ nguyên `luc`); ghi một dòng `[don-rac] ổ thấp: …` vào nhật ký; `canBao = sau < O_DIA.baoByte`
  - `dsMaCauHinh(data): string[] | null`

- [ ] **Step 1: Viết test hỏng** (`tests/rac-chrome.test.mjs`), dùng tệp thưa (`fs.truncateSync`) để giả thư mục > 300 MB không tốn ổ — đo `dungLuong` theo `size`:
  - ngân sách: `Cache` 400 MB bị xoá, `Code Cache` 100 MB còn; `chiTiet` có tên Trang.
  - `sach: true` xoá cả hai; `Default/Cookies` trong hồ sơ còn nguyên.
  - Trang đang mở (`dangMo` trả true) → không xoá gì kể cả `sach`.
  - mồ côi: `dsMa: ['fb-a']`, có cache ngoài của `fb-cu` → thư mục cache ngoài của `fb-cu` mất, hồ sơ `ho-so/fb-cu` (dữ liệu) còn; `dsMa: null` và `dsMa: []` → không xoá `fb-cu`.
  - `hoSoMoCoi({ dsMa: ['fb-a'] })` → `[{ ma: 'fb-cu', byte > 0 }]`.
- [ ] **Step 2: Viết test hỏng** (`tests/don-rac.test.mjs`): `donKhiOThap` với `oTrong` giả — 6 GB → null; 3 GB → xoá cache, trả `{ byte > 0 }`; gọi lại sau 30 phút → null; sau 61 phút → không null; `oTrong` ném lỗi → null; `oTrong` luôn trả 1 GB → `canBao === true`; `.don-rac.json` vẫn giữ `luc` cũ.
- [ ] **Step 3: Chạy cả hai tệp** → FAIL.
- [ ] **Step 4: Viết mã** theo Interfaces.
- [ ] **Step 5: Chạy** → PASS. **Commit** `Dọn cache web Chrome theo ngân sách và khi ổ thấp; xoá cache của Trang đã gỡ`.

### Task 3: Đồ mồ côi — tệp tạm dở dang, `xkfb-*` trong `$TMPDIR`, Chrome mất cha

**Files:**
- Modify: `src/lib/don-rac.mjs`, `src/lib/rac-chrome.mjs`
- Test: `tests/don-rac.test.mjs`, `tests/rac-chrome.test.mjs`

**Interfaces:**
- Produces (don-rac): `GIU` thêm `tamDoGio: 1, tamHeThongGio: 24`;
  `donTamDo({ data, now }): number` (số tệp `*.tmp` / `*.tam` cũ hơn 1 giờ đã xoá, ở gốc dữ liệu và thư mục con cấp một trừ `ho-so`);
  `donTamHeThong({ tmp, now }): { n: number, byte: number }` (mục tên `xkfb-*` cũ hơn 24 giờ).
- Produces (rac-chrome):
  - `timChromeMoCoi(psText: string, { data }): { pid: number, ma: string }[]` — dòng dạng `pid ppid command`; nhận khi `ppid === 1`, lệnh chứa `--user-data-dir=<data hoặc đường dẫn thật của data>/ho-so/<ma>` và không chứa ` --type=`.
  - `donChromeMoCoi({ data, ps, giet = process.kill, conSong, dangChay, cho = 5000 }): Promise<{ pid, ma }[]>` — bỏ Trang có `dangChay(ma)`; SIGTERM; chờ `cho` ms; còn sống thì SIGKILL; `ps` lỗi → `[]`. `ps` mặc định: `/bin/ps -axww -o pid=,ppid=,command=`.

- [ ] **Step 1: Viết test hỏng:**
  - `donTamDo`: `config.json.tmp` cũ 2 giờ và `nhip/x.tam` cũ 2 giờ bị xoá; `lich-nhip.json.tam` cũ 10 phút còn; `ho-so/fb-a/x.tmp` cũ 2 giờ còn.
  - `donTamHeThong`: `xkfb-cu` (25 giờ) mất, `xkfb-moi` (1 giờ) còn, `khac-cu` (25 giờ) còn.
  - `timChromeMoCoi` với 5 dòng: Chrome của ta ppid 1 → nhận; Chrome của ta ppid 4321 → bỏ; tiến trình con `--type=renderer` ppid 1 → bỏ; Chrome hồ sơ khác (`--user-data-dir=/Users/x/Library/Application Support/Google/Chrome`) ppid 1 → bỏ; dòng rác → bỏ.
  - `donChromeMoCoi`: `ps` giả 2 Chrome mồ côi (`fb-a`, `fb-b`), `dangChay` trả khoá cho `fb-b` → chỉ `giet(pidA, 'SIGTERM')`; `conSong` trả true sau khi chờ → thêm `giet(pidA, 'SIGKILL')`; `ps` ném lỗi → `[]`.
- [ ] **Step 2: Chạy** → FAIL. **Step 3: Viết mã.** **Step 4: Chạy** → PASS.
- [ ] **Step 5: Commit** `Dọn đồ mồ côi: tệp tạm dở dang, xkfb-* trong TMPDIR, Chrome mất cha`.

### Task 4: Gom vào `donRac` có báo cáo theo loại; gắn dịch vụ lịch, lệnh `don-rac`, hộp thoại app, README

**Files:**
- Modify: `src/lib/don-rac.mjs`, `src/lich.mjs`, `src/dieu-khien.mjs`, `macos/Kho.swift`, `README.md`
- Test: `tests/don-rac.test.mjs`

**Interfaces:**
- Consumes: Task 1–3.
- Produces: `donRac({ now, data, home, tmp, dangMo }): { truoc, sau, chiTiet: string[], tomTat: string[], canhBao: string[] }` — `truoc` / `sau` = dữ liệu (trừ `ho-so`) + cache web + `xkfb-*`; `tomTat` ba dòng cố định theo thứ tự `Nhật ký và tệp tạm: A MB → B MB`, `Cache Chrome: …`, `Thư mục tạm hệ thống: …`; `canhBao` một dòng cho mỗi hồ sơ mồ côi: `Hồ sơ của Trang đã gỡ: <ma> (N MB) — xoá tay nếu không dùng nữa`.
  `donRacMoiNgay({ now, ...thamSoDonRac })` chuyển tiếp tham số; `ghiKetQua` ghi thêm `canhBao`.

- [ ] **Step 1: Sửa test cũ + viết test mới** (`tests/don-rac.test.mjs`): mọi lời gọi `donRac` / `donRacMoiNgay` truyền `home` và `tmp` giả; `GIU` deepEqual thêm hai khoá mới; test mới "donRac: báo cáo theo loại" — có cache ngoài 400 MB (tệp thưa), `xkfb-cu` 25 giờ, hồ sơ `fb-cu` không trong cấu hình → `tomTat.length === 3`, `tomTat[1]` khớp `/^Cache Chrome: 4\d\d[.,]\d MB → 0[.,]0 MB$/`, `canhBao[0]` chứa `fb-cu`, `kq.truoc - kq.sau >= 400 * 2 ** 20`.
- [ ] **Step 2: Chạy** → FAIL. **Step 3: Viết mã `donRac`.** **Step 4: Chạy** → PASS.
- [ ] **Step 5: `src/lich.mjs`:** thay khối `donRacMoiNgay()` bằng `await donDep()` — hàm cục bộ, bọc `try/catch` từng phần: `donRacMoiNgay()`; `donKhiOThap()` → khi `canBao` thì `baoZalo(cfg đọc được hoặc undefined, 'Ổ đĩa chỉ còn X GB sau khi đã dọn cache của Xây Kênh Facebook — cần dọn máy.', { muc: 'warn', khoa: 'xkfb-o-day' })`; mỗi 10 phút `donChromeMoCoi()` → mỗi tiến trình bị dừng ghi `[don-rac] dừng Chrome mồ côi <ma> (pid N)`.
- [ ] **Step 6: `src/dieu-khien.mjs`** lệnh `don-rac`: sau `donRac()` gọi `await donChromeMoCoi()`, thêm dòng vào `chiTiet`; in JSON như cũ (thêm khoá mới).
- [ ] **Step 7: `macos/Kho.swift` `donRacNgay`:** câu hỏi nêu thêm "cache Chrome vượt 300 MB mỗi Trang, tệp tạm dở dang, Chrome mồ côi; không đụng đăng nhập"; `KQ` thêm `tomTat: [String]?`, `canhBao: [String]?`; thân thông báo = `tomTat` + `chiTiet` + `canhBao`, mỗi dòng một hàng. Kiểm bằng `swiftc -typecheck macos/*.swift -framework Cocoa -framework SwiftUI`.
- [ ] **Step 8: `README.md` mục "Dọn rác":** thêm các dòng mới vào bảng, đoạn "ổ thấp", và ghi rõ cache Chrome ≤ 150 MB mỗi Trang ở `~/Library/Caches/Xay Kenh Facebook/` là cố ý giữ.
- [ ] **Step 9: Chạy** `npm test` → toàn bộ PASS. **Commit** `Dọn rác thông minh: gom báo cáo theo loại, gắn lịch / lệnh / app, tài liệu`.

### Task 5: Bộ kiểm thử tự dọn thư mục tạm

**Files:**
- Create: `tests/don-tam.mjs`
- Modify: `package.json` (`"test": "node --import ./tests/don-tam.mjs --test tests/*.test.mjs"`)

- [ ] **Step 1:** Đếm `ls "$TMPDIR" | grep -c '^xkfb-'` trước, chạy `npm test`, đếm sau → số tăng (hiện trạng hỏng).
- [ ] **Step 2: Viết `tests/don-tam.mjs`:** bọc `fs.mkdtempSync` (đối tượng mặc định của `node:fs`, gọi `syncBuiltinESMExports`) để ghi lại thư mục tạo ra; `process.on('exit')` xoá từng thư mục đó (`recursive`, `force`).
- [ ] **Step 3:** Đếm lại trước / sau `npm test` → không tăng; test vẫn PASS.
- [ ] **Step 4: Commit** `Bộ kiểm thử tự xoá thư mục tạm của mình`.

### Task 6: Kiểm trên máy thật

- [ ] **Step 1:** Chờ không có lượt chạy; `XKFB_DATA="$HOME/Library/Application Support/Xay Kenh Facebook" node src/dieu-khien.mjs don-rac` → JSON có `tomTat`, cache Chrome giảm khoảng 2 GB; `Cookies` của 3 hồ sơ còn nguyên; `du -sh ~/Library/Caches/"Xay Kenh Facebook"`.
- [ ] **Step 2:** Cài bản mới vào app (`bash macos/cai-dat.sh` — tự chờ lượt đang chạy) **chỉ khi người dùng đồng ý**; sau vài lượt đo lại cache từng Trang quanh 150 MB.
