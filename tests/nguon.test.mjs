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
