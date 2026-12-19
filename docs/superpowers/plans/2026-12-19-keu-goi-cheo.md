# Kêu gọi tương tác chéo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build one config-level module that comments cross-follow calls in a list of groups for every Page, using a sentence bank or AI. Each Page is capped at 65% of its daily comment ceiling.

**Architecture:**
- The top-level `cfg.keuGoiCheo` is attached to each Page when config is read (`Symbol.for('xkfb.keuGoiCheo')`). `dsNguon` then appends a virtual source `keu-goi-cheo`.
- Scheduler, limits, status, MCP and "Chạy ngay" pick the source up unchanged.
- Pure logic lives in `src/lib/keu-goi-cheo.mjs`; the browser flow lives in `src/nguon/keu-goi-cheo.mjs`.

**Tech Stack:** Node 22 ESM, Playwright, node:test, SwiftUI (macOS app).

**Spec:** `docs/superpowers/specs/2026-12-19-keu-goi-cheo-design.md`

## Global Constraints
- Cap = `Math.min(moiNgay, Math.floor(0.65 * tranNgay(trang).binhLuan))`.
- Source id and loai are both `keu-goi-cheo`; ten is `Kêu gọi tương tác chéo`.
- Defaults:

  | Field | Default |
  |---|---|
  | `bat` | `true` |
  | `nhom` | `[]` |
  | `kho` | `[]` |
  | `noiDung` | `'tron'` |
  | `tiLeAI` | `30` |
  | `moiNgay` | `15` |
  | `moiLuot` | `2` |
  | `moiNhomNgay` | `5` |
  | `khongLapNgay` | `2` |
  | `boTrang` | `[]` |

- Every comment passes `kiemCau`.
- The repo is public: no keys, names or personal paths. Config and data are never committed.

## Review Focus
1. **Empty or invalid bank in `kho` mode:** the lượt must comment nothing (no crash) and log why. Test: `phanCau` with no usable sentence returns no assignment.
2. **Page not in `boTrang` but `keuGoiCheo.bat` false:** no virtual source. Test in `nguonCheo`.
3. **Page with low ceiling** (tranNgay.binhLuan 3): cap is 1. Test.
4. **The same post commented by another of our Pages:** skipped. Test `locBaiCheo`.
5. **AI returns ids not in the list, or bad sentences:** dropped. Test `chuanHoaChonCheo`.

---

### Task 1: Pure logic + virtual source

**Files:**
- Create: `src/lib/keu-goi-cheo.mjs`
- Modify: `src/lib/nguon.mjs`, `src/lib/chung.mjs`, `src/lib/lich-nhip.mjs`
- Test: `tests/keu-goi-cheo.test.mjs`

**Interfaces:**

*In `nguon.mjs`:*
- `CHEO = Symbol.for('xkfb.keuGoiCheo')`
- `cauHinhCheo(kc) → filled object`
- `nguonCheo(kc, trang) → source | null`
- `dsNguon(trang)` appends `nguonCheo(trang[CHEO], trang)`.
- `LOAI_NGUON` gains `'keu-goi-cheo'`; `conViec` handles it with `han.binhLuan > 0`.

*In `lich-nhip.mjs`:* `loaiChinh` returns `['binhLuan']`.

*In `chung.mjs`:* `docCauHinh` sets `t[CHEO] = cfg.keuGoiCheo` on every Page when the block exists.

*In `keu-goi-cheo.mjs`:*
- `kiemCheo(kc) → {loi, canhBao}`
- `dsNhomCheo(kc) → [{id, url}]`, unique by id.
- `chonNhom(kc, ma, so, now, choVao) → id[]`: sorted by today's count, ties random; excludes full groups and waiting ones.
- `locBaiCheo(bai, ma, so, now) → bai[]`: drops `quangCao`, posts older than 3 days, posts this Page already handled, and posts any Page commented in this source within 3 days.
- `cauKhoTuoi(kho, so, now, ngay) → string[]`: valid bank sentences not used by any Page in the last `ngay` days.
- `phanCau(n, {kho, cauMoi, noiDung, tiLeAI, rd}) → [{cau, tu:'kho'|'ai'}]`, up to n, no duplicates.
- `soCauAI(n, {noiDung, tiLeAI, soKho, rd})`
- `taoPromptChonCheo(trang, tenNhom, bai, {mau, soCauMoi, ganDay})`
- `chuanHoaChonCheo(txt, bai) → {chon:[{id,diem,lyDo}], cauMoi:string[]}`
- `docChoVao()` / `ghiChoVao(ma, id, now)`: wait file `DATA/keu-goi-cheo/chua-vao.json`, valid for 3 days.

- [ ] Write the tests for each function: the cap values (30→19, 20→13, 3→1, moiNgay 10 < cap→10), `boTrang`, `bat:false`, and the Review Focus items. Run them and see them fail.
- [ ] Implement the functions.
- [ ] Run `npm test`; it must be green.

### Task 2: Browser flow

**Files:**
- Create: `src/nguon/keu-goi-cheo.mjs`
- Modify: `src/nguon/nhom.mjs` (export `docDauNhom`), `src/lib/phien.mjs` (`CHAY`), `src/dieu-khien.mjs` (`TEN_LOAI`)
- Test: `tests/keu-goi-cheo-chay.test.mjs`

**Interfaces:**
- `chay(phien)`: tools come from `phien.cc` (goto, luotBangTin, docNhanOSoan, binhLuan, layLinkBai, ngu, goiAI) so tests can mock them.

Steps:
- [ ] Write the tests:
  - not-joined group: writes the wait entry and a `loi` `TRANG_CHUA_VAO_NHOM`, then tries the next group;
  - happy path: comments `han.binhLuan` posts, writes ledger rows `{loai:'binh_luan', nguon:'keu-goi-cheo', nhom, cau:'kho'}`;
  - `thu` mode: writes nothing to the ledger.
- [ ] Run the tests and see them fail.
- [ ] Implement `chay(phien)`.
- [ ] Run `npm test`; it must be green.

### Task 3: macOS app
- Modify `macos/CauHinh.swift`:
  - add `KeuGoiCheoCH` plus `keuGoiCheo` in `CauHinh` (decoder and encoder);
  - add a sidebar row `__cheo` with `formCheo`;
  - validation: bad group links block saving;
  - warnings: empty bank in `kho` mode, plus each Page's effective cap.
- Modify `macos/Kho.swift`: add the `keu-goi-cheo` icon (`megaphone`) and name.
- [ ] Build with `bash macos/dong-goi.sh`; it must succeed.

### Task 4: Data + deploy
- [ ] Back up config.json to the scratchpad.
- [ ] Add `keuGoiCheo`:
  - the 5 groups;
  - the bank: the 21 pasted sentences plus the 120 file lines, deduped and checked with `kiemCau`.
- [ ] Switch the nhom-1420769799809927 sources to `cheDo: 'ghe'`.
- [ ] `node src/tinh-trang.mjs` shows the new source for all 3 Pages.
- [ ] Install, then commit and push (scan the staged diff before committing).

### Task 5: Live check
- [ ] Run the source in `thu` mode for one Page and read the log. Then let the scheduler do one real lượt and verify it.
