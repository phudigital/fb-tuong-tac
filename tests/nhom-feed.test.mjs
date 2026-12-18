// Nguồn "Feed nhóm" (facebook.com/groups/feed): lọc bài, kiểm nhãn ô soạn từng bài, prompt nhiều nhóm.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.XKFB_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-feednhom-'));
const { locBaiFeed, chuThat, URL_FEED_NHOM } = await import('../src/nguon/nhom-feed.mjs');
const { tuongTacBai } = await import('../src/nguon/bang-tin.mjs');
const { kiemTrang, layNguon, LOAI_NGUON } = await import('../src/lib/nguon.mjs');
const { CHAY } = await import('../src/lib/phien.mjs');
const { taoPrompt } = await import('../src/lib/cham-bai.mjs');

const bai = (id, nhom, them = {}) => ({
  id, thuTu: Number(id.replace(/\D/g, '')) || 0, tacGia: `T${id}`, noiDung: `Hôm nay mình chia sẻ chuyện ${id} nè mọi người`,
  laNhom: true, nhom, quangCao: false, tuoiNgay: 0, coNutThich: true, ...them,
});

test('URL feed nhóm cố định', () => {
  assert.equal(URL_FEED_NHOM, 'https://www.facebook.com/groups/feed/');
});

test('chuThat: bỏ nội dung rỗng / quá ngắn / dạng "Tên — mãrác"', () => {
  assert.equal(chuThat('Miền — oFjMX4icj0OHNdRBk9bDveX'), false);
  assert.equal(chuThat('  ngắn  '), false);
  assert.equal(chuThat(''), false);
  assert.equal(chuThat('Hôm nay mình nấu canh chua cá lóc'), true);
});

test('locBaiFeed: tối đa 2 bài mỗi nhóm, bỏ quảng cáo / không phải nhóm / rác / quá cũ / từ né', () => {
  const ds = [
    bai('a1', 'A'), bai('a2', 'A'), bai('a3', 'A'), bai('b1', 'B'),
    bai('q1', 'C', { quangCao: true }),
    bai('n1', null, { laNhom: false }),
    bai('r1', 'D', { noiDung: 'Miền — oFjMX4icj0OHNdRBk9bDveX' }),
    bai('c1', 'E', { tuoiNgay: 5 }),
    bai('x1', 'F', { noiDung: 'Vay tiền nhanh lãi thấp cho mọi người' }),
  ];
  const ra = locBaiFeed(ds, { baiToiDaNgay: 3, moiNhomLuot: 2, tuNe: ['vay tiền'] });
  assert.deepEqual(ra.map((b) => b.id), ['a1', 'a2', 'b1']);
});

test('nguồn nhom-feed: hợp lệ, có mặc định, có hàm chạy', () => {
  assert.ok(LOAI_NGUON.includes('nhom-feed'));
  const trang = { ma: 'fb-a', ten: 'A', nguon: [{ id: 'feed-nhom', loai: 'nhom-feed' }] };
  assert.deepEqual(kiemTrang(trang).loi, []);
  const n = layNguon(trang, 'feed-nhom');
  assert.equal(n.moiNhomLuot, 2);
  assert.equal(n.diemToiThieu, 5);
  assert.deepEqual(n.moiLuot, { cuon: 8, binhLuan: 3, camXuc: 5 });
  assert.deepEqual(n.moiNgay, { binhLuan: 8, camXuc: 15 });
  assert.equal(typeof CHAY['nhom-feed'], 'function');
});

test('taoPrompt feed nhóm: có tên nhóm từng bài, nói về bài kêu gọi tương tác chéo; bài thường không có trường nhom', () => {
  const TRANG = { ma: 'fb-a', ten: 'Trang A' };
  const p = taoPrompt(TRANG, [bai('a1', 'Nhóm X')], [], { feedNhom: true, tenNhom: 'feed nhóm' });
  assert.match(p, /"nhom": "Nhóm X"/);
  assert.match(p, /TƯƠNG TÁC CHÉO/);
  assert.match(p, /bảng tin các nhóm/);
  const thuong = taoPrompt(TRANG, [{ ...bai('a1', null), nhom: undefined }], []);
  assert.doesNotMatch(thuong, /"nhom"/);
});

function phienGia({ nhan }) {
  const goi = { camXuc: [], binhLuan: [], so: [] };
  const phien = {
    cfg: { ai: {} }, trang: { ma: 'fb-a', ten: 'Trang A' }, nguon: { id: 'feed-nhom' }, page: {}, thu: false, so: [],
    han: { camXuc: 5, binhLuan: 5, ghe: 0 },
    tom: { camXuc: 0, binhLuan: 0, ghe: 0, loi: 0, duKien: [] },
    ghi: () => {}, ghiSo: (x) => goi.so.push(x),
    cc: {
      chamBai: async (_ai, _t, ds) => ds.map((b) => ({ id: b.id, nen: true, diem: 9, lyDo: '', camXuc: 'Thích', binhLuan: `Câu cho ${b.id} nè, vui ghê`, loiCau: null })),
      thaCamXuc: async (_p, id) => (goi.camXuc.push(id), 'Thích'),
      binhLuan: async (_p, id, cau) => goi.binhLuan.push([id, cau]),
      docNhanOSoan: async (_p, id) => {
        if (nhan[id] instanceof Error) throw nhan[id];
        return nhan[id] ?? '';
      },
      veDauBangTin: async () => {}, cuonChuot: async () => {}, ngu: async () => {},
    },
  };
  return { phien, goi };
}

test('tuongTacBai kiemNhan: nhãn ô soạn không phải tên Trang → bỏ bài, không cảm xúc / bình luận, không lỗi, không tạm dừng', async () => {
  const { phien, goi } = phienGia({ nhan: { a1: 'Bình luận dưới tên Một Người', b1: 'Bình luận dưới tên Trang A' } });
  await tuongTacBai(phien, [bai('a1', 'A'), bai('b1', 'B')], { kiemNhan: true, diemToiThieu: 5, diemBinhLuan: 5 });
  assert.deepEqual(goi.camXuc, ['b1']);
  assert.deepEqual(goi.binhLuan.map((x) => x[0]), ['b1']);
  assert.equal(phien.tom.loi, 0);
  const bo = goi.so.find((x) => x.loai === 'bo_qua' && /dưới tên Trang/.test(x.ghiChu || ''));
  assert.ok(bo, 'ghi bỏ qua bài a1');
});

test('tuongTacBai kiemNhan ở chế độ thử cũng kiểm nhãn (để không bị coi là sai danh tính)', async () => {
  const { phien, goi } = phienGia({ nhan: { a1: 'Bình luận dưới tên Một Người' } });
  phien.thu = true;
  await tuongTacBai(phien, [bai('a1', 'A')], { kiemNhan: true, diemToiThieu: 5, diemBinhLuan: 5 });
  assert.deepEqual(goi.binhLuan, []);
  assert.deepEqual(goi.camXuc, []);
});

test('tuongTacBai kiemNhan: không đọc được nhãn (ô soạn chưa mở) → bỏ lượt này nhưng không ghi bỏ qua vĩnh viễn', async () => {
  const { phien, goi } = phienGia({ nhan: { a1: '', b1: 'Bình luận dưới tên Trang A' } });
  await tuongTacBai(phien, [bai('a1', 'A'), bai('b1', 'B')], { kiemNhan: true, diemToiThieu: 5, diemBinhLuan: 5 });
  assert.deepEqual(goi.camXuc, ['b1']);
  assert.equal(phien.tom.loi, 0);
  assert.equal(goi.so.filter((x) => x.khoa && /a1/.test(x.khoa)).length, 0, 'không ghi gì cho a1 → lượt sau thử lại');
});

test('tuongTacBai kiemNhan: bài đầu không còn trên trang → ghi lỗi, dừng lượt sớm, không ghi bỏ qua', async () => {
  const { phien, goi } = phienGia({ nhan: { a1: new Error('bài không còn trên bảng tin (dấu vết: loi/x.json)'), b1: 'Bình luận dưới tên Trang A' } });
  await tuongTacBai(phien, [bai('a1', 'A'), bai('b1', 'B')], { kiemNhan: true, diemToiThieu: 5, diemBinhLuan: 5 });
  assert.deepEqual(goi.camXuc, []);
  assert.equal(phien.tom.loi, 1);
  assert.equal(goi.so.filter((x) => x.loai === 'bo_qua').length, 0);
});
