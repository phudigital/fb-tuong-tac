// docCauHinh() phải trả cấu hình đã áp mood → mọi mô-đun của bộ máy đọc đúng con số thật.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-mood-'));
process.env.XKFB_DATA = DATA;
after(() => fs.rmSync(DATA, { recursive: true, force: true }));

fs.writeFileSync(
  path.join(DATA, 'config.json'),
  JSON.stringify({
    ai: { provider: 'deepseek', apiKey: 'x' },
    keuGoiCheo: { bat: true, moiNgay: 15, nhom: ['https://www.facebook.com/groups/9'] },
    trang: [
      {
        ma: 'fb-a', ten: 'A', bat: true, mood: 'nghi',
        tranNgay: { binhLuan: 40, camXuc: 50, ghe: 15 },
        nguon: [{ id: 'bang-tin', loai: 'bang-tin', lich: ['08:00'], moiNgay: { binhLuan: 8, camXuc: 15 } }],
      },
    ],
  }),
);

const { docCauHinh, ghiCauHinh } = await import('../src/lib/chung.mjs');
const { tranNgay, layNguon, hanMuc, conViec } = await import('../src/lib/nguon.mjs');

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
