// trangThai() đọc DATA lúc nạp mô-đun → đặt XKFB_DATA tạm trước khi nạp.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-tt-'));
process.env.XKFB_DATA = TMP;
after(() => fs.rmSync(TMP, { recursive: true, force: true }));

const now = new Date();
const ts = (phutTruoc = 1) => new Date(now.getTime() - phutTruoc * 60_000).toISOString();
fs.writeFileSync(
  path.join(TMP, 'config.json'),
  JSON.stringify({
    ai: { provider: 'deepseek', apiKey: 'x' },
    trang: [
      {
        ma: 'fb-a', ten: 'Trang A', bat: true,
        tranNgay: { binhLuan: 12, camXuc: 30, ghe: 6 },
        nguon: [
          { id: 'bang-tin', loai: 'bang-tin', lich: ['08:00'], moiNgay: { binhLuan: 5, camXuc: 10 } },
          { id: 'nhom-1', loai: 'nhom', url: 'https://www.facebook.com/groups/1', ten: 'Nhóm Một', cheDo: 'ca-hai', lich: [] },
          { id: 'bai-minh', loai: 'bai-minh', bat: false, lich: ['21:00'] },
        ],
      },
      { ma: 'fb-cu', ten: 'Trang cũ', bat: true, lich: ['09:00'], moiNgay: { binhLuan: 8, camXuc: 20 } },
    ],
  }),
);
const dong = [
  { ts: ts(50), trang: 'fb-a', loai: 'cam_xuc', khoa: 'b1' },
  { ts: ts(49), trang: 'fb-a', loai: 'binh_luan', khoa: 'b1', noiDung: 'câu một' },
  { ts: ts(40), trang: 'fb-a', nguon: 'nhom-1', loai: 'cam_xuc', khoa: 'b2' },
  { ts: ts(39), trang: 'fb-a', nguon: 'nhom-1', loai: 'cam_xuc', ghe: true, khoa: 'b3' },
  { ts: ts(38), trang: 'fb-a', nguon: 'nhom-1', loai: 'ghe', khoa: 'https://www.facebook.com/x' },
  { ts: ts(30), trang: 'fb-a', nguon: 'nhom-1', loai: 'loi', khoa: 'nhom:1', ghiChu: 'TRANG_CHUA_VAO_NHOM còn nút "Tham gia nhóm"' },
  { ts: ts(20), trang: 'fb-a', nguon: 'nhom-1', loai: 'loi', khoa: 'b9', ghiChu: 'bài không còn trên bảng tin' },
  { ts: ts(10), trang: 'fb-a', nguon: 'bai-minh', loai: 'loi', khoa: 'so-ghe-ngoai', ghiChu: 'SO_NGOAI quá 20 giây' },
  { ts: new Date(now.getTime() - 3 * 86400_000).toISOString(), trang: 'fb-a', nguon: 'bang-tin', loai: 'loi', ghiChu: 'TRANG_CHUA_VAO_NHOM cũ' },
];
fs.writeFileSync(path.join(TMP, 'so-ghi.jsonl'), dong.map((d) => JSON.stringify(d)).join('\n') + '\n');

const { trangThai } = await import('../src/dieu-khien.mjs');

test('trangThai: trần ngày của Trang đếm mọi nguồn', () => {
  const a = trangThai().trang.find((t) => t.ma === 'fb-a');
  assert.deepEqual(a.tranNgay, { binhLuan: [1, 12], camXuc: [3, 30], ghe: [1, 6] });
  assert.equal(a.mood, null);
  assert.equal(a.binhLuanToiDa, 12);
  assert.equal(a.camXucToiDa, 30);
});

test('trangThai: mỗi nguồn có số hôm nay, tối đa, cảnh báo gần nhất hôm nay', () => {
  const a = trangThai().trang.find((t) => t.ma === 'fb-a');
  assert.deepEqual(a.nguon.map((n) => n.id), ['bang-tin', 'nhom-1', 'bai-minh']);
  const [bt, nh, bm] = a.nguon;
  assert.deepEqual(bt.homNay, { camXuc: 1, binhLuan: 1, ghe: 0 });
  assert.equal(bt.toiDa.binhLuan, 5);
  assert.equal(bt.canhBao, null);
  assert.equal(bt.keTiep !== null, true);
  assert.deepEqual(nh.homNay, { camXuc: 2, binhLuan: 0, ghe: 1 });
  assert.equal(nh.ten, 'Nhóm Một');
  assert.equal(nh.cheDo, 'ca-hai');
  assert.match(nh.canhBao, /^TRANG_CHUA_VAO_NHOM/);
  // theo nhịp: nguồn không có mốc giờ vẫn có lượt kế / lý do
  assert.equal(typeof nh.lyDoKeTiep, 'string');
  assert.equal(nh.luotVua, null);
  assert.equal(bm.bat, false);
  assert.equal(bm.keTiep, null);
  assert.equal(bm.lyDoKeTiep, 'tắt');
  assert.match(bm.canhBao, /^SO_NGOAI/);
});

test('trangThai: theo nhịp có mô tả nhịp, lượt vừa lấy từ lich-nhip.json, lượt kế của Trang kèm tên nguồn', () => {
  fs.writeFileSync(path.join(TMP, 'lich-nhip.json'), JSON.stringify({
    ngay: new Date(now.getTime() + 7 * 3600_000).toISOString().slice(0, 10), chungSom: null,
    nguon: { 'fb-a|bang-tin': { rong: 1, lanCuoi: { ts: ts(5), camXuc: 0, binhLuan: 0, ghe: 0, loi: 6 } } },
  }));
  const tt = trangThai();
  assert.match(tt.nhip, /nhịp/);
  const a = tt.trang.find((t) => t.ma === 'fb-a');
  assert.equal(a.nguon[0].luotVua.loi, 6);
  assert.equal(a.luotVua.tenNguon, 'Bảng tin');
  assert.equal(typeof a.lyDoKeTiep, 'string');
  fs.rmSync(path.join(TMP, 'lich-nhip.json'));
});

test('trangThai: Trang cũ không có nguon → một nguồn bang-tin, các trường cũ giữ nguyên', () => {
  const c = trangThai().trang.find((t) => t.ma === 'fb-cu');
  assert.deepEqual(c.nguon.map((n) => n.id), ['bang-tin']);
  assert.equal(c.binhLuanToiDa, 8);
  assert.equal(c.camXucToiDa, 20);
  assert.deepEqual(c.lich, ['09:00']);
  for (const k of ['camXuc', 'binhLuan', 'loi', 'tamDung', 'dangChay', 'coHoSo', 'binhLuanGanDay']) assert.ok(k in c, k);
});

test('trangThai: coCuaSo theo cấu hình headless (mặc định chạy ẩn)', async () => {
  const { trangThai } = await import('../src/dieu-khien.mjs');
  assert.equal(trangThai().coCuaSo, false);
  const f = path.join(TMP, 'config.json');
  const c = JSON.parse(fs.readFileSync(f, 'utf8'));
  fs.writeFileSync(f, JSON.stringify({ ...c, headless: false }));
  assert.equal(trangThai().coCuaSo, true);
  fs.writeFileSync(f, JSON.stringify(c));
});

test('dieu-khien cua-so bat|tat: đổi headless trong cấu hình', async () => {
  const { execFileSync } = await import('node:child_process');
  const chay = (...a) => execFileSync(process.execPath, ['src/dieu-khien.mjs', ...a], { env: { ...process.env, XKFB_DATA: TMP } }).toString();
  const f = path.join(TMP, 'config.json');
  chay('cua-so', 'bat');
  assert.equal(JSON.parse(fs.readFileSync(f, 'utf8')).headless, false);
  chay('cua-so', 'tat');
  assert.equal(JSON.parse(fs.readFileSync(f, 'utf8')).headless, true);
});

test('trangThai: mỗi Trang có dangNhap (chưa có Cookies → chua)', () => {
  const c = trangThai().trang.find((t) => t.ma === 'fb-cu');
  assert.deepEqual(c.dangNhap, { tinhTrang: 'chua' });
});

test('sapXepTrang: đổi thứ tự Trang theo danh sách mã; mã thiếu giữ ở cuối theo thứ tự cũ; mã lạ bị bỏ', async () => {
  const { sapXepTrang } = await import('../src/dieu-khien.mjs');
  const cfg = { trang: [{ ma: 'a' }, { ma: 'b' }, { ma: 'c' }] };
  sapXepTrang(cfg, ['c', 'x', 'a']);
  assert.deepEqual(cfg.trang.map((t) => t.ma), ['c', 'a', 'b']);
});
