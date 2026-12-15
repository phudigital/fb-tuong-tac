import test from 'node:test';
import assert from 'node:assert/strict';
import { phutNghi, lanNghiDenHan, soNguoiLuot, choSauLuot, chonViec, trangNhip, docThamSo, sauLuotNhip } from '../src/lib/nhip.mjs';

test('phutNghi: 30, 45, 60… (mỗi lần nghỉ sau dài hơn lần trước 15 phút)', () => {
  assert.equal(phutNghi(1), 30);
  assert.equal(phutNghi(2), 45);
  assert.equal(phutNghi(3), 60);
  assert.equal(phutNghi(2, { dau: 20, tang: 10 }), 30);
});

test('lanNghiDenHan: cứ đủ 20 người thì tới lượt nghỉ kế tiếp, không nghỉ lặp', () => {
  assert.equal(lanNghiDenHan(19, 0), 0);
  assert.equal(lanNghiDenHan(20, 0), 1);
  assert.equal(lanNghiDenHan(21, 1), 0, 'đã nghỉ lần 1 rồi');
  assert.equal(lanNghiDenHan(40, 1), 2);
  assert.equal(lanNghiDenHan(43, 0), 1, 'nghỉ bù từng lần một');
});

test('soNguoiLuot: tối đa 3, không vượt mốc 20 kế tiếp, không vượt phần còn lại của giờ', () => {
  assert.equal(soNguoiLuot(0, 0, 8), 3);
  assert.equal(soNguoiLuot(18, 0, 8), 2);
  assert.equal(soNguoiLuot(19, 0, 8), 1);
  assert.equal(soNguoiLuot(5, 7, 8), 1, 'giờ này đã ghé 7, mức 8');
  assert.equal(soNguoiLuot(5, 8, 8), 0);
});

test('choSauLuot: giãn đều theo mức mỗi giờ, trừ thời gian đã chạy, ít nhất 1 phút', () => {
  assert.equal(choSauLuot(2, 6, 0), 20 * 60_000);
  assert.equal(choSauLuot(2, 6, 5 * 60_000), 15 * 60_000);
  assert.equal(choSauLuot(1, 10, 30 * 60_000), 60_000);
});

test('chonViec: xoay vòng, bỏ việc đang nguội', () => {
  const ds = ['a|bai-minh', 'b|bai-minh', 'a|nhom-1'];
  const now = 1_000_000;
  assert.deepEqual(chonViec(ds, { chiSo: 0, nguoi: {} }, now), { khoa: 'b|bai-minh', chiSo: 1 });
  assert.deepEqual(chonViec(ds, { chiSo: 1, nguoi: { 'a|nhom-1': now + 5 } }, now), { khoa: 'a|bai-minh', chiSo: 0 });
  assert.equal(chonViec(ds, { chiSo: 0, nguoi: Object.fromEntries(ds.map((k) => [k, now + 1])) }, now), null);
  assert.deepEqual(chonViec(ds, { chiSo: 2, nguoi: { 'a|bai-minh': now - 1 } }, now), { khoa: 'a|bai-minh', chiSo: 0 }, 'hết nguội thì dùng lại');
});

test('trangNhip: thêm nguồn ghé trong bộ nhớ, nâng trần hôm nay, không đổi cấu hình gốc', () => {
  const goc = { ma: 'fb-a', ten: 'A', url: 'https://www.facebook.com/a', lich: ['08:00'], tranNgay: { binhLuan: 15 } };
  const t = trangNhip(goc, { tran: { ghe: 50, binhLuan: 60 }, nhom: ['https://www.facebook.com/groups/123'] });
  assert.deepEqual(goc, { ma: 'fb-a', ten: 'A', url: 'https://www.facebook.com/a', lich: ['08:00'], tranNgay: { binhLuan: 15 } });
  assert.deepEqual(t.tranNgay, { binhLuan: 60, ghe: 50 });
  const ids = t.nguon.map((n) => n.id);
  assert.deepEqual(ids, ['bang-tin', 'bai-minh', 'nhom-123']);
  const bm = t.nguon[1];
  assert.equal(bm.loai, 'bai-minh');
  assert.equal(bm.moiNgay.ghe, 50);
  const nh = t.nguon[2];
  assert.equal(nh.cheDo, 'ghe');
  assert.equal(nh.moiNgay.ghe, 50);
});

test('trangNhip: Trang đã có nguồn bai-minh / nhóm cùng id thì giữ cấu hình đó, chỉ nâng hạn ngày', () => {
  const goc = { ma: 'fb-a', nguon: [{ id: 'bai-minh', loai: 'bai-minh', soBai: 5, moiNgay: { ghe: 2 } }] };
  const t = trangNhip(goc, { tran: { ghe: 40 }, nhom: [] });
  assert.equal(t.nguon.length, 1);
  assert.equal(t.nguon[0].soBai, 5);
  assert.equal(t.nguon[0].moiNgay.ghe, 40);
});

test('docThamSo: mặc định và đọc cờ', () => {
  const md = docThamSo([]);
  assert.deepEqual(
    { den: md.den, moiGio: md.moiGio, moiDot: md.moiDot, nghiDau: md.nghiDau, nghiTang: md.nghiTang, thu: md.thu },
    { den: '22:00', moiGio: [5, 10], moiDot: 20, nghiDau: 30, nghiTang: 15, thu: false });
  const a = docThamSo(['--den', '21:30', '--moi-gio', '4-6', '--tran', 'ghe=50,binhLuan=60', '--nhom', 'https://www.facebook.com/groups/9', '--trang', 'fb-a,fb-b', '--thu', '--mot-luot']);
  assert.equal(a.den, '21:30');
  assert.deepEqual(a.moiGio, [4, 6]);
  assert.deepEqual(a.tran, { ghe: 50, binhLuan: 60 });
  assert.deepEqual(a.nhom, ['https://www.facebook.com/groups/9']);
  assert.deepEqual(a.trang, ['fb-a', 'fb-b']);
  assert.equal(a.thu, true);
  assert.equal(a.motLuot, true);
  assert.throws(() => docThamSo(['--den', '25:00']), /HH:MM/);
  assert.throws(() => docThamSo(['--moi-gio', '10-5']), /moi-gio/);
});

test('trangNhip: Trang chưa có link Fanpage (url) thì không tự thêm nguồn bai-minh (nguồn này cần link)', () => {
  const t = trangNhip({ ma: 'fb-b', ten: 'B', nguon: [{ id: 'bang-tin', loai: 'bang-tin', bat: true }] }, { tran: { ghe: 50 } });
  assert.equal(t.nguon.some((n) => n.loai === 'bai-minh'), false);
  const coLink = trangNhip({ ma: 'fb-b', ten: 'B', url: 'https://www.facebook.com/b', nguon: [] }, { tran: { ghe: 50 } });
  assert.equal(coLink.nguon.some((n) => n.loai === 'bai-minh'), true);
});

test('sauLuotNhip: Trang chưa vào nhóm thì bỏ nguồn cả ngày, không tính lỗi liên tiếp', () => {
  assert.deepEqual(sauLuotNhip({ ghe: 0, loi: 1, chuaVaoNhom: true }, 2), { phut: 24 * 60, loiLienTiep: 2 });
  assert.deepEqual(sauLuotNhip({ ghe: 0, loi: 1 }, 1), { phut: 90, loiLienTiep: 2 });
  assert.deepEqual(sauLuotNhip({ ghe: 2, loi: 1 }, 2), { phut: 0, loiLienTiep: 0 });
  assert.deepEqual(sauLuotNhip({ ghe: 0, loi: 0 }, 1), { phut: 90, loiLienTiep: 1 });
  assert.deepEqual(sauLuotNhip({ boQua: 'Trang đang có lượt khác', ghe: 0, loi: 0 }, 1), { phut: 5, loiLienTiep: 1 });
  assert.deepEqual(sauLuotNhip({ boQua: 'hết hạn mức ghé', ghe: 0, loi: 0 }, 0), { phut: 24 * 60, loiLienTiep: 0 });
  assert.deepEqual(sauLuotNhip({ boQua: 'Trang đang tạm dừng', ghe: 0, loi: 0 }, 0), { phut: 60, loiLienTiep: 0 });
  assert.deepEqual(sauLuotNhip({ boQua: 'ngoài giờ', ghe: 0, loi: 0 }, 0), { phut: 30, loiLienTiep: 0 });
});

test('chonViec: bỏ qua mọi việc của Trang đang có lượt khác chạy (khoá), sang Trang khác ngay', () => {
  const ds = ['a|nhom-1', 'a|nhom-2', 'a|nhom-3', 'b|bai-minh'];
  const now = 1_000_000;
  const ban = new Set(['a']);
  assert.deepEqual(chonViec(ds, { chiSo: -1, nguoi: {} }, now, ban), { khoa: 'b|bai-minh', chiSo: 3 });
  assert.equal(chonViec(['a|nhom-1', 'a|nhom-2'], { chiSo: -1, nguoi: {} }, now, ban), null, 'chỉ còn Trang bận → null');
  assert.deepEqual(chonViec(ds, { chiSo: -1, nguoi: {} }, now), { khoa: 'a|nhom-1', chiSo: 0 }, 'không truyền ban → như cũ');
});

test('viecCanNguoi: Trang đủ hạn mức / tạm dừng thì nguội mọi việc của Trang đó; lý do khác chỉ nguội việc vừa chạy', async () => {
  const { viecCanNguoi } = await import('../src/lib/nhip.mjs');
  const ds = ['a|bai-minh', 'a|nhom-1', 'b|nhom-1', 'a|nhom-2'];
  assert.deepEqual(viecCanNguoi(ds, 'a|nhom-1', { boQua: 'đã đủ hạn mức hôm nay' }), ['a|bai-minh', 'a|nhom-1', 'a|nhom-2']);
  assert.deepEqual(viecCanNguoi(ds, 'a|nhom-1', { boQua: 'Trang đang tạm dừng tới 20:00' }), ['a|bai-minh', 'a|nhom-1', 'a|nhom-2']);
  assert.deepEqual(viecCanNguoi(ds, 'a|nhom-1', { boQua: 'Trang đang có lượt khác' }), ['a|nhom-1']);
  assert.deepEqual(viecCanNguoi(ds, 'b|nhom-1', { ghe: 0, loi: 0 }), ['b|nhom-1']);
});
