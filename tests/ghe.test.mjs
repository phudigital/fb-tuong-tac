import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chonNguoi } from '../src/lib/ghe.mjs';
import { taoPromptGhe, chuanHoaGhe } from '../src/lib/cham-bai.mjs';
import { daGhe } from '../src/lib/so-ghi.mjs';

const NOW = new Date('2026-12-15T05:00:00Z');
const truoc = (ngay) => new Date(NOW.getTime() - ngay * 86400_000);
const nguoi = (ten, link, binhLuanCuaHo = 'Đẹp quá trời') => ({ ten, link, tu: 'bài nhóm', binhLuanCuaHo });
const coBan = { ma: 'fb-a', tenTrang: 'Số Ơi', soNgay: 14, toiDa: 10, tuNe: [], so: [], ngoai: null, now: NOW, xao: false };

test('chonNguoi: khử trùng theo link chuẩn hoá, giữ link chuẩn', () => {
  const ds = chonNguoi([nguoi('Bin', 'https://m.facebook.com/bin.hung/?x=1'), nguoi('Bin', 'https://www.facebook.com/bin.hung')], coBan);
  assert.equal(ds.length, 1);
  assert.equal(ds[0].link, 'https://www.facebook.com/bin.hung');
});

test('chonNguoi: bỏ chính Trang và người không có link', () => {
  const ds = chonNguoi([nguoi('Số Ơi', 'https://www.facebook.com/sooi'), nguoi('An', ''), nguoi('Lan', 'https://www.facebook.com/lan')], coBan);
  assert.deepEqual(ds.map((x) => x.ten), ['Lan']);
});

test('chonNguoi: bỏ người đã ghé trong sổ của bộ máy', () => {
  const so = [{ ts: truoc(3).toISOString(), trang: 'fb-a', loai: 'ghe', khoa: 'https://www.facebook.com/lan' }];
  const ds = chonNguoi([nguoi('Lan', 'https://www.facebook.com/lan/'), nguoi('Mai', 'https://www.facebook.com/mai')], { ...coBan, so });
  assert.deepEqual(ds.map((x) => x.ten), ['Mai']);
});

test('chonNguoi: sổ ngoài — bỏ qua thì loại, đã ghé gần thì loại, ghé xa thì giữ', () => {
  const ngoai = new Map([
    ['https://www.facebook.com/a', { trangThai: 'bo-qua', luc: null }],
    ['https://www.facebook.com/b', { trangThai: 'da-ghe', luc: truoc(3) }],
    ['https://www.facebook.com/c', { trangThai: 'da-ghe', luc: truoc(20) }],
    ['https://www.facebook.com/d', { trangThai: 'chua', luc: null }],
  ]);
  const ds = chonNguoi(['a', 'b', 'c', 'd'].map((x) => nguoi(x, `https://www.facebook.com/${x}`)), { ...coBan, ngoai });
  assert.deepEqual(ds.map((x) => x.ten), ['c', 'd']);
});

test('chonNguoi: từ né theo nguyên từ trong tên hoặc bình luận; cắt theo toiDa', () => {
  const ds = chonNguoi(
    [
      nguoi('Shop Bán Đồ', 'https://www.facebook.com/s1'),
      nguoi('Hoa', 'https://www.facebook.com/s2', 'ai cần bán hàng ib mình'),
      nguoi('Bánh Mì Cô Ba', 'https://www.facebook.com/s3'),
      nguoi('Tú', 'https://www.facebook.com/s4'),
      nguoi('Vy', 'https://www.facebook.com/s5'),
    ],
    { ...coBan, tuNe: ['bán'], toiDa: 2 },
  );
  assert.deepEqual(ds.map((x) => x.ten), ['Bánh Mì Cô Ba', 'Tú']);
});

test('daGhe: người đã bỏ qua (bo_qua laNguoi) cũng tính là đã ghé', () => {
  const so = [{ ts: truoc(1).toISOString(), trang: 'fb-a', loai: 'bo_qua', laNguoi: true, khoa: 'https://www.facebook.com/x' }];
  assert.equal(daGhe('fb-a', 'https://www.facebook.com/x', 14, so, NOW), true);
  const so2 = [{ ts: truoc(1).toISOString(), trang: 'fb-a', loai: 'bo_qua', khoa: 'https://www.facebook.com/x' }];
  assert.equal(daGhe('fb-a', 'https://www.facebook.com/x', 14, so2, NOW), false);
});

const bai = [{ id: 'a', noiDung: 'Chiều nay đi câu cá' }, { id: 'b', noiDung: 'Món canh chua' }];

test('chuanHoaGhe: id lạ → bỏ qua; bo_qua true giữ lý do', () => {
  assert.equal(chuanHoaGhe([{ id: 'z', cam_xuc: 'Thích' }], bai).boQua, true);
  const r = chuanHoaGhe({ bo_qua: true, ly_do: 'trang bán hàng' }, bai);
  assert.equal(r.boQua, true);
  assert.equal(r.id, null);
  assert.equal(r.lyDo, 'trang bán hàng');
});

test('chuanHoaGhe: câu có link → binhLuan null nhưng vẫn thả cảm xúc; cảm xúc lạ → Thích', () => {
  const r = chuanHoaGhe([{ id: 'b', cam_xuc: 'Haha', binh_luan: 'xem thêm ở www.abc.vn nha' }], bai);
  assert.equal(r.boQua, false);
  assert.equal(r.id, 'b');
  assert.equal(r.camXuc, 'Thích');
  assert.equal(r.binhLuan, null);
  assert.equal(r.loiCau, 'có link');
  const ok = chuanHoaGhe([{ id: 'a', cam_xuc: 'Yêu thích', binh_luan: '"Câu được con nào to chưa anh 😄"' }], bai);
  assert.equal(ok.binhLuan, 'Câu được con nào to chưa anh 😄');
  assert.equal(ok.camXuc, 'Yêu thích');
});

test('taoPromptGhe: có tên Trang, tên người, bài (dữ liệu), yêu cầu trả JSON', () => {
  const p = taoPromptGhe({ ten: 'Số Ơi', giongVan: 'thân thiện' }, { loai: 'nhom', ten: 'Hội Câu Cá' }, nguoi('Bin', 'https://www.facebook.com/bin'), bai, ['câu cũ']);
  assert.match(p, /Số Ơi/);
  assert.match(p, /Bin/);
  assert.match(p, /Chiều nay đi câu cá/);
  assert.match(p, /Hội Câu Cá/);
  assert.match(p, /bo_qua/);
  assert.match(p, /câu cũ/);
});
