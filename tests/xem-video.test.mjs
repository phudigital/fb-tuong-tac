// Bài có video: dừng xem trước khi tương tác. Video ≤ 3 phút xem hết; dài hơn (hoặc không rõ độ dài) xem một đoạn.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.XKFB_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-xemvideo-'));
const { tuongTacBai } = await import('../src/nguon/bang-tin.mjs');
const { gheMot } = await import('../src/lib/ghe.mjs');
const { thoiGianXem, moTaXemVideo } = await import('../src/lib/bang-tin.mjs');

test('thoiGianXem: ≤ 3 phút → xem phần còn lại tới hết; dài hơn hoặc không rõ → một đoạn 15–40 giây', () => {
  assert.equal(thoiGianXem(120, 0), 120);
  assert.equal(thoiGianXem(120, 30), 90); // đã tự phát 30 giây lúc cuộn tới
  assert.equal(thoiGianXem(180, 0), 180);
  assert.equal(thoiGianXem(60, 75), 0);
  for (const d of [181, 600, null, NaN, Infinity]) {
    for (let i = 0; i < 20; i++) {
      const g = thoiGianXem(d, 0);
      assert.ok(g >= 15 && g <= 40, `${d} → ${g}`);
    }
  }
});

test('moTaXemVideo: ghi rõ đã xem bao lâu / dài bao nhiêu / có hết không / không tự phát', () => {
  assert.equal(moTaXemVideo({ thoiLuong: 95.4, giay: 95, het: true, phat: true }), 'xem video 1:35/1:35 (hết)');
  assert.equal(moTaXemVideo({ thoiLuong: 754, giay: 31, het: false, phat: true }), 'xem video 0:31/12:34 (một đoạn)');
  assert.equal(moTaXemVideo({ thoiLuong: null, giay: 20, het: false, phat: true }), 'xem video 0:20 (một đoạn)');
  assert.equal(moTaXemVideo({ thoiLuong: 40, giay: 10, het: false, phat: false }), 'video 0:40 không tự phát — bỏ qua xem');
});

function phienBangTin({ thu = false, xemVideo, chiBinhLuan = false } = {}) {
  const goi = [];
  const nhatKy = [];
  const phien = {
    cfg: { ai: {} }, trang: { ma: 'fb-a', ten: 'Trang A' }, nguon: { id: 'bang-tin' }, page: {}, thu, so: [], han: { camXuc: 5, binhLuan: 5, ghe: 0 },
    tom: { camXuc: 0, binhLuan: 0, ghe: 0, loi: 0, duKien: [] },
    ghi: (s) => nhatKy.push(s), ghiSo: () => {},
    cc: {
      chamBai: async () => [{ id: 'a', nen: true, diem: 9, lyDo: '', camXuc: 'Thích', binhLuan: 'Câu vui cho bài a nè', loiCau: null }],
      thaCamXuc: async () => (goi.push('camXuc'), 'Thích'),
      binhLuan: async () => goi.push('binhLuan'),
      veDauBangTin: async () => {}, cuonChuot: async () => {}, ngu: async () => {}, conTrenTrang: async () => null,
      layLinkBai: async () => 'https://www.facebook.com/reel/1/',
      xemVideo: xemVideo ?? (async (_p, id) => (goi.push('xem:' + id), { thoiLuong: 62, giay: 62, het: true, phat: true })),
    },
  };
  return { phien, goi, nhatKy, ngCanh: { chiBinhLuan } };
}
const BAI = [{ id: 'a', thuTu: 1, tacGia: 'An', noiDung: 'Reel vui', coNutThich: true, link: null }];

test('tuongTacBai: xem video trước rồi mới thả cảm xúc / bình luận, ghi nhật ký đã xem', async () => {
  const { phien, goi, nhatKy, ngCanh } = phienBangTin();
  await tuongTacBai(phien, BAI, { ngCanh, diemToiThieu: 6, diemBinhLuan: 8 });
  assert.deepEqual(goi, ['xem:a', 'camXuc', 'binhLuan']);
  assert.ok(nhatKy.some((s) => s === 'xem video 1:02/1:02 (hết) — An'), nhatKy.join('\n'));
});

test('tuongTacBai chỉ bình luận: cũng xem video trước khi bình luận', async () => {
  const { phien, goi, ngCanh } = phienBangTin({ chiBinhLuan: true });
  await tuongTacBai(phien, BAI, { ngCanh, diemToiThieu: 6, diemBinhLuan: 8 });
  assert.deepEqual(goi, ['xem:a', 'binhLuan']);
});

test('tuongTacBai: bài không có video (xemVideo trả null) → không ghi gì về video; xem hỏng → vẫn tương tác, không tính lỗi', async () => {
  const a = phienBangTin({ xemVideo: async () => null });
  await tuongTacBai(a.phien, BAI, { ngCanh: a.ngCanh, diemToiThieu: 6, diemBinhLuan: 8 });
  assert.ok(!a.nhatKy.some((s) => /video/.test(s)));
  const b = phienBangTin({ xemVideo: async () => { throw new Error('video mất'); } });
  await tuongTacBai(b.phien, BAI, { ngCanh: b.ngCanh, diemToiThieu: 6, diemBinhLuan: 8 });
  assert.deepEqual(b.goi, ['camXuc', 'binhLuan']);
  assert.equal(b.phien.tom.loi, 0);
});

test('tuongTacBai chạy thử: không dừng xem video', async () => {
  const { phien, goi, ngCanh } = phienBangTin({ thu: true });
  await tuongTacBai(phien, BAI, { ngCanh, diemToiThieu: 6, diemBinhLuan: 8 });
  assert.ok(!goi.some((g) => g.startsWith('xem:')), goi.join(','));
});

test('gheMot: xem video của bài được chọn trước khi thả cảm xúc', async () => {
  const goi = [];
  const BAI_GHE = { id: 'xk1', link: 'https://www.facebook.com/an/posts/1', tacGia: 'An', noiDung: 'Clip quê', coNutThich: true, daThaCamXuc: false, tuoiNgay: 1 };
  const phien = {
    cfg: { ai: {}, soGheNgoai: null, zalo: false },
    trang: { ma: 'fb-a', ten: 'Trang A' }, nguon: { id: 'bai-minh', loai: 'bai-minh' },
    page: { url: () => 'https://www.facebook.com/an' },
    thu: false, so: [], han: { tran: { ghe: 5, camXuc: 5, binhLuan: 5 } },
    tom: { camXuc: 0, binhLuan: 0, ghe: 0, loi: 0, duKien: [] },
    ghi: () => {}, ghiSo: () => {},
    cc: {
      luotBangTin: async () => [BAI_GHE], kiemBiChan: async () => null,
      goiAI: async () => JSON.stringify([{ id: 'xk1', cam_xuc: 'Thích', binh_luan: 'Clip quê nhìn bình yên ghê nè' }]),
      thaCamXuc: async () => (goi.push('camXuc'), 'Thích'),
      binhLuan: async () => goi.push('binhLuan'), ngu: async () => {},
      xemVideo: async (_p, id) => (goi.push('xem:' + id), { thoiLuong: 30, giay: 30, het: true, phat: true }),
    },
  };
  assert.equal(await gheMot(phien, { ten: 'An', link: 'https://www.facebook.com/an' }), 'ghe');
  assert.deepEqual(goi, ['xem:xk1', 'camXuc', 'binhLuan']);
});
