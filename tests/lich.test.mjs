import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mocDenHan } from '../src/lib/lich-moc.mjs';
import { conViec } from '../src/lib/nguon.mjs';

// 10:30 giờ VN ngày 2026-12-15
const luc = (hhmm) => new Date(`2026-12-15T${hhmm}:00+07:00`);
const cfg = {
  trang: [
    {
      ma: 'fb-a', bat: true,
      nguon: [
        { id: 'bang-tin', loai: 'bang-tin', lich: ['10:15'] },
        { id: 'nhom-1', loai: 'nhom', url: 'https://www.facebook.com/groups/1', lich: ['10:15'] },
        { id: 'tat', loai: 'bai-minh', bat: false, lich: ['10:15'] },
      ],
    },
    { ma: 'fb-tat', bat: false, lich: ['10:15'] },
    { ma: 'fb-cu', bat: true, lich: ['09:00', '23:00'] },
  ],
};
const lechKhong = () => {
  const m = new Map();
  m.get = (k) => 0;
  m.has = () => true;
  return m;
};

test('mocDenHan: mỗi nguồn đang bật có mốc riêng; Trang / nguồn tắt bị bỏ', () => {
  const daChay = new Set();
  const ds = mocDenHan(cfg, luc('10:30'), daChay, lechKhong());
  const chay = ds.filter((x) => !x.boQua).map((x) => `${x.trang.ma}|${x.nguon.id}|${x.moc}`);
  assert.deepEqual(chay.sort(), ['fb-a|bang-tin|10:15', 'fb-a|nhom-1|10:15']);
  assert.ok(daChay.has('2026-12-15|fb-a|nhom-1|10:15'));
});

test('mocDenHan: đã chạy thì không trả lại', () => {
  const daChay = new Set();
  mocDenHan(cfg, luc('10:30'), daChay, lechKhong());
  const lan2 = mocDenHan(cfg, luc('10:31'), daChay, lechKhong());
  assert.equal(lan2.length, 0);
});

test('mocDenHan: Trang cũ không có nguon dùng lịch của Trang cho bang-tin; trễ > 45 phút thì bỏ', () => {
  const daChay = new Set();
  const ds = mocDenHan({ trang: [cfg.trang[2]] }, luc('09:50'), daChay, lechKhong());
  assert.equal(ds.length, 1);
  assert.equal(ds[0].nguon.id, 'bang-tin');
  assert.equal(ds[0].boQua, true);
  assert.equal(ds[0].tre, 50);
  assert.ok(daChay.has('2026-12-15|fb-cu|bang-tin|09:00'));
});

test('mocDenHan: chưa tới mốc (kể cả lệch ngẫu nhiên) thì chưa chạy', () => {
  const daChay = new Set();
  const lech = new Map([['2026-12-15|fb-a|bang-tin|10:15', 10], ['2026-12-15|fb-a|nhom-1|10:15', 0]]);
  const ds = mocDenHan(cfg, luc('10:20'), daChay, lech);
  assert.deepEqual(ds.filter((x) => x.trang.ma === 'fb-a').map((x) => x.nguon.id), ['nhom-1']);
});

test('conViec: nguồn còn việc theo loại và chế độ', () => {
  const h = (camXuc, binhLuan, ghe) => ({ camXuc, binhLuan, ghe });
  assert.equal(conViec({ loai: 'bang-tin' }, h(0, 3, 0)), false);
  assert.equal(conViec({ loai: 'bang-tin' }, h(1, 0, 0)), true);
  assert.equal(conViec({ loai: 'bai-minh' }, h(5, 5, 0)), false);
  assert.equal(conViec({ loai: 'bai-minh' }, h(0, 0, 1)), true);
  assert.equal(conViec({ loai: 'nhom', cheDo: 'tuong-tac' }, h(0, 2, 3)), false);
  assert.equal(conViec({ loai: 'nhom', cheDo: 'ghe' }, h(0, 0, 1)), true);
  assert.equal(conViec({ loai: 'nhom', cheDo: 'ca-hai' }, h(0, 0, 1)), true);
  assert.equal(conViec({ loai: 'nhom', cheDo: 'ca-hai' }, h(0, 0, 0)), false);
});

test('dịch vụ lịch khởi động và chạy được vòng nhịp đầu tiên không lỗi', async () => {
  const { spawn } = await import('node:child_process');
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-dichvu-'));
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ zalo: false, gioHoatDong: { batDau: '00:00', ketThuc: '23:59' }, trang: [] }));
  // Canh: dịch vụ chạy trong test không được dọn thư mục tạm thật của máy (việc dọn chạy ngay vòng đầu).
  const canh = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-canh-'));
  const haiNgayTruoc = new Date(Date.now() - 2 * 86_400_000);
  fs.utimesSync(canh, haiNgayTruoc, haiNgayTruoc);
  const nha = path.join(dir, 'nha'), tam = path.join(dir, 'tam'); // HOME và thư mục tạm giả cho dịch vụ
  fs.mkdirSync(nha);
  fs.mkdirSync(tam);
  const p = spawn(process.execPath, [(await import('node:url')).fileURLToPath(new URL('../src/lich.mjs', import.meta.url))], { env: { ...process.env, XKFB_DATA: dir, HOME: nha, TMPDIR: tam } });
  let ra = '';
  p.stdout.on('data', (d) => (ra += d));
  p.stderr.on('data', (d) => (ra += d));
  for (let i = 0; i < 150 && !ra.includes('bắt đầu'); i++) await new Promise((r) => setTimeout(r, 100));
  await new Promise((r) => setTimeout(r, 1500)); // vòng đầu (dọn rác, đọc cấu hình, tính nhịp) chạy ngay sau dòng bắt đầu
  p.kill();
  fs.rmSync(dir, { recursive: true, force: true });
  const canhCon = fs.existsSync(canh);
  fs.rmSync(canh, { recursive: true, force: true });
  assert.equal(canhCon, true, 'dịch vụ trong test đã dọn thư mục tạm thật');
  assert.match(ra, /\[lich\] bắt đầu/);
  assert.doesNotMatch(ra, /lỗi|Error/);
});
