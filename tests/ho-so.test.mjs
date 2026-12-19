// donCacheHoSo dọn cache Chrome trong hồ sơ Trang, giữ nguyên cookie / phiên đăng nhập.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-hs-'));
process.env.XKFB_DATA = TMP;
after(() => fs.rmSync(TMP, { recursive: true, force: true }));
const { donCacheHoSo, thuMucHoSo } = await import('../src/lib/trinh-duyet.mjs');

function taoHoSo(ma) {
  const d = thuMucHoSo(ma);
  const viet = (rel, kb = 4) => {
    fs.mkdirSync(path.dirname(path.join(d, rel)), { recursive: true });
    fs.writeFileSync(path.join(d, rel), Buffer.alloc(kb * 1024));
  };
  viet('Default/Cache/Cache_Data/f_000001', 64);
  viet('Default/Code Cache/js/abc', 16);
  viet('Default/GPUCache/data_0');
  viet('GraphiteDawnCache/data_0');
  viet('Default/Cookies');
  viet('Default/Local Storage/leveldb/000003.log');
  viet('Default/IndexedDB/https_www.facebook.com_0.indexeddb.leveldb/000001.log');
  viet('Local State');
  return d;
}

test('donCacheHoSo: xoá thư mục cache, giữ cookie / Local Storage / IndexedDB', () => {
  const d = taoHoSo('fb-a');
  const kq = donCacheHoSo('fb-a', { now: 1_000_000 });
  assert.equal(kq.daDon, true);
  assert.ok(kq.byte >= (64 + 16 + 4 + 4) * 1024);
  for (const r of ['Default/Cache', 'Default/Code Cache', 'Default/GPUCache', 'GraphiteDawnCache']) assert.equal(fs.existsSync(path.join(d, r)), false, r);
  for (const r of ['Default/Cookies', 'Default/Local Storage/leveldb/000003.log', 'Default/IndexedDB', 'Local State']) assert.equal(fs.existsSync(path.join(d, r)), true, r);
});

test('donCacheHoSo: mỗi 24 giờ dọn một lần', () => {
  taoHoSo('fb-b');
  assert.equal(donCacheHoSo('fb-b', { now: 1_000_000 }).daDon, true);
  taoHoSo('fb-b');
  assert.equal(donCacheHoSo('fb-b', { now: 1_000_000 + 23 * 3600_000 }).daDon, false);
  assert.equal(donCacheHoSo('fb-b', { now: 1_000_000 + 25 * 3600_000 }).daDon, true);
});

test('donCacheHoSo: Chrome đang mở hồ sơ (SingletonLock) thì không đụng', () => {
  const d = taoHoSo('fb-c');
  fs.symlinkSync(`may-${process.pid}`, path.join(d, 'SingletonLock'));
  const kq = donCacheHoSo('fb-c', { now: 1_000_000 });
  assert.equal(kq.daDon, false);
  assert.equal(fs.existsSync(path.join(d, 'Default/Cache')), true);
});

test('donCacheHoSo: khoá sót của Chrome đã chết không chặn việc dọn', () => {
  const d = taoHoSo('fb-d');
  fs.symlinkSync('may-2147483646', path.join(d, 'SingletonLock'));
  const kq = donCacheHoSo('fb-d', { now: 1_000_000 });
  assert.equal(kq.daDon, true);
  assert.equal(fs.existsSync(path.join(d, 'Default/Cache')), false);
});

test('donCacheHoSo: hồ sơ chưa có thì bỏ qua, không lỗi', () => {
  assert.equal(donCacheHoSo('fb-chua-co', { now: 1 }).daDon, false);
});
