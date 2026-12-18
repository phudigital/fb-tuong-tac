// Dấu vết khi không tìm lại được bài trên bảng tin + dừng lượt sớm khi bài đầu đã mất.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-dauvet-'));
process.env.XKFB_DATA = DATA;
const { ghiDauVet } = await import('../src/lib/dau-vet.mjs');
const { tuongTacBai } = await import('../src/nguon/bang-tin.mjs');

const pageGia = (them = {}) => ({
  url: () => 'https://www.facebook.com/',
  screenshot: async () => Buffer.from('anh'),
  evaluate: async () => ({ scrollY: 1200, cao: 9000, soBaiGan: 14, soAo: 3, hopThoai: ['Bạn có muốn rời trang?'] }),
  ...them,
});

test('ghiDauVet: lưu ảnh + json trạng thái trang vào loi/, trả tên tệp', async () => {
  const ten = await ghiDauVet(pageGia(), 'bài không còn trên bảng tin', { now: new Date('2026-12-18T03:04:05Z') });
  assert.match(ten, /^loi\/20261218-\d{6}-[a-z0-9]{4}$/);
  const j = JSON.parse(fs.readFileSync(path.join(DATA, `${ten}.json`), 'utf8'));
  assert.equal(j.lyDo, 'bài không còn trên bảng tin');
  assert.equal(j.url, 'https://www.facebook.com/');
  assert.equal(j.soBaiGan, 14);
  assert.deepEqual(j.hopThoai, ['Bạn có muốn rời trang?']);
  assert.ok(fs.existsSync(path.join(DATA, `${ten}.jpg`)));
});

test('ghiDauVet: chụp ảnh lỗi thì vẫn không ném, trả null hoặc chỉ có json', async () => {
  const ten = await ghiDauVet(pageGia({ screenshot: async () => { throw new Error('đóng rồi'); }, evaluate: async () => { throw new Error('x'); } }), 'lý do');
  assert.ok(ten === null || typeof ten === 'string');
});

function phienGia(thaCamXuc) {
  const goi = [];
  const phien = {
    cfg: { ai: {} }, trang: { ma: 'fb-a', ten: 'Trang A' }, nguon: { id: 'bang-tin' }, page: {}, thu: false, so: [],
    han: { camXuc: 5, binhLuan: 0, ghe: 0 },
    tom: { camXuc: 0, binhLuan: 0, ghe: 0, loi: 0, duKien: [] },
    ghi: (s) => goi.push(s), ghiSo: () => {},
    cc: {
      chamBai: async (_ai, _t, ds) => ds.map((b) => ({ id: b.id, nen: true, diem: 9, lyDo: '', camXuc: 'Thích', binhLuan: null, loiCau: null })),
      thaCamXuc, veDauBangTin: async () => {}, cuonChuot: async () => {}, ngu: async () => {},
    },
  };
  return { phien, goi };
}
const bai = (id, thuTu) => ({ id, thuTu, tacGia: `T${id}`, noiDung: `Bài ${id}`, coNutThich: true });

test('tuongTacBai: bài đầu tiên đã mất khỏi bảng tin → dừng lượt sớm, không thử các bài sau', async () => {
  let goiLan = 0;
  const { phien, goi } = phienGia(async () => { goiLan++; throw new Error('bài không còn trên bảng tin (dấu vết: loi/x)'); });
  await tuongTacBai(phien, [bai('a', 1), bai('b', 2), bai('c', 3)]);
  assert.equal(goiLan, 1);
  assert.equal(phien.tom.loi, 1);
  assert.ok(goi.some((s) => /dừng lượt sớm/.test(s)));
});

test('tuongTacBai: bài đầu được, bài giữa mất → vẫn thử bài sau', async () => {
  const lam = [];
  const { phien } = phienGia(async (_p, id) => {
    lam.push(id);
    if (id === 'b') throw new Error('bài không còn trên bảng tin');
    return 'Thích';
  });
  await tuongTacBai(phien, [bai('a', 1), bai('b', 2), bai('c', 3)]);
  assert.deepEqual(lam, ['a', 'b', 'c']);
  assert.equal(phien.tom.camXuc, 2);
});

test('ghiDauVet: them → ghi kèm vào json (vd. khoá bài cần tìm)', async () => {
  const ten = await ghiDauVet(pageGia(), 'bài không còn trên bảng tin', { them: { khoa: 'https://www.facebook.com/photo/?fbid=1' } });
  const j = JSON.parse(fs.readFileSync(path.join(DATA, `${ten}.json`), 'utf8'));
  assert.equal(j.khoa, 'https://www.facebook.com/photo/?fbid=1');
});

test('tuongTacBai: bài đã bị Facebook gỡ khỏi trang (trôi quá xa phía trên) → không đưa vào chấm, không thử', async () => {
  const lam = [];
  let duaChấm = [];
  const { phien, goi } = phienGia(async (_p, id) => { lam.push(id); return 'Thích'; });
  const cham = phien.cc.chamBai;
  phien.cc.chamBai = async (ai, t, ds, ...r) => { duaChấm = ds.map((b) => b.id); return cham(ai, t, ds, ...r); };
  phien.cc.conTrenTrang = async (_page, ids) => new Set(ids.filter((id) => id !== 'a'));
  await tuongTacBai(phien, [bai('a', 1), bai('b', 2), bai('c', 3)]);
  assert.deepEqual(duaChấm, ['b', 'c']);
  assert.deepEqual(lam, ['b', 'c']);
  assert.equal(phien.tom.loi, 0);
  assert.ok(goi.some((s) => /1 bài đã trôi khỏi trang/.test(s)));
});

test('tuongTacBai: không kiểm được bài nào còn trên trang (lỗi đọc) → giữ nguyên danh sách', async () => {
  const lam = [];
  const { phien } = phienGia(async (_p, id) => { lam.push(id); return 'Thích'; });
  phien.cc.conTrenTrang = async () => null;
  await tuongTacBai(phien, [bai('a', 1), bai('b', 2)]);
  assert.deepEqual(lam, ['a', 'b']);
});
