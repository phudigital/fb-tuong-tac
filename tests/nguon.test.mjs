import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dsNguon, layNguon, idNhom, kiemTrang, tranNgay, khongGheLai } from '../src/lib/nguon.mjs';

const trangCu = {
  ma: 'fb-a', ten: 'A', bat: true,
  lich: ['08:40', '20:10'],
  moiLuot: { cuon: 9, binhLuan: 2, camXuc: 5 },
  moiNgay: { binhLuan: 7, camXuc: 18 },
};

test('dsNguon: Trang cũ không có nguon → một nguồn bang-tin lấy trường cũ', () => {
  const ds = dsNguon(trangCu);
  assert.equal(ds.length, 1);
  assert.equal(ds[0].id, 'bang-tin');
  assert.equal(ds[0].loai, 'bang-tin');
  assert.equal(ds[0].bat, true);
  assert.deepEqual(ds[0].lich, ['08:40', '20:10']);
  assert.deepEqual(ds[0].moiLuot, { cuon: 9, binhLuan: 2, camXuc: 5 });
  assert.deepEqual(ds[0].moiNgay, { binhLuan: 7, camXuc: 18 });
});

test('dsNguon: nguồn nhóm thiếu trường được điền mặc định', () => {
  const [n] = dsNguon({ ma: 'x', nguon: [{ id: 'nhom-1', loai: 'nhom', url: 'https://www.facebook.com/groups/1' }] });
  assert.deepEqual(n.moiLuot, { cuon: 8, binhLuan: 2, camXuc: 5, ghe: 2 });
  assert.deepEqual(n.moiNgay, { binhLuan: 4, camXuc: 10, ghe: 4 });
  assert.equal(n.cheDo, 'tuong-tac');
  assert.equal(n.diemToiThieu, 6);
  assert.equal(n.diemBinhLuan, 8);
  assert.equal(n.baiToiDaNgay, 3);
  assert.deepEqual(n.gheTuBai, { soBai: 4, nguoiMoiBai: 5 });
  assert.equal(n.sapXep, 'moi');
  assert.deepEqual(n.tuNe, []);
  assert.deepEqual(n.lich, []);
  assert.equal(n.bat, true);
});

test('dsNguon: nguồn nhóm giữ giá trị đã cấu hình, chỉ điền trường thiếu trong moiLuot', () => {
  const [n] = dsNguon({ ma: 'x', nguon: [{ id: 'nhom-1', loai: 'nhom', url: 'https://www.facebook.com/groups/1', cheDo: 'ca-hai', moiLuot: { binhLuan: 1 }, bat: false }] });
  assert.deepEqual(n.moiLuot, { cuon: 8, binhLuan: 1, camXuc: 5, ghe: 2 });
  assert.equal(n.cheDo, 'ca-hai');
  assert.equal(n.bat, false);
});

test('dsNguon: nguồn bai-minh thiếu trường được điền mặc định', () => {
  const [n] = dsNguon({ ma: 'x', nguon: [{ id: 'bai-minh', loai: 'bai-minh' }] });
  assert.equal(n.soBai, 10);
  assert.equal(n.moiLuot.ghe, 4);
  assert.equal(n.moiNgay.ghe, 8);
  assert.equal(n.chiNguoiTrongNgay, 7);
});

test('layNguon: trả nguồn theo id, ném lỗi tiếng Việt khi không có', () => {
  assert.equal(layNguon(trangCu, 'bang-tin').loai, 'bang-tin');
  assert.throws(() => layNguon(trangCu, 'nhom-9'), /Không có nguồn "nhom-9"/);
});

test('idNhom: lấy số / tên nhóm từ link', () => {
  assert.equal(idNhom('https://www.facebook.com/groups/1420769799809927'), '1420769799809927');
  assert.equal(idNhom('https://www.facebook.com/groups/1420769799809927/?ref=share'), '1420769799809927');
  assert.equal(idNhom('https://m.facebook.com/groups/hoimientay/'), 'hoimientay');
  assert.equal(idNhom('https://facebook.com/abc'), null);
  assert.equal(idNhom(''), null);
});

test('tranNgay / khongGheLai: mặc định và giá trị cấu hình', () => {
  assert.deepEqual(tranNgay({}), { binhLuan: 15, camXuc: 40, ghe: 10 });
  assert.deepEqual(tranNgay({ tranNgay: { binhLuan: 5 } }), { binhLuan: 5, camXuc: 40, ghe: 10 });
  assert.equal(khongGheLai({}), 14);
  assert.equal(khongGheLai({ khongGheLaiTrongNgay: 30 }), 30);
});

test('kiemTrang: lỗi link nhóm, id trùng, mốc giờ sai; cảnh báo vượt trần', () => {
  assert.deepEqual(kiemTrang(trangCu), { loi: [], canhBao: [] });
  const sai = kiemTrang({
    ma: 'x',
    nguon: [
      { id: 'nhom-1', loai: 'nhom', url: 'https://www.facebook.com/abc' },
      { id: 'nhom-1', loai: 'nhom', url: 'https://www.facebook.com/groups/1', lich: ['8:5'] },
    ],
  });
  assert.ok(sai.loi.some((l) => /link nhóm/.test(l)), sai.loi.join('|'));
  assert.ok(sai.loi.some((l) => /trùng/.test(l)), sai.loi.join('|'));
  assert.ok(sai.loi.some((l) => /HH:MM/.test(l)), sai.loi.join('|'));
  const vuot = kiemTrang({
    ma: 'x', tranNgay: { binhLuan: 25 },
    nguon: [
      { id: 'bang-tin', loai: 'bang-tin', moiNgay: { binhLuan: 20, camXuc: 20 } },
      { id: 'nhom-1', loai: 'nhom', url: 'https://www.facebook.com/groups/1', moiNgay: { binhLuan: 10 } },
    ],
  });
  assert.equal(vuot.loi.length, 0, vuot.loi.join('|'));
  assert.ok(vuot.canhBao.some((c) => /tổng/i.test(c)), vuot.canhBao.join('|'));
  assert.ok(vuot.canhBao.some((c) => /20/.test(c)), vuot.canhBao.join('|'));
});

test('kiemTrang: id sai dạng và loại lạ là lỗi', () => {
  const r = kiemTrang({ ma: 'x', nguon: [{ id: 'Nhóm 1', loai: 'nhom', url: 'https://www.facebook.com/groups/1' }, { id: 'b', loai: 'la' }] });
  assert.ok(r.loi.some((l) => /id/.test(l)), r.loi.join('|'));
  assert.ok(r.loi.some((l) => /loại/.test(l)), r.loi.join('|'));
});

// ---- Task 2: sổ ghi theo nguồn, đã ghé, hạn mức ba tầng ----
import { demHomNay, nguonCua, chuanHoaNguoi, daGhe } from '../src/lib/so-ghi.mjs';
import { hanMuc } from '../src/lib/nguon.mjs';

const NOW = new Date('2026-12-15T05:00:00Z'); // 12:00 giờ VN
const luc = (gioTruoc = 1) => new Date(NOW.getTime() - gioTruoc * 3600_000).toISOString();
const dong = (n, muc) => Array.from({ length: n }, () => ({ ts: luc(), trang: 'fb-a', ...muc }));

test('nguonCua: dòng cũ không có nguon là bang-tin', () => {
  assert.equal(nguonCua({ loai: 'binh_luan' }), 'bang-tin');
  assert.equal(nguonCua({ loai: 'binh_luan', nguon: 'nhom-1' }), 'nhom-1');
});

test('demHomNay: lọc theo nguồn, có thể bỏ dòng ghé', () => {
  const so = [
    ...dong(2, { loai: 'binh_luan' }),
    ...dong(3, { loai: 'binh_luan', nguon: 'nhom-1' }),
    ...dong(1, { loai: 'binh_luan', nguon: 'nhom-1', ghe: true }),
  ];
  assert.equal(demHomNay('fb-a', 'binh_luan', so, NOW), 6);
  assert.equal(demHomNay('fb-a', 'binh_luan', so, NOW, { nguon: 'bang-tin' }), 2);
  assert.equal(demHomNay('fb-a', 'binh_luan', so, NOW, { nguon: 'nhom-1' }), 4);
  assert.equal(demHomNay('fb-a', 'binh_luan', so, NOW, { nguon: 'nhom-1', tinhGhe: false }), 3);
});

const trangNhom = {
  ma: 'fb-a',
  nguon: [
    { id: 'bang-tin', loai: 'bang-tin', moiLuot: { cuon: 10, binhLuan: 20, camXuc: 6 }, moiNgay: { binhLuan: 20, camXuc: 20 } },
    { id: 'nhom-1', loai: 'nhom', url: 'https://www.facebook.com/groups/1', moiLuot: { binhLuan: 5, camXuc: 5, ghe: 2 }, moiNgay: { binhLuan: 4, camXuc: 10, ghe: 4 } },
    { id: 'bai-minh', loai: 'bai-minh' },
  ],
};

test('hanMuc: hạn ngày của nguồn trừ phần đã làm ở nguồn đó', () => {
  const so = dong(3, { loai: 'binh_luan', nguon: 'nhom-1' });
  const h = hanMuc(trangNhom, layNguon(trangNhom, 'nhom-1'), so, NOW);
  assert.equal(h.binhLuan, 1);
  assert.equal(h.camXuc, 5);
  assert.equal(h.ghe, 2);
});

test('hanMuc: trần Trang chặn khi tổng mọi nguồn đã đủ', () => {
  const so = [...dong(3, { loai: 'binh_luan', nguon: 'nhom-1' }), ...dong(12, { loai: 'binh_luan' })];
  assert.equal(hanMuc(trangNhom, layNguon(trangNhom, 'nhom-1'), so, NOW).binhLuan, 0);
  assert.equal(hanMuc(trangNhom, layNguon(trangNhom, 'bang-tin'), so, NOW).binhLuan, 0);
});

test('hanMuc: bình luận khi ghé không trừ hạn nguồn nhưng trừ trần Trang', () => {
  const so = dong(3, { loai: 'binh_luan', nguon: 'nhom-1', ghe: true });
  const h = hanMuc(trangNhom, layNguon(trangNhom, 'nhom-1'), so, NOW);
  assert.equal(h.binhLuan, 4);
  assert.equal(h.tran.binhLuan, 12);
});

test('hanMuc: nguồn không có trường thì chỉ áp trần Trang; ghé đếm theo nguồn', () => {
  const so = [...dong(2, { loai: 'ghe', nguon: 'bai-minh' }), ...dong(5, { loai: 'binh_luan' })];
  const h = hanMuc(trangNhom, layNguon(trangNhom, 'bai-minh'), so, NOW);
  assert.equal(h.ghe, 4); // min(moiLuot 4, 8-2, 10-2)
  assert.equal(h.binhLuan, 10); // chỉ trần: 15-5
  assert.equal(h.tran.ghe, 8);
});

test('hanMuc: dòng hôm qua không tính', () => {
  const so = [{ ts: new Date(NOW.getTime() - 30 * 3600_000).toISOString(), trang: 'fb-a', loai: 'binh_luan', nguon: 'nhom-1' }];
  assert.equal(hanMuc(trangNhom, layNguon(trangNhom, 'nhom-1'), so, NOW).binhLuan, 4);
});

test('chuanHoaNguoi: cùng khoá với cách script ngoài chuẩn hoá', () => {
  assert.equal(chuanHoaNguoi('https://m.facebook.com/profile.php?id=100012345&__cft__=x'), 'https://www.facebook.com/profile.php?id=100012345');
  assert.equal(chuanHoaNguoi('https://facebook.com/bin.hung.946179/?ref=a'), 'https://www.facebook.com/bin.hung.946179');
  assert.equal(chuanHoaNguoi('https://web.facebook.com/bin.hung.946179#x'), 'https://www.facebook.com/bin.hung.946179');
  assert.equal(chuanHoaNguoi('https://www.facebook.com/bin.hung.946179/'), 'https://www.facebook.com/bin.hung.946179');
  assert.equal(chuanHoaNguoi('/bin.hung.946179?comment_id=1'), 'https://www.facebook.com/bin.hung.946179');
  assert.equal(chuanHoaNguoi(''), '');
});

test('daGhe: trong số ngày, đúng Trang, theo khoá chuẩn hoá', () => {
  const ngayTruoc = (n) => new Date(NOW.getTime() - n * 86400_000).toISOString();
  const so = [
    { ts: ngayTruoc(13), trang: 'fb-a', loai: 'ghe', khoa: 'https://www.facebook.com/bin.hung' },
    { ts: ngayTruoc(20), trang: 'fb-a', loai: 'ghe', khoa: 'https://www.facebook.com/lan.anh' },
  ];
  assert.equal(daGhe('fb-a', 'https://m.facebook.com/bin.hung/?x=1', 14, so, NOW), true);
  assert.equal(daGhe('fb-a', 'https://www.facebook.com/bin.hung', 12, so, NOW), false);
  assert.equal(daGhe('fb-a', 'https://www.facebook.com/lan.anh', 14, so, NOW), false);
  assert.equal(daGhe('fb-b', 'https://www.facebook.com/bin.hung', 14, so, NOW), false);
});

test('chuanHoaNguoi: link người trong nhóm /groups/<nhóm>/user/<id>/ → profile.php?id=<id>', () => {
  assert.equal(
    chuanHoaNguoi('https://www.facebook.com/groups/1420769799809927/user/10000000000001/?__cft__[0]=AZj'),
    'https://www.facebook.com/profile.php?id=10000000000001',
  );
  assert.equal(chuanHoaNguoi('/groups/abc.def/user/10000000000002'), 'https://www.facebook.com/profile.php?id=10000000000002');
});
