// Khoá chạy theo tài khoản: các Trang chung một tài khoản Facebook không được mở cùng lúc.
// DATA đọc lúc nạp mô-đun → đặt XKFB_DATA tạm trước khi nạp.
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-khoa-'));
process.env.XKFB_DATA = TMP;
after(() => fs.rmSync(TMP, { recursive: true, force: true }));
fs.writeFileSync(
  path.join(TMP, 'config.json'),
  JSON.stringify({
    trang: [
      { ma: 'fb-a', ten: 'Trang A' },
      { ma: 'fb-b', ten: 'Trang B' },
      { ma: 'fb-c', ten: 'Trang C', taiKhoan: 'khac' },
    ],
  }),
);
const { giuKhoa, nhaKhoa, dangChay, dangBan } = await import('../src/lib/khoa-chay.mjs');

const PID_CHET = 999_999; // không có tiến trình này (pid macOS ≤ 99998)
beforeEach(() => {
  for (const f of fs.readdirSync(TMP)) if (f !== 'config.json') fs.rmSync(path.join(TMP, f));
});

test('Trang đang chạy chặn Trang khác cùng tài khoản, không chặn tài khoản khác', () => {
  assert.equal(giuKhoa('fb-a', 'thật bang-tin'), true);
  assert.equal(dangChay('fb-b'), null); // trạng thái riêng của Trang B vẫn là rảnh
  assert.equal(dangBan('fb-b')?.ma, 'fb-a');
  assert.equal(giuKhoa('fb-b', 'thật nhom-1'), false);
  assert.equal(giuKhoa('fb-c', 'thật bang-tin'), true);
  nhaKhoa('fb-a');
  assert.equal(dangBan('fb-b'), null);
  assert.equal(giuKhoa('fb-b', 'thật nhom-1'), true);
});

test('nhả khoá của Trang bị từ chối không gỡ khoá tài khoản của Trang đang chạy', () => {
  assert.equal(giuKhoa('fb-a', 'mcp ghe'), true);
  assert.equal(giuKhoa('fb-b', 'mcp binh_luan'), false);
  nhaKhoa('fb-b');
  assert.equal(giuKhoa('fb-b', 'mcp binh_luan'), false);
  assert.equal(dangBan('fb-b')?.ma, 'fb-a');
});

test('khoá Trang kiểu cũ của tiến trình khác (chưa có khoá tài khoản) vẫn chặn Trang cùng tài khoản', () => {
  fs.writeFileSync(path.join(TMP, 'dang-chay-fb-a.json'), JSON.stringify({ pid: process.ppid, viec: 'thật bai-minh', tu: 'x' }));
  assert.equal(dangBan('fb-b')?.ma, 'fb-a');
  assert.equal(giuKhoa('fb-b', 'thật nhom-1'), false);
  assert.equal(giuKhoa('fb-c', 'thật nhom-1'), true);
});

test('khoá của tiến trình đã chết không chặn', () => {
  fs.writeFileSync(path.join(TMP, 'dang-chay-fb-a.json'), JSON.stringify({ pid: PID_CHET, viec: 'x', tu: 'x' }));
  fs.writeFileSync(path.join(TMP, 'khoa-tai-khoan-chung.json'), JSON.stringify({ pid: PID_CHET, ma: 'fb-a', viec: 'x', tu: 'x' }));
  assert.equal(dangBan('fb-b'), null);
  assert.equal(giuKhoa('fb-b', 'thật nhom-1'), true);
});

test('chiTrang (đăng nhập) chỉ xét khoá của chính Trang', () => {
  assert.equal(giuKhoa('fb-a', 'thật bang-tin'), true);
  assert.equal(giuKhoa('fb-b', 'đăng nhập', { chiTrang: true }), true);
  assert.equal(giuKhoa('fb-b', 'đăng nhập lần hai', { chiTrang: true }), false);
});
