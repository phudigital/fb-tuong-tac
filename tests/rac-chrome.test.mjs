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
