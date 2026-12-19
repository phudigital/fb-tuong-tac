// rac-chrome: biết Chrome để cache ở đâu (trong hồ sơ và dưới ~/Library/Caches), biết hồ sơ nào đang mở.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-rac-'));
process.env.XKFB_DATA = path.join(TMP, 'mac-dinh');
after(() => fs.rmSync(TMP, { recursive: true, force: true }));
const { CACHE, dungLuong, chromeDangMo, gocCacheNgoai, noiCache } = await import('../src/lib/rac-chrome.mjs');

let stt = 0;
/** Một "máy" giả: HOME riêng, dữ liệu nằm trong Application Support như bản cài thật. */
function may() {
  const home = path.join(TMP, `nha-${++stt}`);
  const data = path.join(home, 'Library', 'Application Support', 'XK');
  fs.mkdirSync(data, { recursive: true });
  return { home, data, ngoai: path.join(fs.realpathSync(home), 'Library', 'Caches', 'XK') };
}

test('CACHE: trần Chrome 150 MB, ngân sách mỗi thư mục 300 MB', () => {
  assert.deepEqual(CACHE, { tranByte: 157_286_400, nganSachByte: 314_572_800 });
});

test('dungLuong: cộng byte mọi tệp trong thư mục; không có thì 0', () => {
  const d = path.join(TMP, 'dl');
  fs.mkdirSync(path.join(d, 'con'), { recursive: true });
  fs.writeFileSync(path.join(d, 'a'), Buffer.alloc(4096));
  fs.writeFileSync(path.join(d, 'con', 'b'), Buffer.alloc(8192));
  assert.equal(dungLuong(d), 12288);
  assert.equal(dungLuong(path.join(TMP, 'khong-co')), 0);
});

test('gocCacheNgoai: dữ liệu trong Application Support → thư mục cùng tên dưới Library/Caches', () => {
  const m = may();
  assert.equal(gocCacheNgoai({ data: m.data, home: m.home }), m.ngoai);
});

test('gocCacheNgoai: dữ liệu ở chỗ khác → null', () => {
  const m = may();
  const khac = path.join(TMP, 'du-lieu-khac');
  fs.mkdirSync(khac, { recursive: true });
  assert.equal(gocCacheNgoai({ data: khac, home: m.home }), null);
});

test('gocCacheNgoai: dữ liệu là symlink trỏ vào Application Support → vẫn ra đúng chỗ', () => {
  const m = may();
  const lk = path.join(TMP, `lk-${stt}`);
  fs.symlinkSync(m.data, lk);
  assert.equal(gocCacheNgoai({ data: lk, home: m.home }), m.ngoai);
});

test('noiCache: 2 thư mục trong hồ sơ + 2 thư mục dưới Library/Caches', () => {
  const m = may();
  assert.deepEqual(noiCache('fb-a', { data: m.data, home: m.home }), [
    path.join(m.data, 'ho-so', 'fb-a', 'Default', 'Cache'),
    path.join(m.data, 'ho-so', 'fb-a', 'Default', 'Code Cache'),
    path.join(m.ngoai, 'ho-so', 'fb-a', 'Default', 'Cache'),
    path.join(m.ngoai, 'ho-so', 'fb-a', 'Default', 'Code Cache'),
  ]);
});

test('noiCache: dữ liệu ngoài Application Support → chỉ 2 thư mục trong hồ sơ', () => {
  const m = may();
  const khac = path.join(TMP, 'du-lieu-khac-2');
  fs.mkdirSync(khac, { recursive: true });
  assert.equal(noiCache('fb-a', { data: khac, home: m.home }).length, 2);
});

function hoSoCoKhoa(dich) {
  const d = path.join(TMP, `hs-${++stt}`);
  fs.mkdirSync(d, { recursive: true });
  if (dich) fs.symlinkSync(dich, path.join(d, 'SingletonLock'));
  return d;
}

test('chromeDangMo: không có SingletonLock → false', () => {
  assert.equal(chromeDangMo(hoSoCoKhoa(null)), false);
});

test('chromeDangMo: khoá trỏ tới tiến trình còn sống → true', () => {
  assert.equal(chromeDangMo(hoSoCoKhoa(`may-${process.pid}`)), true);
});

test('chromeDangMo: khoá sót của tiến trình đã chết → false', () => {
  assert.equal(chromeDangMo(hoSoCoKhoa('may-2147483646')), false);
});

test('chromeDangMo: khoá không đọc ra pid → coi như đang mở', () => {
  assert.equal(chromeDangMo(hoSoCoKhoa('khong-co-so')), true);
});

test('chromeDangMo: tên máy có gạch nối vẫn đọc đúng pid ở cuối', () => {
  assert.equal(chromeDangMo(hoSoCoKhoa(`MacBook-Pro-cua-Phu.local-${process.pid}`)), true);
  assert.equal(chromeDangMo(hoSoCoKhoa('MacBook-Pro-cua-Phu.local-2147483646')), false);
});

// ---- Dọn cache web ----
const { donCacheWeb, kichThuocCacheWeb, hoSoMoCoi } = await import('../src/lib/rac-chrome.mjs');
const MB = 2 ** 20;

/** Tệp thưa: báo kích thước lớn nhưng không tốn ổ thật. */
function thua(p, mb) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, '');
  fs.truncateSync(p, mb * MB);
  return p;
}

/** Một Trang có hồ sơ (cookie + cache nhỏ trong hồ sơ) và cache web ngoài hồ sơ. */
function trang(m, ma, { cacheMB = 400, codeMB = 100 } = {}) {
  const hs = path.join(m.data, 'ho-so', ma);
  thua(path.join(hs, 'Default', 'Cookies'), 1);
  thua(path.join(hs, 'Default', 'Cache', 'trong'), 1);
  const ng = path.join(m.ngoai, 'ho-so', ma);
  thua(path.join(ng, 'Default', 'Cache', 'Cache_Data', 'f_1'), cacheMB);
  thua(path.join(ng, 'Default', 'Code Cache', 'js', 'a'), codeMB);
  return { hs, ng };
}
const co = (...p) => fs.existsSync(path.join(...p));

test('donCacheWeb: thư mục cache vượt 300 MB bị xoá, thư mục còn trong ngân sách thì giữ', () => {
  const m = may();
  const t = trang(m, 'fb-a');
  const kq = donCacheWeb({ data: m.data, home: m.home, dsMa: ['fb-a'] });
  assert.equal(co(t.ng, 'Default', 'Cache'), false);
  assert.equal(co(t.ng, 'Default', 'Code Cache', 'js', 'a'), true);
  assert.equal(co(t.hs, 'Default', 'Cache', 'trong'), true);
  assert.equal(kq.byte, 400 * MB);
  assert.match(kq.chiTiet.join('\n'), /fb-a.*400 MB/);
});

test('donCacheWeb: sach → xoá mọi cache web, giữ cookie', () => {
  const m = may();
  const t = trang(m, 'fb-a');
  const kq = donCacheWeb({ data: m.data, home: m.home, dsMa: ['fb-a'], sach: true });
  assert.equal(co(t.ng, 'Default', 'Cache'), false);
  assert.equal(co(t.ng, 'Default', 'Code Cache'), false);
  assert.equal(co(t.hs, 'Default', 'Cache'), false);
  assert.equal(co(t.hs, 'Default', 'Cookies'), true);
  assert.equal(kq.byte, 501 * MB);
});

test('donCacheWeb: Trang đang mở Chrome thì không đụng, kể cả khi sach', () => {
  const m = may();
  const t = trang(m, 'fb-a');
  const kq = donCacheWeb({ data: m.data, home: m.home, dsMa: ['fb-a'], sach: true, dangMo: () => true });
  assert.equal(co(t.ng, 'Default', 'Cache', 'Cache_Data', 'f_1'), true);
  assert.equal(co(t.hs, 'Default', 'Cache', 'trong'), true);
  assert.deepEqual({ byte: kq.byte, boQua: kq.boQua }, { byte: 0, boQua: 1 });
});

test('donCacheWeb: cache của Trang đã gỡ khỏi cấu hình bị xoá, hồ sơ (đăng nhập) của nó thì giữ', () => {
  const m = may();
  trang(m, 'fb-a', { cacheMB: 10, codeMB: 10 });
  const cu = trang(m, 'fb-cu', { cacheMB: 10, codeMB: 10 });
  const kq = donCacheWeb({ data: m.data, home: m.home, dsMa: ['fb-a'] });
  assert.equal(co(cu.ng), false);
  assert.equal(co(cu.hs, 'Default', 'Cookies'), true);
  assert.equal(co(cu.hs, 'Default', 'Cache', 'trong'), true);
  assert.equal(kq.byte, 20 * MB);
  assert.match(kq.chiTiet.join('\n'), /đã gỡ.*fb-cu/);
});

test('donCacheWeb: không biết danh sách Trang (cấu hình hỏng / trống) → không coi Trang nào là đã gỡ', () => {
  for (const dsMa of [null, []]) {
    const m = may();
    const cu = trang(m, 'fb-cu', { cacheMB: 10, codeMB: 10 });
    const kq = donCacheWeb({ data: m.data, home: m.home, dsMa });
    assert.equal(co(cu.ng, 'Default', 'Cache', 'Cache_Data', 'f_1'), true);
    assert.equal(kq.byte, 0);
  }
});

test('donCacheWeb: Trang đã gỡ nhưng Chrome đang mở hồ sơ đó → không đụng', () => {
  const m = may();
  const cu = trang(m, 'fb-cu', { cacheMB: 10, codeMB: 10 });
  donCacheWeb({ data: m.data, home: m.home, dsMa: ['fb-a'], dangMo: () => true });
  assert.equal(co(cu.ng, 'Default', 'Cache', 'Cache_Data', 'f_1'), true);
});

test('donCacheWeb: chưa có hồ sơ / cache nào → không lỗi', () => {
  const m = may();
  assert.deepEqual(donCacheWeb({ data: m.data, home: m.home, dsMa: ['fb-a'] }), { byte: 0, chiTiet: [], boQua: 0 });
});

test('kichThuocCacheWeb: cộng cache trong hồ sơ và ngoài hồ sơ, không tính cookie', () => {
  const m = may();
  trang(m, 'fb-a', { cacheMB: 30, codeMB: 20 });
  assert.equal(kichThuocCacheWeb({ data: m.data, home: m.home }), 51 * MB);
});

test('hoSoMoCoi: hồ sơ không còn trong cấu hình → báo kèm dung lượng; không biết cấu hình → rỗng', () => {
  const m = may();
  trang(m, 'fb-a');
  trang(m, 'fb-cu');
  assert.deepEqual(hoSoMoCoi({ data: m.data, dsMa: ['fb-a'] }), [{ ma: 'fb-cu', byte: 2 * MB }]);
  assert.deepEqual(hoSoMoCoi({ data: m.data, dsMa: null }), []);
  assert.deepEqual(hoSoMoCoi({ data: m.data, dsMa: [] }), []);
});
