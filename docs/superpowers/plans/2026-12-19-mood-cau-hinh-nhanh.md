# Mood — bộ cấu hình nhanh — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Page picks a named "mood" (a pack of intensity numbers) and runs with that mood's limits; editing a mood changes every Page using it; single fields can still be overridden per Page.

**Architecture:**
- The engine resolves moods in one place: `docCauHinh()` calls a pure `apMood(cfg)` that overwrites the mood-governed fields of each Page in memory. Everything downstream (`dsNguon`, `tranNgay`, `hanMuc`, rhythm scheduler, MCP) is unchanged.
- Built-in moods live in one JSON file, `src/mood-san.json`, read by both the engine and the macOS app (the app ships the engine folder). This replaces the spec's "app gets built-in numbers from the `mood` command": same intent (no number table copied into Swift), but synchronous.
- Every write that touches a mood also writes the real numbers into the Page's own fields, so removing a mood, a deleted mood, or a downgrade all keep the numbers the user saw.
- The app keeps real numbers in its form state plus an explicit `chinhRieng` list; one `apMood()` normaliser is re-run after load and after every mood edit.

**Tech Stack:** Node 22 ESM, node:test, SwiftUI/AppKit (single `swiftc macos/*.swift` build).

**Spec:** `docs/superpowers/specs/2026-12-19-mood-cau-hinh-nhanh-design.md`

## Global Constraints

- Mood-governed fields, exactly:

  | Where | Fields |
  |---|---|
  | Page | `tranNgay.binhLuan`, `tranNgay.camXuc`, `tranNgay.ghe` |
  | `bang-tin` | `moiLuot.cuon`, `moiLuot.binhLuan`, `moiLuot.camXuc`, `moiNgay.binhLuan`, `moiNgay.camXuc` |
  | `nhom` | `moiLuot.cuon`, `moiLuot.binhLuan`, `moiLuot.camXuc`, `moiLuot.ghe`, `moiNgay.binhLuan`, `moiNgay.camXuc`, `moiNgay.ghe`, `diemToiThieu`, `diemBinhLuan` |
  | `nhom-feed` | `moiLuot.cuon`, `moiLuot.binhLuan`, `moiLuot.camXuc`, `moiNgay.binhLuan`, `moiNgay.camXuc`, `diemToiThieu`, `diemBinhLuan` |
  | `bai-minh` | `moiLuot.ghe`, `moiNgay.ghe` |

- Override paths: `tranNgay.<k>` and `nguon.<source id>.<field>` (e.g. `nguon.nhom-1.moiNgay.binhLuan`). A legacy Page (no `nguon` array) uses `nguon.bang-tin.<field>`, mapped onto the Page's top-level `moiLuot` / `moiNgay`.
- Mood ceiling for `tranNgay` taken from a mood: 40 `binhLuan`, 100 `camXuc`, 30 `ghe`. Overridden fields are not clamped.
- Built-in mood codes and names: `khoi-dong` "Khởi động", `deu-dan` "Đều đặn", `tang-toc` "Tăng tốc", `nghi` "Nghỉ". Numbers: the table in the spec, section "Bốn mood có sẵn", is authoritative.
- `trang[].mood` missing or `""` = no mood. A Page without a mood must behave exactly as before this change.
- A mood value counts only if it is a finite number ≥ 0; anything else means "this field keeps the Page's own number". No mood input may throw out of `docCauHinh()`.
- An entry in `cfg.mood` counts when it is a plain object whose `ma` is a non-empty string (`ten` defaults to `ma`); anything else in the array is skipped. An entry with the same `ma` as a built-in replaces it wholesale (no merge).
- The result of `docCauHinh()` is never passed to a writer. Writers use `ghiCauHinh()` (raw file).
- `./data` is a symlink to the **live** data folder of the running app. Tests use temp dirs (see how `tests/trang-thai.test.mjs` sets `XKFB_DATA`). Never run a writing command without `XKFB_DATA` pointing at a scratch copy. Never run `macos/cai-dat.sh` (it replaces the running app) — that is the user's step.
- The repo is public: no keys, names or personal paths. Commit by path; `_thu-tham-gia.tmp.mjs` in the working tree is someone else's, leave it.
- Identifiers follow the codebase: Vietnamese without diacritics, camelCase.

## Review Focus

1. **Hand-edited `cfg.mood` with the wrong shape** (a string, `null` entries, text where numbers go): the scheduler must keep running and affected fields keep the Page's numbers. → Task 1, test "dạng sai không làm vỡ".
2. **Page points at a mood that no longer exists:** Page runs with its own numbers and is flagged, never with zeros. → Task 1, test "mood không còn".
3. **`chinhRieng` is not an array, or names a source that was deleted:** ignored, no crash, not counted. → Task 1, same test as 1.
4. **Mood lowered mid-day below what was already done today:** remaining limit is 0, never negative, and the source counts as finished. → Task 2, test "đổi mood giữa ngày".
5. **Quick switch from the menu bar while the Config form has unsaved edits:** the next Lưu must not silently put the old mood back. → Task 6, `sauGhiNgoai()` and its manual check.

---

### Task 1: Mood core — built-ins, lookup, validation, resolution

**Files:**
- Create: `src/mood-san.json`, `src/lib/mood.mjs`
- Test: `tests/mood.test.mjs`

**Interfaces:**
- Consumes: nothing from the project (`mood.mjs` imports only `node:fs`, `node:path`, `node:url` — `chung.mjs` will import it, so it must not import `chung.mjs` or `nguon.mjs`).
- Produces:
  - `TRAN_MOOD = { binhLuan: 40, camXuc: 100, ghe: 30 }`
  - `O_MOOD: { 'bang-tin': string[], nhom: string[], 'nhom-feed': string[], 'bai-minh': string[] }` — the field lists above
  - `MOOD_SAN: Mood[]` — parsed `src/mood-san.json`
  - `MOOD = Symbol.for('xkfb.mood')`
  - `docO(obj, 'moiLuot.cuon') → any`, `ghiO(obj, 'moiLuot.cuon', v)` (creates the intermediate object)
  - `dsMood(cfg) → Array<Mood & { san: boolean, daSua: boolean }>` — built-ins first in file order, then custom; invalid entries dropped
  - `timMood(cfg, ma) → Mood | null`
  - `kiemMood(m) → string[]` (Vietnamese error lines, empty = valid)
  - `apMood(cfg) → cfg` — mutates; sets `trang[MOOD] = { ma, ten, mat, chinhRieng }` on every Page that has a mood (`ten` = `ma` and `mat: true` when not found; `chinhRieng` = number of override paths that matched a governed field of an existing source)
  - `Mood = { ma, ten, moTa, tranNgay: {binhLuan,camXuc,ghe}, nguon: { [loai]: { moiLuot?, moiNgay?, diemToiThieu?, diemBinhLuan? } } }`

- [ ] **Step 1: Write `src/mood-san.json`** — an array of the four moods in the order khoi-dong, deu-dan, tang-toc, nghi, shaped like the `mood` example in the spec's "Dữ liệu" section, numbers from the spec table. `moTa`: the "Dùng khi" row of the table.

- [ ] **Step 2: Write the failing tests** in `tests/mood.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MOOD_SAN, MOOD, TRAN_MOOD, O_MOOD, dsMood, timMood, kiemMood, apMood } from '../src/lib/mood.mjs';

const cfg = (them = {}) => ({
  trang: [{
    ma: 'fb-a', ten: 'A', mood: 'deu-dan', ...them,
    tranNgay: { binhLuan: 40, camXuc: 50, ghe: 15 },
    nguon: [
      { id: 'bang-tin', loai: 'bang-tin', moiLuot: { cuon: 10, binhLuan: 3, camXuc: 6 }, moiNgay: { binhLuan: 8, camXuc: 15 } },
      { id: 'nhom-1', loai: 'nhom', url: 'https://www.facebook.com/groups/1', moiNgay: { binhLuan: 25, camXuc: 30, ghe: 10 } },
      { id: 'nhom-2', loai: 'nhom', url: 'https://www.facebook.com/groups/2' },
      { id: 'bai-minh', loai: 'bai-minh', moiLuot: { ghe: 4 }, moiNgay: { ghe: 15 } },
    ],
  }],
});
const nguon = (c, id) => c.trang[0].nguon.find((n) => n.id === id);

test('mood có sẵn: 4 mood, đúng mã, hợp lệ', () => {
  assert.deepEqual(MOOD_SAN.map((m) => m.ma), ['khoi-dong', 'deu-dan', 'tang-toc', 'nghi']);
  assert.deepEqual(timMood({}, 'tang-toc').tranNgay, { binhLuan: 40, camXuc: 60, ghe: 15 });
  assert.deepEqual(timMood({}, 'nghi').nguon['bai-minh'], { moiLuot: { ghe: 0 }, moiNgay: { ghe: 0 } });
  for (const m of MOOD_SAN) assert.deepEqual(kiemMood(m), []);
  for (const m of MOOD_SAN) assert.deepEqual(Object.keys(m.nguon).sort(), Object.keys(O_MOOD).sort());
});

test('apMood: Trang không mood giữ nguyên', () => {
  const c = cfg({ mood: undefined });
  const truoc = structuredClone(c);
  assert.deepEqual(apMood(c), truoc);
  assert.equal(c.trang[0][MOOD], undefined);
});

test('apMood: lấy số của mood cho mọi ô mood quản', () => {
  const c = apMood(cfg());
  assert.deepEqual(c.trang[0].tranNgay, { binhLuan: 20, camXuc: 40, ghe: 10 });
  assert.deepEqual(nguon(c, 'nhom-1').moiNgay, { binhLuan: 8, camXuc: 15, ghe: 4 });
  assert.deepEqual(nguon(c, 'nhom-2').moiLuot, { cuon: 8, binhLuan: 2, camXuc: 5, ghe: 2 });
  assert.equal(nguon(c, 'nhom-2').diemBinhLuan, 8);
  assert.equal(nguon(c, 'bai-minh').moiNgay.ghe, 8);
  assert.equal(nguon(c, 'nhom-1').url, 'https://www.facebook.com/groups/1');
  assert.deepEqual(c.trang[0][MOOD], { ma: 'deu-dan', ten: 'Đều đặn', mat: false, chinhRieng: 0 });
});

test('apMood: ô chỉnh riêng giữ số của Trang', () => {
  const c = apMood(cfg({ chinhRieng: ['tranNgay.binhLuan', 'nguon.nhom-1.moiNgay.binhLuan'] }));
  assert.equal(c.trang[0].tranNgay.binhLuan, 40);
  assert.equal(c.trang[0].tranNgay.camXuc, 40);
  assert.deepEqual(nguon(c, 'nhom-1').moiNgay, { binhLuan: 25, camXuc: 15, ghe: 4 });
  assert.equal(nguon(c, 'nhom-2').moiNgay.binhLuan, 8);
  assert.equal(c.trang[0][MOOD].chinhRieng, 2);
});

test('apMood: mood không còn → giữ số của Trang, đánh dấu', () => {
  const c = cfg({ mood: 'khong-co' });
  const truoc = structuredClone(c);
  apMood(c);
  assert.deepEqual(JSON.parse(JSON.stringify(c)), truoc); // qua JSON: deepEqual so cả khoá Symbol
  assert.deepEqual(c.trang[0][MOOD], { ma: 'khong-co', ten: 'khong-co', mat: true, chinhRieng: 0 });
});

test('apMood: mục trong cfg.mood thay hẳn mood có sẵn; thiếu ô thì Trang giữ số', () => {
  const c = cfg();
  c.mood = [{ ma: 'deu-dan', ten: 'Đều đặn', tranNgay: { binhLuan: 12 } }];
  apMood(c);
  assert.deepEqual(c.trang[0].tranNgay, { binhLuan: 12, camXuc: 50, ghe: 15 });
  assert.equal(nguon(c, 'nhom-1').moiNgay.binhLuan, 25);
});

test('apMood: trần lấy từ mood bị chặn ở 40 / 100 / 30', () => {
  const c = cfg({ mood: 'qua-tay' });
  c.mood = [{ ma: 'qua-tay', ten: 'Quá tay', tranNgay: { binhLuan: 90, camXuc: 500, ghe: 99 } }];
  apMood(c);
  assert.deepEqual(c.trang[0].tranNgay, TRAN_MOOD);
});

test('apMood: dạng sai không làm vỡ', () => {
  for (const mood of ['x', 7, null, [null, 5, 'a', { ma: 'deu-dan', tranNgay: { binhLuan: 'nhiều', camXuc: -3 }, nguon: 'sai' }]]) {
    for (const chinhRieng of ['abc', [5, null, 'nguon.khong-co.moiNgay.ghe', 'tranNgay.khong']]) {
      const c = cfg({ chinhRieng });
      c.mood = mood;
      assert.doesNotThrow(() => apMood(c));
      assert.equal(c.trang[0][MOOD].chinhRieng, 0);
    }
  }
  const c = cfg();
  c.mood = [{ ma: 'deu-dan', ten: 'Đ', tranNgay: { binhLuan: 'nhiều', camXuc: -3 } }];
  apMood(c);
  assert.deepEqual(c.trang[0].tranNgay, { binhLuan: 40, camXuc: 50, ghe: 15 });
  assert.doesNotThrow(() => apMood({}));
  assert.doesNotThrow(() => apMood({ trang: 'sai' }));
});

test('apMood: Trang kiểu cũ dùng khối bảng tin', () => {
  const c = { trang: [{ ma: 'fb-c', mood: 'deu-dan', chinhRieng: ['nguon.bang-tin.moiNgay.camXuc'],
    moiLuot: { cuon: 9, binhLuan: 2, camXuc: 5 }, moiNgay: { binhLuan: 7, camXuc: 18 } }] };
  apMood(c);
  assert.deepEqual(c.trang[0].moiLuot, { cuon: 10, binhLuan: 3, camXuc: 6 });
  assert.deepEqual(c.trang[0].moiNgay, { binhLuan: 8, camXuc: 18 });
  assert.equal(c.trang[0].nguon, undefined);
});

test('dsMood: có sẵn trước, tự tạo sau, đánh dấu đã sửa', () => {
  assert.deepEqual(dsMood({}).map((m) => [m.ma, m.san, m.daSua]),
    [['khoi-dong', true, false], ['deu-dan', true, false], ['tang-toc', true, false], ['nghi', true, false]]);
  const ds = dsMood({ mood: [{ ma: 'deu-dan', ten: 'Đều', tranNgay: {} }, { ma: 'cua-toi', ten: 'Của tôi', tranNgay: {} }, 'rác'] });
  assert.deepEqual(ds.map((m) => [m.ma, m.san, m.daSua]).slice(1), [['deu-dan', true, true], ['tang-toc', true, false], ['nghi', true, false], ['cua-toi', false, false]]);
  assert.equal(ds[1].ten, 'Đều');
});

test('kiemMood: mã sai, vượt trần, số âm', () => {
  assert.equal(kiemMood({ ma: 'Sai Mã', ten: 'x', tranNgay: {} }).length, 1);
  assert.equal(kiemMood({ ma: 'a', ten: '', tranNgay: {} }).length, 1);
  assert.equal(kiemMood({ ma: 'a', ten: 'A', tranNgay: { binhLuan: 41 } }).length, 1);
  assert.equal(kiemMood({ ma: 'a', ten: 'A', tranNgay: {}, nguon: { nhom: { moiLuot: { cuon: -1 } } } }).length, 1);
});
```

- [ ] **Step 3: Run to verify failure**

Run: `node --import ./tests/don-tam.mjs --test tests/mood.test.mjs`
Expected: FAIL, cannot find module `src/lib/mood.mjs`.

- [ ] **Step 4: Implement `src/lib/mood.mjs`** with the Produces signatures. `kiemMood`: `ma` matches `/^[a-z0-9-]+$/`, `ten` non-empty, every present number finite ≥ 0, `tranNgay` within `TRAN_MOOD`.

- [ ] **Step 5: Run to verify pass** — same command, expected: all tests pass.

- [ ] **Step 6: Commit**

```bash
git add -- src/mood-san.json src/lib/mood.mjs tests/mood.test.mjs
git commit -m "Mood: mood có sẵn, tra cứu, kiểm hợp lệ, tính con số thật" -- src/mood-san.json src/lib/mood.mjs tests/mood.test.mjs
```

### Task 2: Engine reads config through moods

**Files:**
- Modify: `src/lib/chung.mjs` (`docCauHinh`)
- Test: `tests/mood-chay.test.mjs`

**Interfaces:**
- Consumes: `apMood(cfg)` from Task 1.
- Produces: `docCauHinh()` returns a config whose Pages already carry real numbers and `trang[Symbol.for('xkfb.mood')]`.

- [ ] **Step 1: Write the failing tests** (temp `XKFB_DATA` with a `config.json`, same setup style as `tests/trang-thai.test.mjs`). Config: `keuGoiCheo: { bat: true, moiNgay: 15, nhom: ['https://www.facebook.com/groups/9'] }`, one Page `fb-a` (`ten: 'A'`, `bat: true`) with `mood: 'nghi'`, `tranNgay: { binhLuan: 40, camXuc: 50, ghe: 15 }` and a `bang-tin` source with `moiNgay: { binhLuan: 8, camXuc: 15 }`.

```js
test('docCauHinh áp mood: trần, nguồn, kêu gọi chéo đi theo', () => {
  const t = docCauHinh().trang[0];
  assert.deepEqual(tranNgay(t), { binhLuan: 0, camXuc: 10, ghe: 0 });
  assert.deepEqual(layNguon(t, 'bang-tin').moiNgay, { binhLuan: 0, camXuc: 10 });
  const cheo = layNguon(t, 'keu-goi-cheo');
  assert.equal(cheo.moiNgay.binhLuan, 0);
  assert.equal(conViec(cheo, hanMuc(t, cheo, [])), false);
});

test('mood Đều đặn: kêu gọi chéo = min(15, 65% của 20)', () => {
  ghiCauHinh((c) => (c.trang[0].mood = 'deu-dan'));
  assert.equal(layNguon(docCauHinh().trang[0], 'keu-goi-cheo').moiNgay.binhLuan, 13);
});

test('ghiCauHinh không ghi ngược con số đã tính', () => {
  ghiCauHinh((c) => (c.headless = false));
  const tho = JSON.parse(fs.readFileSync(path.join(DATA, 'config.json'), 'utf-8'));
  assert.deepEqual(tho.trang[0].tranNgay, { binhLuan: 40, camXuc: 50, ghe: 15 });
});

test('đổi mood giữa ngày: hạn mới thấp hơn số đã làm → còn 0, nguồn coi là đủ', () => {
  ghiCauHinh((c) => (c.trang[0].mood = 'khoi-dong'));
  const t = docCauHinh().trang[0];
  const now = new Date();
  const dong = (loai, n) => Array.from({ length: n }, () => ({ ts: now.toISOString(), trang: 'fb-a', loai, nguon: 'bang-tin' }));
  const bt = layNguon(t, 'bang-tin');
  const han = hanMuc(t, bt, [...dong('binh_luan', 10), ...dong('cam_xuc', 25)], now);
  assert.deepEqual([han.binhLuan, han.camXuc, han.tran.binhLuan, han.tran.camXuc], [0, 0, 0, 0]);
  assert.equal(conViec(bt, han), false);
});
```

- [ ] **Step 2: Run to verify failure** — `node --import ./tests/don-tam.mjs --test tests/mood-chay.test.mjs`; expected: first test fails (`tranNgay` is still 40/50/15).
- [ ] **Step 3: In `docCauHinh()`, call `apMood(cfg)` right after `JSON.parse`,** before the `keuGoiCheo` symbol is attached.
- [ ] **Step 4: Run `npm test`** — expected: the new file passes and no existing test regresses.
- [ ] **Step 5: Commit** `src/lib/chung.mjs tests/mood-chay.test.mjs` — "Bộ máy đọc cấu hình qua mood".

### Task 3: Changing a Page's mood — command, status, MCP, log

**Files:**
- Create: `src/lib/mood-doi.mjs`
- Modify: `src/dieu-khien.mjs`, `src/lib/mcp-cong-cu.mjs` (`cauHinhChe`), `src/lich.mjs`, `src/lib/don-rac.mjs` (comment only)
- Test: `tests/mood-doi.test.mjs`; extend `tests/trang-thai.test.mjs`

**Interfaces:**
- Consumes: `apMood`, `timMood`, `dsMood`, `O_MOOD`, `MOOD`, `docO`, `ghiO` (Task 1); `dsNguon`, `tranNgay` from `nguon.mjs`.
- Produces (`src/lib/mood-doi.mjs`):
  - `soMood(trangDaTinh) → { [path]: number }` — every governed path of a resolved Page with its real number, defaults filled; the virtual `keu-goi-cheo` source excluded.
  - `nhanO(path, trang) → string` — label parts joined by ` · `: `Trần ngày` / `Bảng tin` / `Nhóm <ten or id>` / `Feed nhóm` / `Người bình luận bài Trang`; then `mỗi lượt` / `mỗi ngày`; then `cuộn` / `bình luận` / `cảm xúc` / `ghé`; `diemToiThieu` → `điểm chọn bài`, `diemBinhLuan` → `điểm bình luận`. Example: `Trần ngày · bình luận`, `Nhóm nhom-1 · mỗi ngày · ghé`.
  - `doiMood(cfgTho, maTrang, maMood) → { ma, ten, truoc, sau, thayDoi: [{ o, nhan, truoc, sau }], giu: [{ o, nhan }] }` — mutates the **raw** config. `maMood === 'khong'` removes the mood. `truoc` / `sau` are mood names or `null`. Throws `Không có mood "<ma>"` for an unknown mood; unknown Page throws as `layTrang` does.
  - `ghiDoiMood(cfgDaTinh, { tep = <DATA>/mood-hien.json, ghi = <chung.ghi> } = {}) → number` — takes a resolved config; compares each Page's mood code with the state file (`{ [maTrang]: { ma, ten } }`, so the old name survives a deleted mood), logs `[<ma>] mood: <tên trước | không> → <tên sau | không>` per change, rewrites the file, returns the number of lines logged. First run (no file) logs nothing.
- Produces (`src/dieu-khien.mjs`):
  - `lenhMood(thamSo: string[]) → object` — `[]` → `{ mood: dsMood(cfg) (+ `goc` = built-in original when `daSua`), trang: [{ ma, ten, mood, chinhRieng }] }`; `[<maTrang> | '--tat-ca', <maMood> | 'khong', '--xem'?]` → array of `doiMood` results; without `--xem` it calls `ghiDoiMood(docCauHinh())` (seeds the state file), writes with `ghiCauHinh`, then calls `ghiDoiMood(docCauHinh())` again (logs the change). Validation happens before any write: with `--tat-ca`, one bad mood code changes no Page.
  - `trangThai().trang[i].mood` = `{ ma, ten, mat, chinhRieng }` or `null`.
  - `trangThai().trang[i].camXucToiDa` / `binhLuanToiDa` = the Page's real daily ceiling (`tranNgay(t)`); for a legacy Page (no `nguon` array) the smaller of that ceiling and its `bang-tin` daily limit.

- [ ] **Step 1: Write the failing tests** (`tests/mood-doi.test.mjs`; set `XKFB_DATA` to a temp dir before importing, as `tests/trang-thai.test.mjs` does; `tho()` returns a fresh raw config = a copy of Task 1's `cfg()` fixture plus a second Page `{ ma: 'fb-b', ten: 'B', bat: true, mood: 'nghi', tranNgay: { binhLuan: 15, camXuc: 40, ghe: 10 }, nguon: [{ id: 'bang-tin', loai: 'bang-tin' }] }`):

```js
test('soMood: đủ ô, điền mặc định', () => {
  const s = soMood(apMood(tho()).trang[0]);
  assert.equal(s['tranNgay.binhLuan'], 20);
  assert.equal(s['nguon.nhom-2.moiNgay.binhLuan'], 8);
  assert.equal(Object.keys(s).length, 3 + 5 + 9 + 9 + 2);
});

test('doiMood: đổi sang Tăng tốc, ghi số thật vào Trang', () => {
  const c = tho();
  const kq = doiMood(c, 'fb-a', 'tang-toc');
  assert.equal(kq.truoc, 'Đều đặn'); assert.equal(kq.sau, 'Tăng tốc');
  assert.deepEqual(kq.thayDoi.find((x) => x.o === 'tranNgay.binhLuan'), { o: 'tranNgay.binhLuan', nhan: 'Trần ngày · bình luận', truoc: 20, sau: 40 });
  assert.equal(c.trang[0].mood, 'tang-toc');
  assert.deepEqual(c.trang[0].tranNgay, { binhLuan: 40, camXuc: 60, ghe: 15 });
  assert.deepEqual(c.trang[0].nguon.find((n) => n.id === 'nhom-2').moiNgay, { binhLuan: 25, camXuc: 30, ghe: 8 });
});

test('doiMood: giữ ô chỉnh riêng', () => {
  const c = tho(); c.trang[0].chinhRieng = ['tranNgay.binhLuan']; c.trang[0].tranNgay.binhLuan = 33;
  const kq = doiMood(c, 'fb-a', 'tang-toc');
  assert.equal(c.trang[0].tranNgay.binhLuan, 33);
  assert.deepEqual(kq.giu, [{ o: 'tranNgay.binhLuan', nhan: 'Trần ngày · bình luận' }]);
  assert.equal(kq.thayDoi.some((x) => x.o === 'tranNgay.binhLuan'), false);
});

test('doiMood khong: bỏ mood, giữ con số đang chạy, xoá chinhRieng', () => {
  const c = tho(); c.trang[1].chinhRieng = ['tranNgay.camXuc'];
  const kq = doiMood(c, 'fb-b', 'khong');
  assert.equal('mood' in c.trang[1], false);
  assert.equal('chinhRieng' in c.trang[1], false);
  assert.equal(c.trang[1].tranNgay.binhLuan, 0);
  assert.deepEqual(kq.thayDoi, []); assert.equal(kq.sau, null);
});

test('doiMood: mood hoặc Trang lạ thì báo lỗi, không sửa gì', () => {
  const c = tho(); const truoc = structuredClone(c);
  assert.throws(() => doiMood(c, 'fb-a', 'khong-co'), /Không có mood/);
  assert.throws(() => doiMood(c, 'fb-x', 'nghi'));
  assert.deepEqual(c, truoc);
});

test('ghiDoiMood: lần đầu im lặng, đổi thì ghi đúng một dòng', () => {
  const dong = []; const tuy = { tep: path.join(tam, 'mood-hien.json'), ghi: (s) => dong.push(s) };
  assert.equal(ghiDoiMood(apMood(tho()), tuy), 0);
  const c = tho(); doiMood(c, 'fb-a', 'tang-toc'); doiMood(c, 'fb-b', 'khong');
  assert.equal(ghiDoiMood(apMood(c), tuy), 2);
  assert.deepEqual(dong, ['[fb-a] mood: Đều đặn → Tăng tốc', '[fb-b] mood: Nghỉ → không']);
  assert.equal(ghiDoiMood(apMood(c), tuy), 0);
});
```

Also in `tests/mood-doi.test.mjs`, with `tho()` written to `<XKFB_DATA>/config.json`:
- `lenhMood([])` → `mood.length === 4`, and `trang` deepEqual `[{ ma: 'fb-a', ten: 'A', mood: 'deu-dan', chinhRieng: 0 }, { ma: 'fb-b', ten: 'B', mood: 'nghi', chinhRieng: 0 }]`.
- `lenhMood(['fb-a', 'nghi', '--xem'])` returns one result and leaves `config.json` byte-identical.
- `trangThai().trang` for `fb-b`: `mood` deepEqual `{ ma: 'nghi', ten: 'Nghỉ', mat: false, chinhRieng: 0 }`, `binhLuanToiDa === 0`, `camXucToiDa === 10`.
- `cauHinhChe(docCauHinh()).trang[1].moodDangDung` deepEqual the same object.
- `assert.throws(() => lenhMood(['--tat-ca', 'khong-co']))` and the file is unchanged.
- `lenhMood(['--tat-ca', 'tang-toc'])` returns two results; every Page in the file has `mood: 'tang-toc'`; `chay.log` in the temp dir contains `[fb-a] mood: Đều đặn → Tăng tốc` and `[fb-b] mood: Nghỉ → Tăng tốc`.

In `tests/trang-thai.test.mjs` add to an existing `fb-a` test: `mood === null`, `binhLuanToiDa === 12`, `camXucToiDa === 30` (its `tranNgay`); the legacy Page keeps `binhLuanToiDa === 8` and gains `camXucToiDa === 20`.

- [ ] **Step 2: Run to verify failure** — `node --import ./tests/don-tam.mjs --test tests/mood-doi.test.mjs`; expected: module not found.
- [ ] **Step 3: Implement `src/lib/mood-doi.mjs`.** `doiMood` algorithm (the tests do not fully pin it): validate first; `truocSo = soMood(Page in apMood(structuredClone(cfgTho)))`; set or delete `mood` on the raw Page (delete also removes `chinhRieng`); `sauSo` = `soMood` of the Page in a fresh resolved clone, or `truocSo` when removing; write every `sauSo` value into the raw Page with `ghiO` (legacy Page: into top-level `moiLuot` / `moiNgay`); `thayDoi` = paths whose value differs; `giu` = the Page's override paths that exist in `sauSo`.
- [ ] **Step 4: Wire it in.**
  - `dieu-khien.mjs`: export `lenhMood`; add `case 'mood'` printing `JSON.stringify(lenhMood(process.argv.slice(3)))` (errors propagate like the other commands'); add the command to the header comment and to the usage line of `default:`. In `trangThai()`: add `mood`, and replace the raw `t.moiNgay?.camXuc ?? 20` / `t.moiNgay?.binhLuan ?? 8` with the rule in Produces.
  - `cauHinhChe`: copy `trang[MOOD]` into `moodDangDung` (symbols do not survive `structuredClone`).
  - `lich.mjs`: call `ghiDoiMood(cfg)` right after `docCauHinh()` in the loop, inside its own try/catch that logs `[lich] mood: <message>`.
  - Confirm `src/lib/don-rac.mjs` does not delete `mood-hien.json` (it removes by named pattern); add it to that module's keep-list comment.
- [ ] **Step 5: Run `npm test`** — expected: all pass.
- [ ] **Step 6: Commit** the changed source and test paths — "Đổi mood: lệnh mood, tình trạng, MCP, nhật ký".

### Task 4: App model — moods in the config model

**Files:**
- Create: `macos/Mood.swift`
- Modify: `macos/CauHinh.swift` (`TrangCH`, `CauHinh`, `CauHinh.doc()`, `loi`, `canhBao`), `macos/Kho.swift` (`TrangTT`)

**Interfaces:**
- Consumes: `src/mood-san.json` at `MoiTruong.thuMucMay + "/src/mood-san.json"`; the status JSON field `mood` from Task 3.
- Produces:

```swift
struct MoodCH: Codable, Hashable, Identifiable {
    var ma = "", ten = "", moTa = ""
    var tranNgay = TranNgayCH()
    var nguon: [String: NguonCH] = [:]      // khoá = loại nguồn; chỉ dùng các ô số mood quản
    var thieu: Set<String> = []             // ô mood không đặt: "tranNgay.ghe", "nhom.moiLuot.cuon"… (mood sửa tay thiếu ô)
    var id: String { ma }
}
struct OMood { let khoa: String; let nhan: String; let kp: WritableKeyPath<NguonCH, Int>; let toiDa: Int }
enum Mood {
    static let loai: [(ma: String, ten: String)]                       // bang-tin, nhom, nhom-feed, bai-minh
    static let tran: [(khoa: String, nhan: String, kp: WritableKeyPath<TranNgayCH, Int>, toiDa: Int)]  // 40 / 100 / 30
    static func o(_ loai: String) -> [OMood]                           // khoa như bộ máy: "moiLuot.cuon"…
    static let san: [MoodCH]                                           // đọc mood-san.json một lần; lỗi đọc → []
}
extension TrangCH { func duongDan(_ n: NguonCH, _ o: OMood) -> String }   // "nguon.<id>.<khoa>"
extension CauHinh {
    var dsMood: [MoodCH]                    // có sẵn (mục trùng mã trong `mood` thắng) rồi tới tự tạo
    func timMood(_ ma: String) -> MoodCH?
    func laSan(_ ma: String) -> Bool
    mutating func apMood()                  // cùng quy tắc với apMood của bộ máy, trên các ô của biểu mẫu
    mutating func luuThanhMood(trang i: Int, ma: String, ten: String)
}
struct MoodTT: Codable, Hashable { let ma: String; let ten: String; let mat: Bool; let chinhRieng: Int }
```

  `TrangCH` gains `var mood = ""` and `var chinhRieng: [String] = []`; `CauHinh` gains `var mood: [MoodCH] = []`; `TrangTT` gains `let mood: MoodTT?`.

- [ ] **Step 1: Write `macos/Mood.swift`.** `MoodCH` JSON shape is the engine's (`nguon.<loai>.moiLuot` / `moiNgay` / `diemToiThieu` / `diemBinhLuan`): decode each block starting from `NguonCH.moi(loai)`, encode only that type's governed keys. A governed field that is absent, not a number or negative in the file goes into `thieu`; `apMood()` skips those fields (the Page keeps its number, as in the engine), the encoder leaves them out, and editing the field in the Mood screen removes it from `thieu`. Moods created in the app have an empty `thieu`. `apMood()`: for every Page whose mood is found, every governed field **not** in `chinhRieng` takes the mood's number (ceiling 40 / 100 / 30 on `tranNgay`); then drop from `chinhRieng` any path that is not a governed field of an existing source, or whose value now equals the mood's. `luuThanhMood`: build the mood from the Page's current numbers (first source of each type), append to `mood`, set the Page's `mood`, and set `chinhRieng` to exactly the governed paths whose value differs from the new mood — no number of the Page changes.
- [ ] **Step 2: Extend the model in `CauHinh.swift`.** Decode / encode the three new keys (`chinhRieng` encoded sorted; `mood: ""` and `chinhRieng: []` when the Page has none, so the merge in `ghi()` clears old values). `CauHinh.doc()` calls `apMood()` on the decoded value before returning, so `goc` and `ch` start equal. `loi`: mood code format, duplicate codes inside `mood`, empty name, `tranNgay` above 40 / 100 / 30. `canhBao`: `"<Trang>: mood “<mã>” không còn — Trang đang chạy bằng số riêng"`. The existing "> 20 bình luận" warning and the Kêu gọi chéo limit shown in the form read `t.tranNgay` of the form, which now holds real numbers — check they need no change.
- [ ] **Step 3: Add `mood` to `TrangTT`** (optional, so an older engine's JSON still decodes).
- [ ] **Step 4: Build** — `bash macos/dong-goi.sh`; expected: ends without "Biên dịch … lỗi" and writes `dist/Xay-Kenh-Facebook-<version>.zip`.
- [ ] **Step 5: Commit** `macos/Mood.swift macos/CauHinh.swift macos/Kho.swift` — "App: mô hình mood trong cấu hình".

### Task 5: App — Mood screen and per-Page mood section

**Files:**
- Create: `macos/ManMood.swift`
- Modify: `macos/CauHinh.swift` (`SoanCauHinh.napLai`, `ManCauHinh` sidebar and detail switch, delete-button guard, `FormTrang`, `FormNguon`)

**Interfaces:**
- Consumes: everything in Task 4's Produces.
- Produces: `struct ManMood: View` (bound to `SoanCauHinh.chung`), sidebar key `"__mood"`.

- [ ] **Step 1: Sidebar.** Under "Chung", after "Kêu gọi tương tác chéo", add `dongMuc("Mood", icon: "dial.medium", ma: "__mood")`; treat `"__mood"` like `"__cheo"` everywhere those keys are special-cased (detail switch, `napLai`, the minus button).
- [ ] **Step 2: `ManMood`.** Left: one row per `s.ch.dsMood` — name, `"<BL> bình luận · <CX> cảm xúc · <ghé> ghé / ngày"`, and the names of Pages using it (or "chưa Trang nào dùng"); a "+ Mood mới" button (asks name; code = name lowercased, diacritics stripped, non-alphanumerics → `-`, made unique). Right: the selected mood's editor — name, description, the three `tranNgay` steppers (ranges 0…40 / 0…100 / 0…30), then one section per `Mood.loai` with a stepper per `Mood.o(loai)`. Buttons: **Áp cho mọi Trang** (sets every Page's `mood`, keeps their overrides, runs `apMood()`), **Nhân bản** (asks a name; a custom copy with a new unique code), **Xoá** (custom moods only, disabled while a Page uses it), **Về số gốc** (built-in with an entry in `s.ch.mood`; removes that entry, runs `apMood()`).
  Every edit goes through one helper that (a) copies a built-in into `s.ch.mood` on first edit, (b) applies the change, (c) calls `s.ch.apMood()` so Pages using the mood follow at once.
- [ ] **Step 3: `FormTrang` mood section** at the top of the form:
  - `Picker("Mood")` with "Không dùng mood" + `dsMood`. Choosing a mood sets `t.mood` then runs `apMood()` (overrides are kept); choosing none sets `mood = ""` and `chinhRieng = []` and leaves the numbers.
  - When `chinhRieng` is non-empty: "Đang chỉnh riêng N ô" and **Về theo mood** (clears `chinhRieng`, runs `apMood()`).
  - **Lưu thành mood mới…** → `luuThanhMood`.
  - If `timMood(t.mood) == nil` and `t.mood` is not empty: orange label "Mood “<mã>” không còn".
- [ ] **Step 4: Override tracking.** Replace the direct bindings of governed fields in `FormTrang` (three ceilings) and `FormNguon` (per lượt / per ngày / điểm) with a helper binding whose setter writes the value and then, when the Page has a found mood, inserts the path into `chinhRieng` if the value differs from the mood's and removes it if equal. `FormNguon` receives the Page's `MoodCH?` and a `Binding<[String]>` to `chinhRieng`. A field whose path is in `chinhRieng` shows a small "chỉnh riêng" caption.
- [ ] **Step 5: Build** — `bash macos/dong-goi.sh`; expected as Task 4.
- [ ] **Step 6: Commit** `macos/ManMood.swift macos/CauHinh.swift` — "App: màn Mood và mục mood của từng Trang".

### Task 6: App — quick switch from the menu bar and Tổng quan

**Files:**
- Modify: `macos/Kho.swift`, `macos/main.swift`, `macos/CuaSo.swift`, `macos/CauHinh.swift` (`SoanCauHinh`)

**Interfaces:**
- Consumes: `node src/dieu-khien.mjs mood <maTrang | --tat-ca> <maMood | khong> [--xem]` (JSON array of `{ ma, ten, truoc, sau, thayDoi: [{ nhan, truoc, sau }], giu: [{ nhan }] }`); `TrangTT.mood`; `CauHinh.doc().0.dsMood`.
- Produces: `Kho.doiMood(maTrang: String?, mood: String)` (`nil` = every Page); `SoanCauHinh.sauGhiNgoai()`.

- [ ] **Step 1: `Kho.doiMood`.** In the background run the command with `--xem`; on the main thread show `hoi(...)` titled `Đổi mood <Trang | mọi Trang> sang “<tên>”?` whose text lists, per Page, each `thayDoi` as `<nhan>: <truoc> → <sau>` and, if any, `Giữ nguyên ô chỉnh riêng: <nhan, …>`; nothing changes → say so and stop. On confirm run it for real, then `lamMoi()` and `SoanCauHinh.chung.sauGhiNgoai()`. A non-zero exit shows `bao("Không đổi được mood", <output>)`.
- [ ] **Step 2: `SoanCauHinh.sauGhiNgoai()`.** Form not dirty → `napLai()`. Form dirty → read the file again and copy, for every Page, `mood`, `chinhRieng` and the governed numbers from the file into both `ch` and `goc`, leaving the user's other unsaved edits intact.
- [ ] **Step 3: Menu bar.** In each Page's submenu add "Mood ▸" listing "Không dùng mood" + every mood, a checkmark on the current one. Above the Page list add "Mood cho mọi Trang ▸" with the same moods. Both call `doiMood`.
- [ ] **Step 4: Tổng quan.** On each Page row show the mood name as a small capsule, `+N chỉnh riêng` when `chinhRieng > 0`, orange with "mood không còn" when `mat`. Give the row's existing "⋯" menu the same "Mood ▸" submenu.
- [ ] **Step 5: Build** — `bash macos/dong-goi.sh`; expected as Task 4.
- [ ] **Step 6: Commit** the four paths — "App: đổi mood nhanh từ thanh menu và Tổng quan".

### Task 7: Docs and end-to-end check

**Files:**
- Modify: `README.md`, `config.example.json`

- [ ] **Step 1: README.** Add a "Mood" section after "Nguồn tương tác": what a mood governs, the four built-ins with their daily ceilings, link-plus-override behaviour, "bỏ mood giữ nguyên số đang chạy", the three `dieu-khien.mjs mood` forms, and that `mood` / `chinhRieng` are plain keys in `config.json`. Add the `mood` forms to the command line in "Phát triển".
- [ ] **Step 2: `config.example.json`.** Add `"mood": "deu-dan"` to the first Page and a top-level `"mood": []`.
- [ ] **Step 3: Full check.** `npm test` — all pass. Then against a scratch copy of the example config only:

```bash
mkdir -p "$TAM" && cp config.example.json "$TAM/config.json"
XKFB_DATA="$TAM" node src/dieu-khien.mjs mood
XKFB_DATA="$TAM" node src/dieu-khien.mjs mood fb-sooi tang-toc --xem
XKFB_DATA="$TAM" node src/dieu-khien.mjs mood --tat-ca nghi
XKFB_DATA="$TAM" node src/dieu-khien.mjs trang-thai
```

  Expected: four moods listed; `--xem` prints changes and leaves `config.json` unchanged; after `--tat-ca nghi` every Page reports mood "Nghỉ" with `tranNgay` ceilings 0 / 10 / 0; `chay.log` in `$TAM` has one `mood:` line per Page. Delete `$TAM` afterwards.
- [ ] **Step 4: Commit** `README.md config.example.json` — "Tài liệu mood".
- [ ] **Step 5: Hand the user this manual checklist** (needs the app installed with `bash macos/cai-dat.sh`, which is the user's call):
  1. Open Cấu hình with no Page on a mood: nothing is marked changed, Lưu stays disabled.
  2. Pick "Đều đặn" for one Page: its numbers change in the form; Lưu; Tổng quan shows the capsule.
  3. Edit one ceiling on that Page: "chỉnh riêng" appears; set it back: it disappears.
  4. In Mood, raise a number of "Đều đặn": the Page's form shows the new number, the overridden field does not move.
  5. Menu bar → Mood ▸ Nghỉ on a Page: the confirmation lists the changes; after it, Cấu hình shows "Nghỉ".
  6. With an unsaved edit in Cấu hình, switch a mood from the menu bar, then Lưu: the mood from the menu bar survives.
  7. "Không dùng mood" on a Page: numbers stay as they were.
