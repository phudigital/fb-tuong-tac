import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MOOD_SAN, MOOD, TRAN_MOOD, O_MOOD, dsMood, timMood, kiemMood, apMood } from '../src/lib/mood.mjs';

const cfg = (them = {}) => ({
  trang: [{
    ma: 'fb-a', ten: 'A', mood: 'deu-dan', ...them,
    tranNgay: { binhLuan: 40, camXuc: 50, ghe: 15 },
    nguon: [
      { id: 'bang-tin', loai: 'bang-tin', moiLuot: { cuon: 10, binhLuan: 3, camXuc: 6 }, moiNgay: { binhLuan: 8, camXuc: 15 } },
      { id: 'nhom-1', loai: 'nhom', url: 'https://www.facebook.com/groups/1', moiNgay: { binhLuan: 25, camXuc: 30, ghe: 10 } },
      { id: 'nhom-2', loai: 'nhom', url: 'https://www.facebook.com/groups/2' },
      { id: 'bai-minh', loai: 'bai-minh', moiLuot: { ghe: 4 }, moiNgay: { ghe: 15 } },
    ],
  }],
});
const nguon = (c, id) => c.trang[0].nguon.find((n) => n.id === id);

test('mood có sẵn: 4 mood, đúng mã, hợp lệ', () => {
  assert.deepEqual(MOOD_SAN.map((m) => m.ma), ['khoi-dong', 'deu-dan', 'tang-toc', 'nghi']);
  assert.deepEqual(timMood({}, 'tang-toc').tranNgay, { binhLuan: 40, camXuc: 60, ghe: 15 });
  assert.deepEqual(timMood({}, 'nghi').nguon['bai-minh'], { moiLuot: { ghe: 0 }, moiNgay: { ghe: 0 } });
  for (const m of MOOD_SAN) assert.deepEqual(kiemMood(m), []);
  for (const m of MOOD_SAN) assert.deepEqual(Object.keys(m.nguon).sort(), Object.keys(O_MOOD).sort());
});

test('apMood: Trang không mood giữ nguyên', () => {
  const c = cfg({ mood: undefined });
  const truoc = structuredClone(c);
  assert.deepEqual(apMood(c), truoc);
  assert.equal(c.trang[0][MOOD], undefined);
});

test('apMood: lấy số của mood cho mọi ô mood quản', () => {
  const c = apMood(cfg());
  assert.deepEqual(c.trang[0].tranNgay, { binhLuan: 20, camXuc: 40, ghe: 10 });
  assert.deepEqual(nguon(c, 'nhom-1').moiNgay, { binhLuan: 8, camXuc: 15, ghe: 4 });
  assert.deepEqual(nguon(c, 'nhom-2').moiLuot, { cuon: 8, binhLuan: 2, camXuc: 5, ghe: 2 });
  assert.equal(nguon(c, 'nhom-2').diemBinhLuan, 8);
  assert.equal(nguon(c, 'bai-minh').moiNgay.ghe, 8);
  assert.equal(nguon(c, 'nhom-1').url, 'https://www.facebook.com/groups/1');
  assert.deepEqual(c.trang[0][MOOD], { ma: 'deu-dan', ten: 'Đều đặn', mat: false, chinhRieng: 0 });
});

test('apMood: ô chỉnh riêng giữ số của Trang', () => {
  const c = apMood(cfg({ chinhRieng: ['tranNgay.binhLuan', 'nguon.nhom-1.moiNgay.binhLuan'] }));
  assert.equal(c.trang[0].tranNgay.binhLuan, 40);
  assert.equal(c.trang[0].tranNgay.camXuc, 40);
  assert.deepEqual(nguon(c, 'nhom-1').moiNgay, { binhLuan: 25, camXuc: 15, ghe: 4 });
  assert.equal(nguon(c, 'nhom-2').moiNgay.binhLuan, 8);
  assert.equal(c.trang[0][MOOD].chinhRieng, 2);
});

test('apMood: mood không còn → giữ số của Trang, đánh dấu', () => {
  const c = cfg({ mood: 'khong-co' });
  const truoc = structuredClone(c);
  apMood(c);
  assert.deepEqual(JSON.parse(JSON.stringify(c)), truoc); // qua JSON: deepEqual so cả khoá Symbol
  assert.deepEqual(c.trang[0][MOOD], { ma: 'khong-co', ten: 'khong-co', mat: true, chinhRieng: 0 });
});

test('apMood: mục trong cfg.mood thay hẳn mood có sẵn; thiếu ô thì Trang giữ số', () => {
  const c = cfg();
  c.mood = [{ ma: 'deu-dan', ten: 'Đều đặn', tranNgay: { binhLuan: 12 } }];
  apMood(c);
  assert.deepEqual(c.trang[0].tranNgay, { binhLuan: 12, camXuc: 50, ghe: 15 });
  assert.equal(nguon(c, 'nhom-1').moiNgay.binhLuan, 25);
});

test('apMood: trần lấy từ mood bị chặn ở 40 / 100 / 30', () => {
  const c = cfg({ mood: 'qua-tay' });
  c.mood = [{ ma: 'qua-tay', ten: 'Quá tay', tranNgay: { binhLuan: 90, camXuc: 500, ghe: 99 } }];
  apMood(c);
  assert.deepEqual(c.trang[0].tranNgay, TRAN_MOOD);
});

test('apMood: dạng sai không làm vỡ', () => {
  for (const mood of ['x', 7, null, [null, 5, 'a', { ma: 'deu-dan', tranNgay: { binhLuan: 'nhiều', camXuc: -3 }, nguon: 'sai' }]]) {
    for (const chinhRieng of ['abc', [5, null, 'nguon.khong-co.moiNgay.ghe', 'tranNgay.khong']]) {
      const c = cfg({ chinhRieng });
      c.mood = mood;
      assert.doesNotThrow(() => apMood(c));
      assert.equal(c.trang[0][MOOD].chinhRieng, 0);
    }
  }
  const c = cfg();
  c.mood = [{ ma: 'deu-dan', ten: 'Đ', tranNgay: { binhLuan: 'nhiều', camXuc: -3 } }];
  apMood(c);
  assert.deepEqual(c.trang[0].tranNgay, { binhLuan: 40, camXuc: 50, ghe: 15 });
  assert.doesNotThrow(() => apMood({}));
  assert.doesNotThrow(() => apMood({ trang: 'sai' }));
});

test('apMood: Trang kiểu cũ dùng khối bảng tin', () => {
  const c = { trang: [{ ma: 'fb-c', mood: 'deu-dan', chinhRieng: ['nguon.bang-tin.moiNgay.camXuc'],
    moiLuot: { cuon: 9, binhLuan: 2, camXuc: 5 }, moiNgay: { binhLuan: 7, camXuc: 18 } }] };
  apMood(c);
  assert.deepEqual(c.trang[0].moiLuot, { cuon: 10, binhLuan: 3, camXuc: 6 });
  assert.deepEqual(c.trang[0].moiNgay, { binhLuan: 8, camXuc: 18 });
  assert.equal(c.trang[0].nguon, undefined);
});

test('dsMood: có sẵn trước, tự tạo sau, đánh dấu đã sửa', () => {
  assert.deepEqual(dsMood({}).map((m) => [m.ma, m.san, m.daSua]),
    [['khoi-dong', true, false], ['deu-dan', true, false], ['tang-toc', true, false], ['nghi', true, false]]);
  const ds = dsMood({ mood: [{ ma: 'deu-dan', ten: 'Đều', tranNgay: {} }, { ma: 'cua-toi', ten: 'Của tôi', tranNgay: {} }, 'rác'] });
  assert.deepEqual(ds.map((m) => [m.ma, m.san, m.daSua]).slice(1), [['deu-dan', true, true], ['tang-toc', true, false], ['nghi', true, false], ['cua-toi', false, false]]);
  assert.equal(ds[1].ten, 'Đều');
});

test('kiemMood: mã sai, vượt trần, số âm', () => {
  assert.equal(kiemMood({ ma: 'Sai Mã', ten: 'x', tranNgay: {} }).length, 1);
  assert.equal(kiemMood({ ma: 'a', ten: '', tranNgay: {} }).length, 1);
  assert.equal(kiemMood({ ma: 'a', ten: 'A', tranNgay: { binhLuan: 41 } }).length, 1);
  assert.equal(kiemMood({ ma: 'a', ten: 'A', tranNgay: {}, nguon: { nhom: { moiLuot: { cuon: -1 } } } }).length, 1);
});

test('mã mood "khong" để dành cho lệnh bỏ mood: kiemMood chặn, mục sửa tay không dùng được', () => {
  assert.equal(kiemMood({ ma: 'khong', ten: 'Không', tranNgay: {} }).length, 1);
  const c = cfg({ mood: 'khong', chinhRieng: ['tranNgay.binhLuan'] });
  c.mood = [{ ma: 'khong', ten: 'Không', tranNgay: { binhLuan: 5, camXuc: 5, ghe: 5 } }];
  const truoc = structuredClone(c);
  assert.equal(dsMood(c).some((m) => m.ma === 'khong'), false);
  assert.equal(timMood(c, 'khong'), null);
  apMood(c);
  assert.deepEqual(JSON.parse(JSON.stringify(c)), truoc);
  assert.deepEqual(c.trang[0][MOOD], { ma: 'khong', ten: 'khong', mat: true, chinhRieng: 1 });
});

test('apMood: số lẻ của mood lấy phần nguyên; số riêng và ô chỉnh riêng của Trang giữ nguyên', () => {
  const c = cfg({ mood: 'le', chinhRieng: ['nguon.nhom-1.diemToiThieu'] });
  c.mood = [{ ma: 'le', ten: 'Lẻ', tranNgay: { binhLuan: 2.5, camXuc: 99.9 },
    nguon: { nhom: { moiNgay: { binhLuan: 3.7 }, diemToiThieu: 6.2 }, 'bai-minh': { moiLuot: { ghe: 0.4 } } } }];
  nguon(c, 'nhom-1').diemToiThieu = 4.5;
  apMood(c);
  assert.deepEqual(c.trang[0].tranNgay, { binhLuan: 2, camXuc: 99, ghe: 15 });
  assert.equal(nguon(c, 'nhom-1').moiNgay.binhLuan, 3);
  assert.equal(nguon(c, 'nhom-2').moiNgay.binhLuan, 3);
  assert.equal(nguon(c, 'nhom-2').diemToiThieu, 6);
  assert.equal(nguon(c, 'nhom-1').diemToiThieu, 4.5);
  assert.equal(nguon(c, 'bai-minh').moiLuot.ghe, 0);
});
