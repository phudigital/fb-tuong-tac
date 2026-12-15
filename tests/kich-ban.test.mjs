// Nhóm: chế độ chỉ bình luận, mẫu câu (kịch bản) và quy định riêng.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.XKFB_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-kichban-'));
const { taoPrompt, taoPromptGhe } = await import('../src/lib/cham-bai.mjs');
const { tuongTacBai } = await import('../src/nguon/bang-tin.mjs');
const { kiemTrang, conViec, layNguon } = await import('../src/lib/nguon.mjs');

const TRANG = { ma: 'fb-a', ten: 'Trang A', gioiThieu: 'kênh đời sống' };
const BAI = [{ id: 'xk1', tacGia: 'An', noiDung: 'Sáng nay ra vườn hái rau', coMedia: true, soCamXuc: 3, soBinhLuan: 1 }];
const KICH_BAN = ['Nhìn {chi tiết} mà thèm ghê, nhớ quê quá', 'Bữa nào chỉ cách làm với nha'];

test('taoPrompt: có kịch bản → đưa mẫu câu và yêu cầu viết lại theo chi tiết bài, không chép nguyên văn', () => {
  const p = taoPrompt(TRANG, BAI, [], { tenNhom: 'Nhóm X', kichBan: KICH_BAN });
  for (const m of KICH_BAN) assert.ok(p.includes(m), m);
  assert.match(p, /MẪU CÂU/);
  assert.match(p, /không chép nguyên văn/);
});

test('taoPrompt: quy định riêng được đưa vào, nằm dưới các quy tắc an toàn', () => {
  const p = taoPrompt(TRANG, BAI, [], { tenNhom: 'Nhóm X', quyTac: 'Luôn hỏi một câu mở.\nKhông bình luận bài về tiền.' });
  assert.match(p, /QUY ĐỊNH RIÊNG/);
  assert.ok(p.includes('Luôn hỏi một câu mở.'));
  assert.ok(p.indexOf('QUY ĐỊNH RIÊNG') > p.indexOf('LOẠI NGAY'));
  assert.match(p, /không được trái/);
});

test('taoPrompt: chỉ bình luận → bài chọn phải có binh_luan; không có mấy trường này thì prompt như cũ', () => {
  const p = taoPrompt(TRANG, BAI, [], { tenNhom: 'Nhóm X', chiBinhLuan: true });
  assert.match(p, /CHỈ BÌNH LUẬN/);
  const thuong = taoPrompt(TRANG, BAI, [], { tenNhom: 'Nhóm X' });
  assert.doesNotMatch(thuong, /CHỈ BÌNH LUẬN|MẪU CÂU|QUY ĐỊNH RIÊNG/);
});

test('taoPromptGhe: quy định riêng của nhóm cũng áp khi ghé người từ nhóm đó', () => {
  const p = taoPromptGhe(TRANG, { loai: 'nhom', ten: 'Nhóm X', quyTac: 'Xưng em, gọi anh chị.' }, { ten: 'An' }, BAI);
  assert.ok(p.includes('Xưng em, gọi anh chị.'));
});

function phienGia({ han, cham }) {
  const goi = { camXuc: [], binhLuan: [] };
  const phien = {
    cfg: { ai: {} }, trang: TRANG, page: {}, thu: false, so: [], han,
    tom: { camXuc: 0, binhLuan: 0, ghe: 0, loi: 0, duKien: [] },
    ghi: () => {}, ghiSo: () => {},
    cc: {
      chamBai: async () => cham,
      thaCamXuc: async (_p, id) => (goi.camXuc.push(id), 'Thích'),
      binhLuan: async (_p, id, cau) => goi.binhLuan.push([id, cau]),
      veDauBangTin: async () => {}, cuonChuot: async () => {}, ngu: async () => {},
    },
  };
  return { phien, goi };
}
const baiNhom = (id, thuTu) => ({ id, thuTu, tacGia: `T${id}`, noiDung: 'Chuyện vui ' + id, coNutThich: true, link: `https://www.facebook.com/groups/1/posts/${id}` });
const c = (id, diem, bl) => ({ id, nen: true, diem, lyDo: '', camXuc: 'Thích', binhLuan: bl, loiCau: null });

test('tuongTacBai chỉ bình luận: không thả cảm xúc nào, chỉ bình luận bài có câu, theo hạn bình luận', async () => {
  const tatCa = [baiNhom('a', 1), baiNhom('b', 2), baiNhom('c', 3)];
  const cham = [c('a', 9, 'Câu cho a nè, vui ghê'), c('b', 9, null), c('c', 8, 'Câu cho c nè, hay quá')];
  const { phien, goi } = phienGia({ han: { camXuc: 0, binhLuan: 1, ghe: 0 }, cham });
  await tuongTacBai(phien, tatCa, { ngCanh: { tenNhom: 'X', chiBinhLuan: true }, diemToiThieu: 6, diemBinhLuan: 8 });
  assert.deepEqual(goi.camXuc, []);
  assert.deepEqual(goi.binhLuan.map((x) => x[0]), ['a']);
  assert.equal(phien.tom.binhLuan, 1);
  assert.equal(phien.tom.camXuc, 0);
});

test('tuongTacBai bình thường: vẫn thả cảm xúc rồi bình luận như cũ', async () => {
  const tatCa = [baiNhom('a', 1), baiNhom('b', 2)];
  const { phien, goi } = phienGia({ han: { camXuc: 5, binhLuan: 5, ghe: 0 }, cham: [c('a', 9, 'Câu cho a nè, vui ghê'), c('b', 7, null)] });
  await tuongTacBai(phien, tatCa, { ngCanh: { tenNhom: 'X' }, diemToiThieu: 6, diemBinhLuan: 8 });
  assert.deepEqual(goi.camXuc, ['a', 'b']);
  assert.deepEqual(goi.binhLuan.map((x) => x[0]), ['a']);
});

test('conViec: nhóm chỉ bình luận còn việc khi còn hạn bình luận (không cần hạn cảm xúc)', () => {
  const h = (camXuc, binhLuan, ghe) => ({ camXuc, binhLuan, ghe });
  const n = { loai: 'nhom', cheDo: 'tuong-tac', chiBinhLuan: true };
  assert.equal(conViec(n, h(0, 2, 0)), true);
  assert.equal(conViec(n, h(5, 0, 0)), false);
});

test('kiemTrang: kichBan phải là danh sách câu, quyTac là chữ; layNguon mặc định chiBinhLuan=false, kichBan=[], quyTac=""', () => {
  const nhom = (them) => ({ ma: 'fb-a', ten: 'A', nguon: [{ id: 'nhom-1', loai: 'nhom', url: 'https://www.facebook.com/groups/1', cheDo: 'tuong-tac', ...them }] });
  assert.deepEqual(kiemTrang(nhom({ kichBan: KICH_BAN, quyTac: 'abc', chiBinhLuan: true })).loi, []);
  assert.ok(kiemTrang(nhom({ kichBan: 'một câu' })).loi.some((l) => /kichBan/.test(l)));
  assert.ok(kiemTrang(nhom({ quyTac: ['x'] })).loi.some((l) => /quyTac/.test(l)));
  const n = layNguon(nhom({}), 'nhom-1');
  assert.equal(n.chiBinhLuan, false);
  assert.deepEqual(n.kichBan, []);
  assert.equal(n.quyTac, '');
});
