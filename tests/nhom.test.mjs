import { test } from 'node:test';
import assert from 'node:assert/strict';
import { urlNhom, danhGiaVaoNhom, locBaiNhom } from '../src/nguon/nhom.mjs';
import { taoPrompt } from '../src/lib/cham-bai.mjs';
import { tuoiBaiTuNhan } from '../src/lib/bang-tin.mjs';

const G = 'https://www.facebook.com/groups/1420769799809927';

test('urlNhom: sapXep moi → thêm sorting_setting=CHRONOLOGICAL; noi-bat → giữ nguyên', () => {
  assert.equal(urlNhom({ url: G, sapXep: 'moi' }), `${G}/?sorting_setting=CHRONOLOGICAL`);
  assert.equal(urlNhom({ url: `${G}/`, sapXep: 'moi' }), `${G}/?sorting_setting=CHRONOLOGICAL`);
  assert.equal(urlNhom({ url: G, sapXep: 'noi-bat' }), G);
  assert.equal(urlNhom({ url: `${G}?ref=share`, sapXep: 'moi' }), `${G}/?sorting_setting=CHRONOLOGICAL`);
});

test('danhGiaVaoNhom: nút Tham gia hoặc ô soạn tên người khác → TRANG_CHUA_VAO_NHOM; đúng tên Trang → ok', () => {
  assert.equal(danhGiaVaoNhom({ coNutThamGia: true, nhanOSoan: 'Bình luận dưới tên Số Ơi', tenTrang: 'Số Ơi' }), 'TRANG_CHUA_VAO_NHOM');
  assert.equal(danhGiaVaoNhom({ coNutThamGia: false, nhanOSoan: 'Bình luận dưới tên Nguyễn Văn A', tenTrang: 'Số Ơi' }), 'TRANG_CHUA_VAO_NHOM');
  assert.equal(danhGiaVaoNhom({ coNutThamGia: false, nhanOSoan: '', tenTrang: 'Số Ơi' }), 'TRANG_CHUA_VAO_NHOM');
  assert.equal(danhGiaVaoNhom({ coNutThamGia: false, nhanOSoan: 'Viết bình luận… Bình luận dưới tên Số Ơi', tenTrang: 'Số Ơi' }), 'ok');
});

test('locBaiNhom: bỏ bài cũ hơn baiToiDaNgay và bài có từ né; tuổi không rõ thì giữ', () => {
  const bai = [
    { id: 'a', tacGia: 'An', noiDung: 'Chiều quê đẹp quá', tuoiNgay: 1 },
    { id: 'b', tacGia: 'Bình', noiDung: 'Hoàng hôn sông Hậu', tuoiNgay: 5 },
    { id: 'c', tacGia: 'Cúc', noiDung: 'Cần bán xoài cát giá tốt', tuoiNgay: 0 },
    { id: 'd', tacGia: 'Shop Inbox Nhanh', noiDung: 'Ảnh đẹp', tuoiNgay: 0 },
    { id: 'e', tacGia: 'Em', noiDung: 'Bánh xèo nóng giòn', tuoiNgay: null },
  ];
  const kq = locBaiNhom(bai, { baiToiDaNgay: 3, tuNe: ['bán', 'inbox'] });
  assert.deepEqual(kq.map((b) => b.id), ['a', 'e']);
});

test('taoPrompt: có ngữ cảnh nhóm → nêu tên nhóm, chủ đề, giọng văn nhóm; không có → như cũ', () => {
  const trang = { ten: 'Số Ơi', giongVan: 'giọng Trang', chuDeUuTien: ['AI'] };
  const bai = [{ id: 'x', tacGia: 'A', noiDung: 'abc' }];
  const p = taoPrompt(trang, bai, [], { tenNhom: 'Hội Yêu Miền Tây', chuDe: ['cá linh'], giongVan: 'giọng nhóm mộc mạc' });
  assert.match(p, /Hội Yêu Miền Tây/);
  assert.match(p, /cá linh/);
  assert.match(p, /giọng nhóm mộc mạc/);
  const p0 = taoPrompt(trang, bai, []);
  assert.doesNotMatch(p0, /nhóm "/);
  assert.match(p0, /giọng Trang/);
});

test('tuoiBaiTuNhan: nhãn thời gian ở link bài → số ngày; chữ lạ → null', () => {
  const NOW = new Date('2026-12-15T05:00:00Z');
  assert.equal(tuoiBaiTuNhan('3 ngày', NOW), 3);
  assert.equal(tuoiBaiTuNhan('12 tháng 12 lúc 08:00', NOW), 3);
  assert.equal(tuoiBaiTuNhan('Xem thêm', NOW), null);
});

test('chonNhanGio: lấy nhãn đầu tiên hiểu được, bỏ chữ mô tả ảnh', async () => {
  const { chonNhanGio } = await import('../src/lib/bang-tin.mjs');
  const NOW = new Date('2026-12-15T05:00:00Z');
  assert.deepEqual(chonNhanGio(['Có thể là hình ảnh về văn bản', '11 phút', '6 phút'], NOW), { nhanGio: '11 phút', tuoiNgay: 0 });
  assert.deepEqual(chonNhanGio(['0:01 / 2:28', ''], NOW), { nhanGio: '', tuoiNgay: null });
  assert.deepEqual(chonNhanGio(undefined, NOW), { nhanGio: '', tuoiNgay: null });
});
