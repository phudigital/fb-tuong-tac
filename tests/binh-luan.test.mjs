import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tuoiTuNhan, tachNhanBinhLuan } from '../src/lib/binh-luan.mjs';

// 15/12/2026 12:00 giờ VN
const NOW = new Date('2026-12-15T05:00:00Z');

test('tuoiTuNhan: phút / giờ / vừa xong → 0', () => {
  for (const n of ['5 phút', '3 giờ', 'Vừa xong', '12 phút trước', '1 giờ trước', '5p', '3h']) assert.equal(tuoiTuNhan(n, NOW), 0, n);
});

test('tuoiTuNhan: ngày / tuần', () => {
  assert.equal(tuoiTuNhan('2 ngày', NOW), 2);
  assert.equal(tuoiTuNhan('1 tuần', NOW), 7);
  assert.equal(tuoiTuNhan('3 tuần', NOW), 21);
  assert.equal(tuoiTuNhan('2 ngày trước', NOW), 2);
  assert.equal(tuoiTuNhan('4d', NOW), 4);
  assert.equal(tuoiTuNhan('2w', NOW), 14);
  assert.equal(tuoiTuNhan('Hôm qua', NOW), 1);
});

test('tuoiTuNhan: ngày tháng cụ thể theo giờ VN', () => {
  assert.equal(tuoiTuNhan('12 tháng 12', NOW), 3);
  assert.equal(tuoiTuNhan('12 tháng 12 lúc 20:15', NOW), 3);
  assert.equal(tuoiTuNhan('20 tháng 11, 2026', NOW), 25);
  assert.equal(tuoiTuNhan('20 tháng 12', NOW), 360); // chưa tới → năm ngoái
  // 23:30 VN ngày 14/12 = 16:30Z → vẫn là hôm nay theo giờ VN; 00:30 VN ngày 15/12 = 17:30Z → 1
  assert.equal(tuoiTuNhan('14 tháng 12', new Date('2026-12-14T16:30:00Z')), 0);
  assert.equal(tuoiTuNhan('14 tháng 12', new Date('2026-12-14T17:30:00Z')), 1);
});

test('tuoiTuNhan: năm / không hiểu → null hoặc lớn', () => {
  assert.equal(tuoiTuNhan('1 năm', NOW), 365);
  assert.equal(tuoiTuNhan('', NOW), null);
  assert.equal(tuoiTuNhan(null, NOW), null);
  assert.equal(tuoiTuNhan('Thích', NOW), null);
});

test('tachNhanBinhLuan: nhãn bình luận cấp 1 (giao diện 12/2026) → tên + giờ; phản hồi / ô soạn → null', () => {
  assert.deepEqual(tachNhanBinhLuan('Bình luận dưới tên Trần Văn Tèo vào 15 giờ trước'), { ten: 'Trần Văn Tèo', nhanGio: '15 giờ' });
  assert.deepEqual(tachNhanBinhLuan('Bình luận dưới tên Góc nhỏ bình yên vào 2 ngày trước'), { ten: 'Góc nhỏ bình yên', nhanGio: '2 ngày' });
  assert.deepEqual(tachNhanBinhLuan('Bình luận của Ba Phải 9 giờ trước'), { ten: 'Ba Phải', nhanGio: '9 giờ' });
  assert.equal(tachNhanBinhLuan('Bình luận dưới tên Miền Tây Mình Thương'), null);
  assert.equal(tachNhanBinhLuan('Phản hồi dưới tên Lan vào 3 giờ trước'), null);
  assert.equal(tachNhanBinhLuan('Xóa, ẩn hoặc báo cáo bình luận này'), null);
});
