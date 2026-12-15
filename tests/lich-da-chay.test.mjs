// Bộ lịch phải nhớ các mốc đã chạy qua lần khởi động lại (cài lại app, đăng nhập lại máy…).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const thuMuc = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-lich-'));
process.env.XKFB_DATA = thuMuc;
const { mocDenHan, docDaChay, ghiDaChay } = await import('../src/lib/lich-moc.mjs');

const luc = (hhmm) => new Date(`2026-12-15T${hhmm}:00+07:00`);
const cfg = { trang: [{ ma: 'fb-a', bat: true, nguon: [{ id: 'bang-tin', loai: 'bang-tin', lich: ['07:50'] }] }] };
const lechKhong = () => Object.assign(new Map(), { get: () => 0, has: () => true });

test('khởi động lại sau khi đã chạy mốc 07:50 → không chạy lại mốc đó', () => {
  const daChay = docDaChay(luc('08:20'));
  assert.equal(mocDenHan(cfg, luc('08:20'), daChay, lechKhong()).length, 1);
  ghiDaChay(daChay);
  // tiến trình mới (cài lại app lúc 08:38)
  const sauKhiCai = docDaChay(luc('08:38'));
  assert.deepEqual(mocDenHan(cfg, luc('08:38'), sauKhiCai, lechKhong()), []);
});

test('docDaChay: chỉ giữ khoá của hôm nay; tệp hỏng hoặc chưa có → tập rỗng', () => {
  ghiDaChay(new Set(['2026-12-14|fb-a|bang-tin|07:50', '2026-12-15|fb-a|bang-tin|07:50']));
  assert.deepEqual([...docDaChay(luc('09:00'))], ['2026-12-15|fb-a|bang-tin|07:50']);
  fs.writeFileSync(path.join(thuMuc, 'lich-da-chay.json'), '{hỏng');
  assert.equal(docDaChay(luc('09:00')).size, 0);
  fs.rmSync(path.join(thuMuc, 'lich-da-chay.json'));
  assert.equal(docDaChay(luc('09:00')).size, 0);
});
