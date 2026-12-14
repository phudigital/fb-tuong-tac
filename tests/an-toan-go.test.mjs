// Xuống dòng trong câu bình luận = phím Enter trên Facebook = đăng ngay (kể cả khi chạy thử). Chặn ở mọi tầng.
import test from 'node:test';
import assert from 'node:assert/strict';
import { kiemCau, chuanHoa, chuanHoaGhe } from '../src/lib/cham-bai.mjs';
import { goChu } from '../src/lib/trinh-duyet.mjs';

test('kiemCau: câu có xuống dòng bị loại', () => {
  assert.match(kiemCau('Đẹp quá nè\nchúc vui nha'), /xuống dòng/);
  assert.match(kiemCau('Đẹp quá nè\rchúc vui nha'), /xuống dòng/);
  assert.equal(kiemCau('Đẹp quá nè, chúc vui nha'), null);
});

test('chuanHoa / chuanHoaGhe: gộp xuống dòng thành một khoảng trắng', () => {
  const bai = [{ id: 'p1' }];
  const [a] = chuanHoa([{ id: 'p1', nen_tuong_tac: true, diem: 9, cam_xuc: 'Thích', binh_luan: 'Ảnh đẹp quá nè\n\nChúc cả nhà vui' }], bai);
  assert.equal(a.binhLuan, 'Ảnh đẹp quá nè Chúc cả nhà vui');
  const g = chuanHoaGhe([{ id: 'p1', cam_xuc: 'Thích', binh_luan: '  Ảnh đẹp quá nè\r\nChúc cả nhà vui  ' }], bai);
  assert.equal(g.binhLuan, 'Ảnh đẹp quá nè Chúc cả nhà vui');
});

test('goChu: không bao giờ gõ ký tự xuống dòng / tab', async () => {
  const go = [];
  const page = { keyboard: { type: async (k) => go.push(k) } };
  await goChu(page, 'ab\ncd\r\te');
  assert.ok(!go.some((k) => /[\r\n\t]/.test(k)), JSON.stringify(go));
  assert.equal(go.join(''), 'ab cd  e');
});
