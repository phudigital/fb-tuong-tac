// Module "Kêu gọi tương tác chéo": cấu hình chung → nguồn ảo của mỗi Trang, trần 65%, chọn nhóm, chọn bài, chọn câu.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.XKFB_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-cheo-'));
const { CHEO, cauHinhCheo, nguonCheo, dsNguon, conViec, LOAI_NGUON } = await import('../src/lib/nguon.mjs');
const { loaiChinh } = await import('../src/lib/lich-nhip.mjs');
const {
  ID_CHEO, kiemCheo, dsNhomCheo, chonNhom, locBaiCheo, cauKhoTuoi, phanCau, soCauAI,
  taoPromptChonCheo, chuanHoaChonCheo, docChoVao, ghiChoVao, kiemTruocCheo,
} = await import('../src/lib/keu-goi-cheo.mjs');

const NOW = new Date('2026-12-19T03:00:00Z'); // 10:00 giờ VN
const G1 = 'https://www.facebook.com/groups/111';
const G2 = 'https://www.facebook.com/groups/222';
const KC = { bat: true, nhom: [G1, G2], kho: ['Cả nhà bấm Theo dõi phía trên nhé, mình FL lại liền nha.'] };
const trang = (ma, bl = 30, them = {}) => ({ ma, ten: ma, bat: true, tranNgay: { binhLuan: bl }, nguon: [], ...them });
const gan = (t, kc) => Object.assign(t, { [CHEO]: kc });
const dong = (o) => ({ ts: NOW.toISOString(), loai: 'binh_luan', nguon: ID_CHEO, ...o });

test('cauHinhCheo điền mặc định', () => {
  const c = cauHinhCheo({});
  assert.deepEqual(
    { bat: c.bat, noiDung: c.noiDung, tiLeAI: c.tiLeAI, moiNgay: c.moiNgay, moiLuot: c.moiLuot, moiNhomNgay: c.moiNhomNgay, khongLapNgay: c.khongLapNgay },
    { bat: true, noiDung: 'tron', tiLeAI: 30, moiNgay: 15, moiLuot: 2, moiNhomNgay: 5, khongLapNgay: 2 },
  );
  assert.deepEqual([c.nhom, c.kho, c.boTrang], [[], [], []]);
});

test('nguonCheo: trần 65% của trần bình luận/ngày', () => {
  assert.equal(nguonCheo(KC, trang('a', 30)).moiNgay.binhLuan, 15); // min(15, 19)
  assert.equal(nguonCheo({ ...KC, moiNgay: 40 }, trang('a', 30)).moiNgay.binhLuan, 19);
  assert.equal(nguonCheo({ ...KC, moiNgay: 40 }, trang('a', 20)).moiNgay.binhLuan, 13);
  assert.equal(nguonCheo(KC, trang('a', 3)).moiNgay.binhLuan, 1);
  assert.equal(nguonCheo({ ...KC, moiNgay: 10 }, trang('a', 30)).moiNgay.binhLuan, 10);
  const n = nguonCheo(KC, trang('a'));
  assert.equal(n.id, 'keu-goi-cheo');
  assert.equal(n.loai, 'keu-goi-cheo');
  assert.equal(n.ten, 'Kêu gọi tương tác chéo');
  assert.equal(n.moiLuot.binhLuan, 2);
});

test('nguonCheo: tắt, bỏ Trang, không có nhóm → null', () => {
  assert.equal(nguonCheo({ ...KC, bat: false }, trang('a')), null);
  assert.equal(nguonCheo({ ...KC, boTrang: ['a'] }, trang('a')), null);
  assert.equal(nguonCheo({ ...KC, nhom: [] }, trang('a')), null);
  assert.equal(nguonCheo(undefined, trang('a')), null);
});

test('dsNguon thêm nguồn ảo khi Trang có khối chung', () => {
  const t = gan(trang('a', 30, { nguon: [{ id: 'bang-tin', loai: 'bang-tin' }] }), KC);
  assert.deepEqual(dsNguon(t).map((n) => n.id), ['bang-tin', 'keu-goi-cheo']);
  assert.deepEqual(dsNguon(trang('a', 30, { nguon: [{ id: 'bang-tin', loai: 'bang-tin' }] })).map((n) => n.id), ['bang-tin']);
  assert.ok(LOAI_NGUON.includes('keu-goi-cheo'));
  const n = nguonCheo(KC, trang('a'));
  assert.equal(conViec(n, { binhLuan: 1 }), true);
  assert.equal(conViec(n, { binhLuan: 0 }), false);
  assert.deepEqual(loaiChinh(n), ['binhLuan']);
});

test('kiemCheo: link nhóm sai là lỗi, câu kho không đạt là cảnh báo', () => {
  const { loi, canhBao } = kiemCheo({ ...KC, nhom: [G1, 'https://example.com/x'], kho: ['ok câu đủ dài nhé cả nhà', 'xem www.abc.com'] });
  assert.equal(loi.length, 1);
  assert.match(loi[0], /example\.com/);
  assert.equal(canhBao.length, 1);
  assert.match(canhBao[0], /1 câu/);
  assert.match(kiemCheo({ ...KC, noiDung: 'abc' }).loi.join(), /noiDung/);
});

test('dsNhomCheo bỏ trùng theo id', () => {
  assert.deepEqual(dsNhomCheo({ nhom: [G1, G1 + '/', G2, 'rác'] }).map((x) => x.id), ['111', '222']);
});

test('chonNhom: nhóm ít câu hôm nay đi trước, bỏ nhóm đủ và nhóm đang chờ', () => {
  const so = [dong({ trang: 'a', nhom: '111' })];
  assert.deepEqual(chonNhom(KC, 'a', so, NOW, {}, () => 0), ['222', '111']);
  const day = Array.from({ length: 5 }, () => dong({ trang: 'a', nhom: '222' }));
  assert.deepEqual(chonNhom(KC, 'a', day, NOW, {}, () => 0), ['111']);
  assert.deepEqual(chonNhom(KC, 'a', [], NOW, { 'a|111': NOW.toISOString() }, () => 0), ['222']);
  // chờ quá 3 ngày thì thử lại
  assert.equal(chonNhom(KC, 'a', [], NOW, { 'a|111': '2026-12-15T00:00:00Z' }, () => 0).length, 2);
  // Trang khác không ảnh hưởng
  assert.deepEqual(chonNhom(KC, 'a', day.map((d) => ({ ...d, trang: 'b' })), NOW, {}, () => 0).sort(), ['111', '222']);
});

test('locBaiCheo: bỏ quảng cáo, bài cũ, bài đã xử lý, bài Trang khác của mình vừa kêu gọi', () => {
  const b = (id, them = {}) => ({ id, tacGia: `T${id}`, noiDung: `bài ${id} fl chéo`, link: `https://www.facebook.com/groups/111/posts/${id}`, coNutThich: true, tuoiNgay: 0, ...them });
  const bai = [b('1'), b('2', { quangCao: true }), b('3', { tuoiNgay: 5 }), b('4'), b('5'), b('6', { coNutThich: false })];
  const so = [
    { ts: NOW.toISOString(), trang: 'a', loai: 'bo_qua', khoa: bai[3].link },
    dong({ trang: 'b', khoa: bai[4].link }),
  ];
  assert.deepEqual(locBaiCheo(bai, 'a', so, NOW).map((x) => x.id), ['1']);
  // Trang khác ghi sổ theo khoá tác giả+nội dung nhưng có link → Trang này đọc được link vẫn nhận ra
  const coLink = [dong({ trang: 'b', khoa: 'T1|bài 1 fl chéo', link: bai[0].link })];
  assert.deepEqual(locBaiCheo([bai[0]], 'a', coLink, NOW), []);
  const khongLink = [dong({ trang: 'b', khoa: bai[0].link })];
  assert.deepEqual(locBaiCheo([{ ...bai[0], link: undefined }, { ...bai[0], id: '9', link: undefined, noiDung: 'khác' }], 'a', [...khongLink, dong({ trang: 'b', khoa: 'x', link: 'y' })], NOW).length, 2);
});

test('cauKhoTuoi: bỏ câu bất kỳ Trang nào vừa dùng và câu không đạt kiemCau', () => {
  const kho = ['Câu một kêu gọi theo dõi nha cả nhà', 'Câu hai kết nối lâu dài nhé mọi người', 'ib mình nhé'];
  const so = [dong({ trang: 'b', noiDung: kho[0] })];
  assert.deepEqual(cauKhoTuoi(kho, so, NOW, 2), [kho[1]]);
  const cu = [dong({ trang: 'b', noiDung: kho[0], ts: '2026-12-15T00:00:00Z' })];
  assert.deepEqual(cauKhoTuoi(kho, cu, NOW, 2), kho.slice(0, 2));
});

test('soCauAI theo chế độ', () => {
  assert.equal(soCauAI(3, { noiDung: 'kho', tiLeAI: 30, soKho: 0 }), 0);
  assert.equal(soCauAI(3, { noiDung: 'ai', tiLeAI: 0, soKho: 10 }), 3);
  assert.equal(soCauAI(3, { noiDung: 'tron', tiLeAI: 30, soKho: 1, rd: () => 0.9 }), 2); // kho thiếu 2
  assert.equal(soCauAI(2, { noiDung: 'tron', tiLeAI: 30, soKho: 10, rd: () => 0.1 }), 2); // 0.1 < 0.3 → AI
  assert.equal(soCauAI(2, { noiDung: 'tron', tiLeAI: 30, soKho: 10, rd: () => 0.5 }), 0);
});

test('phanCau: kho trước, AI bù, không trùng; kho rỗng ở chế độ kho → không câu nào', () => {
  const kho = ['A kêu gọi theo dõi nhé cả nhà', 'B kết nối lâu dài nhé mọi người'];
  const r = phanCau(3, { kho, cauMoi: ['C câu mới AI viết nè cả nhà ơi'], noiDung: 'tron', tiLeAI: 0, rd: () => 0.99 });
  assert.deepEqual(r.map((x) => x.tu), ['kho', 'kho', 'ai']);
  assert.equal(new Set(r.map((x) => x.cau)).size, 3);
  assert.deepEqual(phanCau(2, { kho: [], cauMoi: [], noiDung: 'kho', tiLeAI: 0 }), []);
  assert.deepEqual(phanCau(2, { kho, cauMoi: ['X câu AI một nha cả nhà', 'Y câu AI hai nha mọi người'], noiDung: 'ai', tiLeAI: 0 }).map((x) => x.tu), ['ai', 'ai']);
});

test('chuanHoaChonCheo: bỏ id lạ, bỏ câu mới không đạt', () => {
  const bai = [{ id: 'x1' }, { id: 'x2' }];
  const txt = '```json\n{"bai":[{"id":"x1","chon":true,"diem":8,"ly_do":"fl chéo"},{"id":"zz","chon":true,"diem":9},{"id":"x2","chon":false,"diem":2}],"cau_moi":["Cả nhà kết nối với mình nhé, mình FL lại liền","inbox mình nha","Câu có\\nxuống dòng"]}\n```';
  const r = chuanHoaChonCheo(txt, bai);
  assert.deepEqual(r.chon.map((c) => c.id), ['x1']);
  assert.deepEqual(r.cauMoi, ['Cả nhà kết nối với mình nhé, mình FL lại liền']);
});

test('taoPromptChonCheo có câu mẫu và số câu mới khi cần', () => {
  const p = taoPromptChonCheo({ ten: 'Trang A', gioiThieu: '' }, 'Hội xây kênh', [{ id: 'x1', tacGia: 'An', noiDung: 'fl chéo nha' }], { mau: ['Mẫu một'], soCauMoi: 2, ganDay: [] });
  assert.match(p, /Hội xây kênh/);
  assert.match(p, /Mẫu một/);
  assert.match(p, /2 câu/);
  assert.doesNotMatch(taoPromptChonCheo({ ten: 'A' }, 'N', [], { mau: [], soCauMoi: 0 }), /"cau_moi": \[\.\.\.\]/);
});

test('ghiChoVao / docChoVao', () => {
  ghiChoVao('a', '111', NOW);
  assert.equal(docChoVao()['a|111'], NOW.toISOString());
});

test('rà soát: AI lặp id bài → chỉ giữ một lần', () => {
  const r = chuanHoaChonCheo(JSON.stringify({ bai: [{ id: 'a', chon: true, diem: 8 }, { id: 'a', chon: true, diem: 9 }, { id: 'b', chon: true, diem: 5 }] }), [{ id: 'a' }, { id: 'b' }]);
  assert.deepEqual(r.chon.map((x) => x.id), ['a', 'b']);
});

test('rà soát: khối cấu hình sai kiểu không làm vỡ dsNguon', () => {
  assert.equal(nguonCheo({ nhom: G1 }, trang('fb-a')), null);
  assert.doesNotThrow(() => dsNguon(gan(trang('fb-a'), { nhom: [G1], boTrang: 5 })));
  assert.equal(dsNguon(gan(trang('fb-a'), { nhom: [G1], boTrang: 5 })).at(-1).id, 'keu-goi-cheo');
});

test('rà soát: số sai kiểu vẫn giữ trần 65% và hạn mỗi lượt', () => {
  const n = nguonCheo({ nhom: [G1], moiNgay: 'abc', moiLuot: '3' }, trang('fb-a', 20));
  assert.equal(n.moiNgay.binhLuan, 13); // mặc định 15, trần 65% của 20 = 13
  assert.equal(n.moiLuot.binhLuan, 3);
  const m = nguonCheo({ nhom: [G1], moiNgay: 'x', moiLuot: null }, trang('fb-a', 30));
  assert.equal(m.moiNgay.binhLuan, 15);
  assert.equal(m.moiLuot.binhLuan, 2);
});

test('điểm nhỏ: nguồn ảo có mốc giờ cho chế độ mốc (mặc định + tự đặt, mốc sai bị bỏ)', () => {
  assert.deepEqual(nguonCheo({ nhom: [G1] }, trang('fb-a')).lich, ['08:30', '11:30', '15:00', '19:30']);
  assert.deepEqual(nguonCheo({ nhom: [G1], lich: ['09:00', 'sai', 7, '21:15'] }, trang('fb-a')).lich, ['09:00', '21:15']);
});

test('điểm nhỏ: bài đã xử lý theo link (khoá cũ không có link) thì không xét lại', () => {
  const L = 'https://www.facebook.com/groups/111/posts/9';
  const so = [{ ts: new Date(NOW.getTime() - 5 * 86400_000).toISOString(), trang: 'fb-a', nguon: ID_CHEO, loai: 'binh_luan', khoa: 'A|nội dung', link: L }];
  const b = { id: 'x', tacGia: 'A', noiDung: 'khác', coNutThich: true, tuoiNgay: 1, link: L };
  assert.equal(locBaiCheo([b], 'fb-a', so, NOW).length, 0);
  assert.equal(locBaiCheo([b], 'fb-b', so, NOW).length, 1);
});

test('điểm nhỏ: kiểm trước khi mở Chrome', () => {
  const t = trang('fb-a');
  const n = nguonCheo({ nhom: [G1], kho: KC.kho, noiDung: 'kho' }, t);
  assert.equal(kiemTruocCheo(t, n, [], NOW, {}), null);
  assert.match(kiemTruocCheo(t, n, [], NOW, { 'fb-a|111': NOW.toISOString() }), /không còn nhóm/);
  const daDung = [{ ts: NOW.toISOString(), trang: 'fb-b', loai: 'binh_luan', nguon: ID_CHEO, noiDung: KC.kho[0], khoa: 'k' }];
  assert.match(kiemTruocCheo(t, n, daDung, NOW, {}), /hết câu/);
  assert.equal(kiemTruocCheo(t, nguonCheo({ nhom: [G1], kho: KC.kho }, t), daDung, NOW, {}), null); // có AI viết thì vẫn chạy
});

test('tham gia nhóm: phân loại sau khi bấm', async () => {
  const { phanLoaiThamGia } = await import('../src/nguon/tham-gia-nhom.mjs');
  assert.equal(phanLoaiThamGia({ nut: ['Hủy yêu cầu', 'Mời'], hop: [] }).ketQua, 'cho-duyet');
  assert.equal(phanLoaiThamGia({ nut: ['Đã tham gia', 'Mời'], hop: [] }).ketQua, 'da-vao');
  assert.equal(phanLoaiThamGia({ nut: ['Tham gia nhóm'], hop: [{ chu: 'Trả lời câu hỏi của quản trị viên', o: 2 }] }).ketQua, 'can-tra-loi');
  assert.equal(phanLoaiThamGia({ nut: ['Tham gia nhóm'], hop: [{ chu: 'Tôi đồng ý với quy tắc nhóm', o: 0 }] }).ketQua, 'can-tra-loi');
  assert.equal(phanLoaiThamGia({ nut: ['Tham gia nhóm'], hop: [] }).ketQua, 'van-con-nut');
  // hộp chào mừng / nội quy hiện SAU khi đã vào (nút đầu trang đã là "Đã tham gia", không có ô nhập) → đã vào
  assert.equal(phanLoaiThamGia({ nut: ['Đã tham gia'], hop: [{ chu: 'Chào mừng bạn! Hãy đọc nội quy nhóm', o: 0 }] }).ketQua, 'da-vao');
  assert.equal(phanLoaiThamGia({ nut: ['Đã tham gia'], hop: [{ chu: 'Trả lời câu hỏi', o: 1 }] }).ketQua, 'can-tra-loi');
});
