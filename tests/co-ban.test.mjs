import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { kiemCau, chuanHoa, bocJSON } from '../src/lib/cham-bai.mjs';
import { khoaBai, locBai } from '../src/lib/bang-tin.mjs';
import { ghiSo, docSo, daXuLy, demHomNay } from '../src/lib/so-ghi.mjs';
import { trongGioHoatDong } from '../src/lib/chung.mjs';

test('kiemCau chặn link, số điện thoại, hashtag, quá dài', () => {
  assert.equal(kiemCau('Nhìn nồi lẩu mắm mà thèm dữ thần luôn á 😋'), null);
  assert.match(kiemCau('ghé www.abc.com nha'), /link/);
  assert.match(kiemCau('gọi 0909 123 456 nha bạn'), /điện thoại/);
  assert.match(kiemCau('đẹp quá trời #mientay'), /hashtag/);
  assert.match(kiemCau('a'.repeat(201)), /độ dài/);
  assert.match(kiemCau('inbox mình nha bạn ơi'), /nhắn tin/);
});

test('bocJSON + chuanHoa: bỏ id lạ, cảm xúc lạ thành Thích, câu xấu thành null', () => {
  const bai = [{ id: 'a' }, { id: 'b' }];
  const kq = chuanHoa(bocJSON('```json\n[{"id":"a","nen_tuong_tac":true,"diem":8,"cam_xuc":"Haha","binh_luan":"\\"Cảnh đẹp như tranh luôn á\\""},{"id":"b","nen_tuong_tac":true,"diem":7,"cam_xuc":"Yêu thích","binh_luan":"xem tại http://x.vn"},{"id":"z","nen_tuong_tac":true}]\n```'), bai);
  assert.equal(kq.length, 2);
  assert.equal(kq[0].camXuc, 'Thích');
  assert.equal(kq[0].binhLuan, 'Cảnh đẹp như tranh luôn á');
  assert.equal(kq[1].camXuc, 'Yêu thích');
  assert.equal(kq[1].binhLuan, null);
  assert.equal(kq[1].loiCau, 'có link');
});

test('locBai bỏ quảng cáo, đã thả cảm xúc, trùng, đã xử lý', () => {
  const g = (o) => ({ id: Math.random() + '', tacGia: 'A', noiDung: 'abc', coMedia: false, quangCao: false, coNutThich: true, daThaCamXuc: false, link: null, ...o });
  const ds = [g({ link: 'L1' }), g({ link: 'L1' }), g({ link: 'L2', quangCao: true }), g({ link: 'L3', daThaCamXuc: true }), g({ link: 'L4' }), g({ tacGia: '' })];
  const kq = locBai(ds, (k) => k === 'L4');
  assert.deepEqual(kq.map(khoaBai), ['L1']);
});

test('sổ ghi: đếm hôm nay và chống trùng (lỗi không tính là đã xử lý)', () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'xk-')), 'so.jsonl');
  ghiSo({ trang: 'p', loai: 'binh_luan', khoa: 'k1' }, f);
  ghiSo({ trang: 'p', loai: 'loi', khoa: 'k2' }, f);
  const so = docSo(f);
  assert.equal(demHomNay('p', 'binh_luan', so), 1);
  assert.equal(daXuLy('p', 'k1', so), true);
  assert.equal(daXuLy('p', 'k2', so), false);
  assert.equal(daXuLy('q', 'k1', so), false);
  fs.rmSync(path.dirname(f), { recursive: true });
});

test('giờ hoạt động theo giờ VN', () => {
  const cfg = { gioHoatDong: { batDau: '06:30', ketThuc: '22:00' } };
  assert.equal(trongGioHoatDong(cfg, new Date('2026-12-15T01:00:00Z')), true); // 08:00 VN
  assert.equal(trongGioHoatDong(cfg, new Date('2026-12-15T16:00:00Z')), false); // 23:00 VN
});
