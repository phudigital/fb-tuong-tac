// Bình luận kêu gọi tương tác chéo trong nhóm + bộ chạy bình luận theo nhịp (mỗi Trang a–b bình luận / giờ).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.XKFB_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-cheo-'));
const { taoPrompt } = await import('../src/lib/cham-bai.mjs');
const { kiemTrang, layNguon } = await import('../src/lib/nguon.mjs');
const { docThamSoBL, trangBinhLuan, dsViecBL, oGio, soBinhLuanLuot, chonViecBL, phutNguoiSauLuot, choSauLuotBL, loiLienTiepSau } = await import(
  '../src/lib/nhip-binh-luan.mjs'
);

const TRANG = { ma: 'fb-a', ten: 'Trang A', gioiThieu: 'mẹo bếp' };
const BAI = [{ id: 'xk1', tacGia: 'An', noiDung: 'Ai giao lưu fl chéo không ạ, mình tương tác lại hết', coMedia: false, soCamXuc: 3, soBinhLuan: 9 }];
const G1 = 'https://www.facebook.com/groups/1357458639524048';
const G2 = 'https://www.facebook.com/groups/703850941804119';

test('taoPrompt tương tác chéo: nhắm bài kêu gọi giao lưu, được mời tương tác lại, vẫn cấm link / số điện thoại / hashtag', () => {
  const p = taoPrompt(TRANG, BAI, [], { tenNhom: 'Nhóm X', chiBinhLuan: true, tuongTacCheo: true });
  assert.match(p, /TƯƠNG TÁC CHÉO/);
  assert.doesNotMatch(p, /không mời ghé trang/);
  assert.doesNotMatch(p, /"like đổi like"/);
  assert.match(p, /không link/);
  assert.match(p, /không số điện thoại/);
  assert.match(p, /không hashtag/);
  assert.match(p, /không nói đã (theo dõi|follow)/i);
  assert.match(p, /không nhắc tên Trang/);
  assert.match(p, /mỗi câu một cách mời khác nhau/);
  assert.doesNotMatch(p, /ghé Trang mình chơi, mình tương tác lại nha/);
});

test('taoPrompt thường: giữ nguyên quy tắc không mời ghé trang, không có phần tương tác chéo', () => {
  const p = taoPrompt(TRANG, BAI, [], { tenNhom: 'Nhóm X' });
  assert.match(p, /không mời ghé trang/);
  assert.doesNotMatch(p, /TƯƠNG TÁC CHÉO/);
});

test('kiemTrang / layNguon: tuongTacCheo mặc định false, phải là true / false', () => {
  const nhom = (them) => ({ ma: 'fb-a', ten: 'A', nguon: [{ id: 'nhom-1', loai: 'nhom', url: G1, cheDo: 'tuong-tac', ...them }] });
  assert.deepEqual(kiemTrang(nhom({ tuongTacCheo: true })).loi, []);
  assert.ok(kiemTrang(nhom({ tuongTacCheo: 'có' })).loi.some((l) => /tuongTacCheo/.test(l)));
  assert.equal(layNguon(nhom({}), 'nhom-1').tuongTacCheo, false);
});

test('docThamSoBL: mặc định và các cờ', () => {
  const d = docThamSoBL([]);
  assert.equal(d.den, '22:00');
  assert.deepEqual(d.moiGio, [3, 5]);
  assert.deepEqual(d.nhom, []);
  assert.equal(d.trang, null);
  assert.equal(d.tran.binhLuan, 100);
  const t = docThamSoBL(['--den', '21:30', '--moi-gio', '4-6', '--nhom', G1, '--nhom', G2, '--trang', 'fb-a, fb-b', '--tran', 'binhLuan=80', '--thu', '--mot-luot']);
  assert.equal(t.den, '21:30');
  assert.deepEqual(t.moiGio, [4, 6]);
  assert.deepEqual(t.nhom, [G1, G2]);
  assert.deepEqual(t.trang, ['fb-a', 'fb-b']);
  assert.equal(t.tran.binhLuan, 80);
  assert.ok(t.thu && t.motLuot);
  assert.throws(() => docThamSoBL(['--moi-gio', '5-3']));
  assert.throws(() => docThamSoBL(['--den', '25:00']));
});

test('trangBinhLuan: chỉ còn các nhóm tương tác chéo (chỉ bình luận), nâng trần bình luận, không sửa bản gốc', () => {
  const goc = { ma: 'fb-a', ten: 'A', tranNgay: { binhLuan: 15, camXuc: 40 }, nguon: [{ id: 'bang-tin', loai: 'bang-tin' }] };
  const t = trangBinhLuan(goc, { nhom: [G1, G2], tran: { binhLuan: 100 }, moiNhomNgay: 10 });
  assert.deepEqual(t.tranNgay, { binhLuan: 100, camXuc: 40 });
  assert.deepEqual(t.nguon.map((n) => n.id), ['bl-1357458639524048', 'bl-703850941804119']);
  const n = t.nguon[0];
  assert.equal(n.loai, 'nhom');
  assert.equal(n.cheDo, 'tuong-tac');
  assert.equal(n.url, G1);
  assert.equal(n.chiBinhLuan, true);
  assert.equal(n.tuongTacCheo, true);
  assert.equal(n.moiNgay.binhLuan, 10);
  assert.equal(goc.nguon.length, 1);
  assert.equal(goc.tranNgay.binhLuan, 15);
});

test('dsViecBL: theo danh sách --trang (bỏ Trang không có trong cấu hình) × nhóm', () => {
  const cfg = { trang: [{ ma: 'fb-a', bat: true }, { ma: 'fb-b', bat: false }] };
  assert.deepEqual(dsViecBL(cfg, { trang: ['fb-b', 'fb-x', 'fb-a'], nhom: [G1, G2] }), [
    'fb-b|bl-1357458639524048', 'fb-b|bl-703850941804119', 'fb-a|bl-1357458639524048', 'fb-a|bl-703850941804119',
  ]);
  assert.deepEqual(dsViecBL(cfg, { trang: null, nhom: [G1] }), ['fb-a|bl-1357458639524048']);
});

test('oGio: mỗi Trang một mức riêng trong giờ, tạo một lần rồi giữ', () => {
  const st = { gio: {} };
  const a = oGio(st, '10', 'fb-a', () => 4);
  a.da = 2;
  assert.deepEqual(oGio(st, '10', 'fb-a', () => 5), { muc: 4, da: 2 });
  assert.deepEqual(oGio(st, '10', 'fb-b', () => 3), { muc: 3, da: 0 });
});

test('soBinhLuanLuot: tối đa 2 mỗi lượt, không vượt mức giờ của Trang', () => {
  assert.equal(soBinhLuanLuot({ muc: 5, da: 0 }), 2);
  assert.equal(soBinhLuanLuot({ muc: 5, da: 4 }), 1);
  assert.equal(soBinhLuanLuot({ muc: 3, da: 3 }), 0);
  assert.equal(soBinhLuanLuot({ muc: 3, da: 5 }), 0);
});

test('chonViecBL: theo vòng, bỏ việc đang nguội và Trang đã đủ mức giờ này', () => {
  const ds = ['fb-a|bl-1', 'fb-b|bl-1', 'fb-a|bl-2', 'fb-b|bl-2'];
  const now = 1000;
  const conCho = (ma) => ma !== 'fb-b';
  assert.deepEqual(chonViecBL(ds, { chiSo: -1, nguoi: {} }, now, conCho), { khoa: 'fb-a|bl-1', chiSo: 0 });
  assert.deepEqual(chonViecBL(ds, { chiSo: 0, nguoi: {} }, now, conCho), { khoa: 'fb-a|bl-2', chiSo: 2 });
  assert.deepEqual(chonViecBL(ds, { chiSo: 0, nguoi: { 'fb-a|bl-2': 5000 } }, now, conCho), { khoa: 'fb-a|bl-1', chiSo: 0 });
  assert.equal(chonViecBL(ds, { chiSo: 0, nguoi: { 'fb-a|bl-1': 5000, 'fb-a|bl-2': 5000 } }, now, conCho), null);
});

test('phutNguoiSauLuot: bao lâu không quay lại việc này', () => {
  assert.equal(phutNguoiSauLuot({ boQua: 'đã đủ hạn mức hôm nay' }), 24 * 60);
  assert.equal(phutNguoiSauLuot({ boQua: 'đang tạm dừng tới …' }), 60);
  assert.equal(phutNguoiSauLuot({ boQua: 'Trang đang có lượt khác chạy' }), 5);
  assert.equal(phutNguoiSauLuot({ boQua: 'ngoài giờ hoạt động' }), 30);
  assert.equal(phutNguoiSauLuot({ chuaVaoNhom: true, binhLuan: 0 }), 24 * 60);
  assert.equal(phutNguoiSauLuot({ binhLuan: 0 }), 60);
  assert.equal(phutNguoiSauLuot({ binhLuan: 2 }), 0);
});

test('choSauLuotBL: giãn đều theo tổng mức giờ của các Trang, trừ thời gian đã chạy, ít nhất 1 phút', () => {
  assert.equal(choSauLuotBL(2, 12, 0), 600_000); // 12 bình luận/giờ → 5 phút mỗi câu
  assert.equal(choSauLuotBL(2, 12, 200_000), 400_000);
  assert.equal(choSauLuotBL(1, 12, 900_000), 60_000);
  assert.equal(choSauLuotBL(0, 12, 0), 120_000);
});

test('loiLienTiepSau: Trang chưa vào nhóm không tính là lỗi liên tiếp', () => {
  assert.equal(loiLienTiepSau(2, { loi: 1, binhLuan: 0, chuaVaoNhom: true }), 2);
  assert.equal(loiLienTiepSau(1, { loi: 1, binhLuan: 0 }), 2);
  assert.equal(loiLienTiepSau(2, { loi: 0, binhLuan: 2 }), 0);
  assert.equal(loiLienTiepSau(2, { loi: 0, binhLuan: 0, boQua: 'lượt khác' }), 2);
});
