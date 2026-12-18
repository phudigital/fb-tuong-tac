import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.XKFB_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-nhip-'));
const { loaiChinh, tienDo, chonViec, sauLuot, luotKe, docNhip, ghiNhip, cauHinhNhip, nhipTrangThai } = await import('../src/lib/lich-nhip.mjs');

const luc = (hhmm, ngay = '2026-12-15') => new Date(`${ngay}T${hhmm}:00+07:00`);
const gio = (d) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(11, 16);
const bt = (moiNgay = { camXuc: 20, binhLuan: 8 }) => ({ id: 'bang-tin', loai: 'bang-tin', moiNgay });
const cfgVoi = (...trang) => ({ gioHoatDong: { batDau: '05:30', ketThuc: '23:50' }, trang });
const trangA = (nguon = [bt()]) => ({ ma: 'fb-a', ten: 'A', bat: true, nguon });
const trangB = (nguon = [bt()]) => ({ ma: 'fb-b', ten: 'B', bat: true, nguon });
const cx = (ma, n, hhmm = '06:10', nguon = 'bang-tin', them = {}) =>
  Array.from({ length: n }, () => ({ ts: luc(hhmm).toISOString(), trang: ma, nguon, loai: 'cam_xuc', ...them }));
const khongDung = () => null;
const rong = () => ({ ngay: '2026-12-15', chungSom: null, nguon: {} });
const rdThap = (a) => a;

test('loaiChinh: mỗi loại nguồn tính tiến độ theo loại việc chính của nó', () => {
  assert.deepEqual(loaiChinh(bt()), ['camXuc']);
  assert.deepEqual(loaiChinh({ loai: 'bai-minh' }), ['ghe']);
  assert.deepEqual(loaiChinh({ loai: 'nhom-feed', chiBinhLuan: true }), ['binhLuan']);
  assert.deepEqual(loaiChinh({ loai: 'nhom-feed' }), ['camXuc']);
  assert.deepEqual(loaiChinh({ loai: 'nhom', cheDo: 'ghe' }), ['ghe']);
  assert.deepEqual(loaiChinh({ loai: 'nhom', cheDo: 'tuong-tac', chiBinhLuan: true }), ['binhLuan']);
  assert.deepEqual(loaiChinh({ loai: 'nhom', cheDo: 'ca-hai' }), ['camXuc', 'ghe']);
});

test('tienDo: kỳ vọng tăng đều từ 06:00 tới 17:00 (xong trước 18:00 một giờ); chỉ tiêu bị trần Trang chặn', () => {
  const nh = cauHinhNhip({});
  const t = tienDo(trangA(), bt(), cx('fb-a', 4), luc('11:30'), nh);
  assert.equal(t.chiTieu.camXuc, 20);
  assert.equal(t.lam.camXuc, 4);
  assert.equal(t.kyVong.camXuc, 10);
  assert.equal(t.du, false);
  assert.ok(Math.abs(t.tyLe - 0.3) < 1e-9);
  const tran = tienDo({ ...trangA(), tranNgay: { camXuc: 12 } }, bt(), [], luc('17:30'), nh);
  assert.equal(tran.chiTieu.camXuc, 12);
  assert.equal(tran.kyVong.camXuc, 12);
  // cảm xúc làm lúc ghé người không tính vào nguồn (giống hạn mức)
  assert.equal(tienDo(trangA(), bt(), cx('fb-a', 5, '06:10', 'bang-tin', { ghe: true }), luc('11:30'), nh).lam.camXuc, 0);
});

test('chonViec: 06:00 chưa ai chậm; trước 06:00 và ngoài giờ hoạt động không chạy', () => {
  const cfg = cfgVoi(trangA());
  assert.equal(chonViec(cfg, luc('06:00'), rong(), [], { tamDung: khongDung }), null);
  assert.equal(chonViec(cfg, luc('05:50'), rong(), [], { tamDung: khongDung }), null);
  assert.equal(chonViec({ ...cfg, gioHoatDong: { batDau: '07:00', ketThuc: '22:00' } }, luc('06:50'), rong(), [], { tamDung: khongDung }), null);
  const v = chonViec(cfg, luc('06:40'), rong(), [], { tamDung: khongDung });
  assert.equal(v.trang.ma, 'fb-a');
  assert.match(v.lyDo, /chậm 1 cảm xúc/);
});

test('chonViec: nguồn chậm nhất (theo tỷ lệ) chạy trước', () => {
  const cfg = cfgVoi(trangA(), trangB());
  const so = [...cx('fb-a', 8), ...cx('fb-b', 2)];
  const v = chonViec(cfg, luc('11:30'), rong(), so, { tamDung: khongDung });
  assert.equal(v.trang.ma, 'fb-b');
  assert.match(v.lyDo, /chậm 8 cảm xúc/);
});

test('chonViec: đúng nhịp thì không chạy', () => {
  assert.equal(chonViec(cfgVoi(trangA()), luc('11:30'), rong(), cx('fb-a', 10), { tamDung: khongDung }), null);
});

test('chonViec: bỏ Trang/nguồn tắt, tạm dừng, đang nghỉ, dừng hôm nay, nghỉ chung', () => {
  const now = luc('11:30');
  const cfg = cfgVoi({ ...trangA(), bat: false }, trangB([{ ...bt(), bat: false }]));
  assert.equal(chonViec(cfg, now, rong(), [], { tamDung: khongDung }), null);
  const cfg2 = cfgVoi(trangA());
  assert.equal(chonViec(cfg2, now, rong(), [], { tamDung: (ma) => (ma === 'fb-a' ? { den: 'x' } : null) }), null);
  const nghi = { ...rong(), nguon: { 'fb-a|bang-tin': { som: luc('11:45').toISOString(), rong: 0 } } };
  assert.equal(chonViec(cfg2, now, nghi, [], { tamDung: khongDung }), null);
  const dung = { ...rong(), nguon: { 'fb-a|bang-tin': { dung: true, rong: 4 } } };
  assert.equal(chonViec(cfg2, now, dung, [], { tamDung: khongDung }), null);
  const chung = { ...rong(), chungSom: luc('11:35').toISOString() };
  assert.equal(chonViec(cfg2, now, chung, [], { tamDung: khongDung }), null);
  assert.equal(chonViec(cfgVoi({ ...trangA(), nguon: [{ id: 'x', loai: 'la' }] }), now, rong(), [], { tamDung: khongDung }), null);
});

test('chonViec: sang ngày mới thì trạng thái nghỉ / dừng của hôm qua không còn tác dụng', () => {
  const cu = { ngay: '2026-12-14', chungSom: luc('23:59', '2026-12-15').toISOString(), nguon: { 'fb-a|bang-tin': { dung: true, rong: 4, som: luc('23:00').toISOString() } } };
  const v = chonViec(cfgVoi(trangA()), luc('11:30'), cu, [], { tamDung: khongDung });
  assert.equal(v?.trang.ma, 'fb-a');
});

test('chonViec buổi tối: chỉ chạy nguồn chưa đủ hạn mức ngày', () => {
  const cfg = cfgVoi(trangA(), trangB());
  const so = [...cx('fb-a', 20), ...cx('fb-b', 15)];
  const v = chonViec(cfg, luc('19:00'), rong(), so, { tamDung: khongDung });
  assert.equal(v.trang.ma, 'fb-b');
  assert.match(v.lyDo, /tối bù: còn 5 cảm xúc/);
  assert.equal(chonViec(cfgVoi(trangA()), luc('19:00'), rong(), cx('fb-a', 20), { tamDung: khongDung }), null);
});

test('chonViec: tắt nhịp (lichNhip.bat=false) thì không chọn gì — dịch vụ dùng mốc giờ cũ', () => {
  assert.equal(chonViec({ ...cfgVoi(trangA()), lichNhip: { bat: false } }, luc('11:30'), rong(), [], { tamDung: khongDung }), null);
});

test('sauLuot: có tương tác → nghỉ 40–90 phút; rỗng → bù sau 30–45 phút; 4 lần rỗng liền → dừng hôm nay', () => {
  const st = rong();
  const cfg = cfgVoi(trangA());
  const t = trangA();
  const n = bt();
  let r = sauLuot(st, cfg, t, n, { camXuc: 5, binhLuan: 1, ghe: 0, loi: 0 }, luc('08:00'), { rd: rdThap });
  const s = st.nguon['fb-a|bang-tin'];
  assert.equal(gio(new Date(s.som)), '08:40');
  assert.equal(gio(new Date(st.chungSom)), '08:05');
  assert.equal(s.lanCuoi.camXuc, 5);
  assert.equal(r.dungHomNay, false);
  for (let i = 1; i <= 3; i++) {
    r = sauLuot(st, cfg, t, n, { camXuc: 0, binhLuan: 0, ghe: 0, loi: 6 }, luc('09:00'), { rd: rdThap });
    assert.equal(s.rong, i);
    assert.equal(r.dungHomNay, false);
  }
  assert.equal(gio(new Date(s.som)), '09:30');
  r = sauLuot(st, cfg, t, n, { camXuc: 0, binhLuan: 0, ghe: 0, loi: 1 }, luc('10:00'), { rd: rdThap });
  assert.equal(r.dungHomNay, true);
  assert.equal(s.dung, true);
  sauLuot(st, cfg, t, n, { camXuc: 1, binhLuan: 0, ghe: 0, loi: 0 }, luc('10:30'), { rd: rdThap });
  assert.equal(s.rong, 0);
});

test('sauLuot: lượt bị bỏ qua → thử lại sau 10 phút, không tính rỗng; buổi tối nghỉ 60–120', () => {
  const st = rong();
  const cfg = cfgVoi(trangA());
  sauLuot(st, cfg, trangA(), bt(), { camXuc: 0, binhLuan: 0, ghe: 0, loi: 0, boQua: 'Trang đang có lượt khác chạy' }, luc('08:00'), { rd: rdThap });
  const s = st.nguon['fb-a|bang-tin'];
  assert.equal(gio(new Date(s.som)), '08:10');
  assert.equal(s.rong, 0);
  assert.equal(s.lanCuoi.boQua, 'Trang đang có lượt khác chạy');
  sauLuot(st, cfg, trangA(), bt(), { camXuc: 2, binhLuan: 0, ghe: 0, loi: 0 }, luc('19:00'), { rd: rdThap });
  assert.equal(gio(new Date(s.som)), '20:00');
});

test('luotKe: dự kiến lúc nguồn bắt đầu chậm, lúc hết nghỉ, hoặc đã đủ', () => {
  const cfg = cfgVoi(trangA());
  const t = trangA();
  // 6/20 → kỳ vọng vượt 6 sau 06:00 + 0.3 × 660 phút = 09:18
  let k = luotKe(cfg, t, bt(), rong(), cx('fb-a', 6), luc('08:00'), { tamDung: khongDung });
  assert.equal(gio(k.luc), '09:19');
  assert.equal(k.lyDo, 'đúng nhịp');
  k = luotKe(cfg, t, bt(), rong(), cx('fb-a', 2), luc('11:30'), { tamDung: khongDung });
  assert.equal(gio(k.luc), '11:30');
  assert.match(k.lyDo, /đang chậm 8 cảm xúc/);
  const nghi = { ...rong(), nguon: { 'fb-a|bang-tin': { som: luc('12:10').toISOString(), rong: 1 } } };
  k = luotKe(cfg, t, bt(), nghi, cx('fb-a', 2), luc('11:30'), { tamDung: khongDung });
  assert.equal(gio(k.luc), '12:10');
  assert.match(k.lyDo, /bù sau lượt không tương tác/);
  k = luotKe(cfg, t, bt(), rong(), cx('fb-a', 20), luc('11:30'), { tamDung: khongDung });
  assert.equal(k.luc, null);
  assert.equal(k.lyDo, 'đã đủ hôm nay');
  k = luotKe(cfg, t, bt(), rong(), [], luc('05:40'), { tamDung: khongDung });
  assert.equal(gio(k.luc), '06:01');
  k = luotKe(cfg, t, bt(), { ...rong(), nguon: { 'fb-a|bang-tin': { dung: true, rong: 4 } } }, [], luc('11:30'), { tamDung: khongDung });
  assert.equal(k.luc, null);
  assert.match(k.lyDo, /dừng hôm nay/);
  k = luotKe(cfg, t, bt(), rong(), cx('fb-a', 15), luc('19:00'), { tamDung: khongDung });
  assert.match(k.lyDo, /tối bù: còn 5 cảm xúc/);
});

test('docNhip / ghiNhip: lưu qua lần khởi động lại; tệp hỏng → trạng thái rỗng', () => {
  const st = rong();
  st.nguon['fb-a|bang-tin'] = { rong: 2, som: luc('09:00').toISOString() };
  ghiNhip(st);
  assert.deepEqual(docNhip(luc('10:00')).nguon['fb-a|bang-tin'].rong, 2);
  fs.writeFileSync(path.join(process.env.XKFB_DATA, 'lich-nhip.json'), '{hỏng');
  assert.deepEqual(docNhip(luc('10:00')).nguon, {});
});

test('nhipTrangThai: mô tả ngắn cho app', () => {
  assert.match(nhipTrangThai({}), /06:00–18:00/);
  assert.equal(nhipTrangThai({ lichNhip: { bat: false } }), null);
});

test('cauHinhNhip: khoảng nghỉ sai dạng (thiếu số, không phải mảng) → dùng mặc định', () => {
  const nh = cauHinhNhip({ lichNhip: { nghi: [40], nghiToi: 'x', nghiSauRong: [30, 'a'], nghiChung: [7, 9], nghiBoQua: 'z', rongToiDa: -1 } });
  assert.deepEqual(nh.nghi, [40, 90]);
  assert.deepEqual(nh.nghiToi, [60, 120]);
  assert.deepEqual(nh.nghiSauRong, [30, 45]);
  assert.deepEqual(nh.nghiChung, [7, 9]);
  assert.equal(nh.nghiBoQua, 10);
  assert.equal(nh.rongToiDa, 4);
});

test('sauLuot: lượt 0 tương tác mà không lỗi (hết bài/người mới) → nghỉ như thường, không tính rỗng, không dừng', () => {
  const st = rong();
  const cfg = cfgVoi(trangA());
  for (let i = 0; i < 6; i++) {
    const r = sauLuot(st, cfg, trangA(), bt(), { camXuc: 0, binhLuan: 0, ghe: 0, loi: 0 }, luc('08:00'), { rd: rdThap });
    assert.equal(r.dungHomNay, false);
  }
  const s = st.nguon['fb-a|bang-tin'];
  assert.equal(s.rong, 0);
  assert.ok(!s.dung);
  assert.equal(gio(new Date(s.som)), '08:40');
  const k = luotKe(cfg, trangA(), bt(), st, cx('fb-a', 2), luc('08:10'), { tamDung: khongDung });
  assert.equal(gio(k.luc), '08:40');
  assert.match(k.lyDo, /không có việc mới/);
});

test('dừng hôm nay được gỡ khi nguồn có tương tác mới (người dùng chạy tay sau khi sửa)', () => {
  const st = rong();
  const cfg = cfgVoi(trangA());
  const so = cx('fb-a', 3);
  let r;
  for (let i = 0; i < 4; i++) r = sauLuot(st, cfg, trangA(), bt(), { camXuc: 0, binhLuan: 0, ghe: 0, loi: 2 }, luc('09:00'), { rd: rdThap, so });
  assert.equal(r.dungHomNay, true);
  assert.equal(chonViec(cfg, luc('11:30'), st, so, { tamDung: khongDung }), null);
  assert.match(luotKe(cfg, trangA(), bt(), st, so, luc('11:30'), { tamDung: khongDung }).lyDo, /dừng hôm nay/);
  const soMoi = [...so, ...cx('fb-a', 2, '11:00')];
  assert.doesNotMatch(luotKe(cfg, trangA(), bt(), st, soMoi, luc('11:30'), { tamDung: khongDung }).lyDo, /dừng hôm nay/);
  const v = chonViec(cfg, luc('11:30'), st, soMoi, { tamDung: khongDung });
  assert.equal(v?.trang.ma, 'fb-a');
  assert.ok(!st.nguon['fb-a|bang-tin'].dung);
  assert.equal(st.nguon['fb-a|bang-tin'].rong, 0);
});

test('luotKe: không hứa giờ ngoài giờ hoạt động và không sớm hơn khoảng nghỉ chung', () => {
  const cfg = { ...cfgVoi(trangA()), gioHoatDong: { batDau: '06:30', ketThuc: '22:00' } };
  let k = luotKe(cfg, trangA(), bt(), rong(), [], luc('05:40'), { tamDung: khongDung });
  assert.equal(gio(k.luc), '06:30');
  k = luotKe(cfg, trangA(), bt(), rong(), cx('fb-a', 15), luc('22:30'), { tamDung: khongDung });
  assert.equal(k.luc.toISOString(), luc('06:30', '2026-12-16').toISOString());
  assert.match(k.lyDo, /mai/);
  k = luotKe(cfg, trangA(), bt(), { ...rong(), chungSom: luc('11:40').toISOString() }, cx('fb-a', 2), luc('11:30'), { tamDung: khongDung });
  assert.equal(gio(k.luc), '11:40');
});

test('luotKe / chonViec: cấu hình lạ hoặc tệp nhịp có mục hỏng không làm sập', () => {
  const cfg = cfgVoi(trangA());
  const nhom = { id: 'n', loai: 'nhom', cheDo: 'xyz', moiNgay: { camXuc: 2, binhLuan: 2, ghe: 5 } };
  const t = trangA([nhom]);
  const so = cx('fb-a', 2, '06:10', 'n');
  const k = luotKe(cfg, t, nhom, rong(), so, luc('11:30'), { tamDung: khongDung });
  assert.ok(k.luc === null || !Number.isNaN(k.luc.getTime()));
  const hong = { ngay: '2026-12-14', chungSom: null, nguon: { 'fb-a|n': null, 'fb-a|bang-tin': 5 } };
  assert.doesNotThrow(() => chonViec(cfgVoi(trangA()), luc('11:30'), hong, [], { tamDung: khongDung }));
  assert.doesNotThrow(() => luotKe(cfgVoi(trangA()), trangA(), bt(), hong, [], luc('11:30'), { tamDung: khongDung }));
});
