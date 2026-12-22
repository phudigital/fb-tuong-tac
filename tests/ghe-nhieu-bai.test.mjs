// Ghé người bình luận bài Trang: chỉ xét bài trong baiTrongNgay ngày (bài-minh: 15), tương tác 1–3 bài mỗi người.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.XKFB_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-ghenhieu-'));
const { gheMot } = await import('../src/lib/ghe.mjs');
const { taoPromptGhe, chuanHoaGhe } = await import('../src/lib/cham-bai.mjs');
const { dsNguon } = await import('../src/lib/nguon.mjs');

const bai = (id, tuoiNgay, noiDung = `Chuyện nhà ${id}`) => ({ id, link: `https://www.facebook.com/an/posts/${id}`, noiDung, coNutThich: true, daThaCamXuc: false, tuoiNgay });

function taoPhien({ dsBai, traLoiAI, nguon = {}, tran = { ghe: 5, camXuc: 5, binhLuan: 5 } }) {
  const goi = [];
  const so = [];
  const nhatKy = [];
  let promptAI = null;
  const phien = {
    cfg: { ai: {}, soGheNgoai: null, zalo: false },
    trang: { ma: 'fb-a', ten: 'Trang A' },
    nguon: { id: 'bai-minh', loai: 'bai-minh', baiTrongNgay: 15, soBaiMoiNguoi: [2, 2], ...nguon },
    page: { url: () => 'https://www.facebook.com/an' },
    thu: false, so: [], han: { tran },
    tom: { camXuc: 0, binhLuan: 0, ghe: 0, loi: 0, duKien: [] },
    ghi: (s) => nhatKy.push(s),
    ghiSo: (m) => so.push(m),
    cc: {
      luotBangTin: async () => dsBai,
      kiemBiChan: async () => null,
      goiAI: async (_ai, p) => ((promptAI = p), JSON.stringify(traLoiAI)),
      thaCamXuc: async (_p, id, cx) => (goi.push(`cx:${id}`), cx),
      binhLuan: async (_p, id) => goi.push(`bl:${id}`),
      layLinkBai: async () => null,
      xemVideo: async () => null,
      ngu: async () => {},
    },
  };
  return { phien, goi, so, nhatKy, prompt: () => promptAI };
}
const AN = { ten: 'An', link: 'https://www.facebook.com/an' };

test('dsNguon: bài-minh mặc định xét bài 15 ngày, 1–3 bài mỗi người; nhóm giữ 30 ngày, 1 bài; cả hai theo dõi lại', () => {
  const [bm, nh] = dsNguon({ nguon: [{ id: 'bai-minh', loai: 'bai-minh' }, { id: 'nhom-1', loai: 'nhom', cheDo: 'ghe' }] });
  assert.equal(bm.baiTrongNgay, 15);
  assert.deepEqual(bm.soBaiMoiNguoi, [1, 3]);
  assert.equal(bm.theoDoiLai, true);
  assert.equal(nh.baiTrongNgay, 30);
  assert.deepEqual(nh.soBaiMoiNguoi, [1, 1]);
  assert.equal(nh.theoDoiLai, true);
});

test('taoPromptGhe: toiDa > 1 → xin từ 1 tới toiDa bài; mặc định vẫn đúng một bài', () => {
  const ds = [bai('p1', 1), bai('p2', 2)];
  const p3 = taoPromptGhe({ ten: 'T' }, { loai: 'bai-minh' }, AN, ds, [], { toiDa: 3 });
  assert.match(p3, /TỪ 1 ĐẾN 3 bài/);
  assert.match(p3, /tối đa 3 phần tử/);
  assert.match(taoPromptGhe({ ten: 'T' }, { loai: 'bai-minh' }, AN, ds), /đúng MỘT bài/);
});

test('chuanHoaGhe: nhiều phần tử → ds tối đa toiDa bài, bỏ id lạ / trùng; phần tử đầu vẫn là kết quả chính', () => {
  const ds = [bai('p1', 1), bai('p2', 2), bai('p3', 3)];
  const r = chuanHoaGhe([
    { id: 'p2', cam_xuc: 'Yêu thích', binh_luan: 'Nhìn ấm cúng quá trời luôn nè' },
    { id: 'zz', cam_xuc: 'Thích' },
    { id: 'p2', cam_xuc: 'Thích' },
    { id: 'p1', cam_xuc: 'Thương thương', binh_luan: null },
    { id: 'p3', cam_xuc: 'Thích' },
  ], ds, 2);
  assert.equal(r.boQua, false);
  assert.equal(r.id, 'p2');
  assert.deepEqual(r.ds.map((x) => [x.id, x.camXuc, x.binhLuan]), [['p2', 'Yêu thích', 'Nhìn ấm cúng quá trời luôn nè'], ['p1', 'Thương thương', null]]);
  assert.equal(chuanHoaGhe([{ id: 'p1', cam_xuc: 'Thích' }], ds).ds.length, 1);
});

test('gheMot: chỉ đưa AI bài trong 15 ngày; tương tác từng bài được chọn (xem → cảm xúc → bình luận)', async () => {
  const t = taoPhien({
    dsBai: [bai('p1', 2), bai('p2', 10), bai('p3', 20), bai('p4', null)],
    traLoiAI: [{ id: 'p1', cam_xuc: 'Thích', binh_luan: 'Mâm cơm nhà mình nhìn ngon ghê á' }, { id: 'p2', cam_xuc: 'Yêu thích', binh_luan: 'Chuyện này dễ thương quá trời luôn' }],
  });
  assert.equal(await gheMot(t.phien, AN), 'ghe');
  assert.match(t.prompt(), /"p1"/);
  assert.match(t.prompt(), /"p2"/);
  assert.doesNotMatch(t.prompt(), /"p3"|"p4"/);
  assert.deepEqual(t.goi, ['cx:p1', 'bl:p1', 'cx:p2', 'bl:p2']);
  assert.equal(t.so.filter((x) => x.loai === 'cam_xuc').length, 2);
  assert.equal(t.so.filter((x) => x.loai === 'binh_luan').length, 2);
  assert.equal(t.so.filter((x) => x.loai === 'ghe').length, 1);
  assert.deepEqual([t.phien.tom.camXuc, t.phien.tom.binhLuan, t.phien.tom.ghe], [2, 2, 1]);
});

test('gheMot: không có bài nào trong 15 ngày → bỏ qua, không gọi AI, không tương tác', async () => {
  const t = taoPhien({ dsBai: [bai('p1', 16), bai('p2', 40), bai('p3', null)], traLoiAI: [] });
  assert.equal(await gheMot(t.phien, AN), 'bo-qua');
  assert.equal(t.prompt(), null);
  assert.deepEqual(t.goi, []);
  assert.ok(t.nhatKy.some((s) => /không có bài mới trong 15 ngày/.test(s)), t.nhatKy.join('\n'));
});

test('gheMot: hết trần giữa chừng → dừng đúng trần (1 cảm xúc, 1 bình luận còn lại)', async () => {
  const t = taoPhien({
    dsBai: [bai('p1', 1), bai('p2', 2)],
    traLoiAI: [{ id: 'p1', cam_xuc: 'Thích', binh_luan: 'Mâm cơm nhà mình nhìn ngon ghê á' }, { id: 'p2', cam_xuc: 'Thích', binh_luan: 'Chuyện này dễ thương quá trời luôn' }],
    tran: { ghe: 5, camXuc: 1, binhLuan: 1 },
  });
  assert.equal(await gheMot(t.phien, AN), 'ghe');
  assert.deepEqual(t.goi, ['cx:p1', 'bl:p1']);
  assert.deepEqual([t.phien.tom.camXuc, t.phien.tom.binhLuan], [1, 1]);
});

test('gheMot nhóm (1 bài, 30 ngày): giữ cách cũ — bài 20 ngày vẫn được xét, chỉ tương tác một bài', async () => {
  const t = taoPhien({
    dsBai: [bai('p1', 20), bai('p2', 25)],
    traLoiAI: [{ id: 'p1', cam_xuc: 'Thích', binh_luan: null }, { id: 'p2', cam_xuc: 'Thích', binh_luan: null }],
    nguon: { id: 'nhom-1', loai: 'nhom', baiTrongNgay: 30, soBaiMoiNguoi: [1, 1] },
  });
  assert.equal(await gheMot(t.phien, AN), 'ghe');
  assert.deepEqual(t.goi, ['cx:p1']);
});
