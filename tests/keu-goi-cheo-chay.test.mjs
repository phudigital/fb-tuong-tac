// Bộ chạy "Kêu gọi tương tác chéo" với công cụ giả (không mở trình duyệt).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.XKFB_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-cheo-chay-'));
const { chay } = await import('../src/nguon/keu-goi-cheo.mjs');
const { nguonCheo } = await import('../src/lib/nguon.mjs');
const { docChoVao } = await import('../src/lib/keu-goi-cheo.mjs');

const TRANG = { ma: 'fb-a', ten: 'Trang A', tranNgay: { binhLuan: 30 }, nguon: [] };
const KHO = ['Cả nhà bấm Theo dõi phía trên nhé, mình FL lại liền nha.', 'Mình theo dõi chéo lâu dài nha, ai ghé mình ghé lại liền.', 'Kết nối nhau cùng phát triển kênh nhé cả nhà ơi.'];
const bai = (id, them = {}) => ({ id, thuTu: Number(id.slice(1)), tacGia: `Tác giả ${id}`, noiDung: `Giao lưu fl chéo ${id}`, coNutThich: true, tuoiNgay: 0, ...them });

function taoPhien({ nhom = { '111': { ten: 'Nhóm Một', vao: true }, '222': { ten: 'Nhóm Hai', vao: true } }, dsBai = [bai('p1'), bai('p2'), bai('p3')], ai = null, thu = false, kc = {}, han = 2, so = [] } = {}) {
  const nguon = nguonCheo({ nhom: Object.keys(nhom).map((id) => `https://www.facebook.com/groups/${id}`), kho: KHO, noiDung: 'kho', ...kc }, TRANG);
  const goi = { mo: [], binhLuan: [], thamGia: [] };
  const ghiSo = [];
  const nhatKy = [];
  let dangMo = null;
  const phien = {
    cfg: { ai: {} }, trang: TRANG, nguon, page: {}, thu, so, tom: { camXuc: 0, binhLuan: 0, ghe: 0, loi: 0, duKien: [] },
    han: { binhLuan: han, camXuc: 0, ghe: 0 },
    ghi: (s) => nhatKy.push(s),
    ghiSo: (m) => { if (!thu) ghiSo.push({ trang: TRANG.ma, nguon: nguon.id, ...m }); },
    cc: {
      moNhom: async (_p, id) => { dangMo = id; goi.mo.push(id); return { ten: nhom[id].ten, coNutThamGia: !nhom[id].vao && !nhom[id].choDuyet, choDuyet: !!nhom[id].choDuyet }; },
      thamGiaNhom: async (_p, id) => { goi.thamGia.push(id); return { ketQua: nhom[id].thamGia || 'cho-duyet', chu: '' }; },
      luotBangTin: async () => dsBai.map((b) => ({ ...b })),
      docNhanOSoan: async () => (nhom[dangMo].vao ? 'Bình luận dưới tên Trang A' : 'Bình luận dưới tên Nguyễn Văn B'),
      conTrenTrang: async () => null,
      goiAI: async (_ai, prompt) => ai ? ai(prompt) : JSON.stringify({ bai: dsBai.map((b) => ({ id: b.id, chon: b.id !== 'p3', diem: 8 })), cau_moi: [] }),
      veDauBangTin: async () => {},
      cuonChuot: async () => {},
      xemVideo: async () => null,
      binhLuan: async (_p, id, cau, ten, o) => goi.binhLuan.push({ id, cau, ten, thu: Boolean(o?.thu), nhom: dangMo }),
      layLinkBai: async (_p, id) => `https://www.facebook.com/groups/${dangMo}/posts/${id}`,
      ngu: async () => {},
    },
  };
  return { phien, goi, ghiSo, nhatKy };
}

test('bình luận đúng hạn, câu từ kho, ghi sổ có nhóm + nguồn kho; bài AI loại ghi bỏ qua', async () => {
  const { phien, goi, ghiSo } = taoPhien();
  await chay(phien);
  assert.equal(goi.binhLuan.length, 2);
  assert.deepEqual(goi.binhLuan.map((x) => x.id), ['p1', 'p2']);
  assert.ok(goi.binhLuan.every((x) => KHO.includes(x.cau) && x.ten === 'Trang A'));
  assert.notEqual(goi.binhLuan[0].cau, goi.binhLuan[1].cau);
  const bl = ghiSo.filter((d) => d.loai === 'binh_luan');
  assert.equal(bl.length, 2);
  assert.ok(bl.every((d) => d.nguon === 'keu-goi-cheo' && d.cau === 'kho' && /^111|^222/.test(d.nhom) && d.link));
  assert.equal(phien.tom.binhLuan, 2);
  assert.deepEqual(ghiSo.filter((d) => d.loai === 'bo_qua').map((d) => d.tacGia), ['Tác giả p3']);
  assert.equal(goi.mo.length, 1); // nhóm đầu đã bình luận được thì thôi
});

test('nhóm Trang chưa vào: bấm Tham gia, chờ duyệt → ghi lỗi + chờ 3 ngày, thử nhóm kế, không gõ chữ nào ở nhóm đó', async () => {
  const { phien, goi, ghiSo } = taoPhien({ nhom: { '111': { ten: 'Nhóm Một', vao: false }, '222': { ten: 'Nhóm Hai', vao: false } } });
  await chay(phien);
  assert.equal(goi.binhLuan.length, 0);
  assert.deepEqual(goi.mo.sort(), ['111', '222']);
  assert.deepEqual(goi.thamGia.sort(), ['111', '222']);
  const loi = ghiSo.filter((d) => d.loai === 'loi');
  assert.equal(loi.length, 2);
  assert.ok(loi.every((d) => /^TRANG_CHUA_VAO_NHOM/.test(d.ghiChu)));
  assert.ok(docChoVao()['fb-a|111'] && docChoVao()['fb-a|222']);
  // lượt sau: cả hai nhóm đang chờ → không mở nhóm nào
  const { phien: p2, goi: g2 } = taoPhien({ nhom: { '111': { ten: 'Nhóm Một', vao: true }, '222': { ten: 'Nhóm Hai', vao: true } } });
  await chay(p2);
  assert.equal(g2.mo.length, 0);
});

test('chế độ ai: câu lấy từ cau_moi của AI, ghi sổ cau = ai', async () => {
  fs.rmSync(path.join(process.env.XKFB_DATA, 'keu-goi-cheo'), { recursive: true, force: true });
  const moi = ['Cả nhà kết nối với mình nha, bấm theo dõi mình ghé lại liền', 'Mình mới tham gia, ai theo dõi mình theo dõi lại ngay nhé'];
  let prompt = '';
  const { phien, goi, ghiSo } = taoPhien({
    kc: { noiDung: 'ai' },
    ai: (p) => { prompt = p; return JSON.stringify({ bai: [{ id: 'p1', chon: true, diem: 9 }, { id: 'p2', chon: true, diem: 7 }], cau_moi: moi }); },
  });
  await chay(phien);
  assert.match(prompt, /VIẾT THÊM/);
  assert.deepEqual(goi.binhLuan.map((x) => x.cau).sort(), [...moi].sort());
  assert.ok(ghiSo.filter((d) => d.loai === 'binh_luan').every((d) => d.cau === 'ai'));
});

test('chạy thử: gõ thử, không ghi sổ, không tăng bộ đếm', async () => {
  fs.rmSync(path.join(process.env.XKFB_DATA, 'keu-goi-cheo'), { recursive: true, force: true });
  const { phien, goi, ghiSo } = taoPhien({ thu: true, han: 0 });
  await chay(phien);
  assert.ok(goi.binhLuan.length > 0);
  assert.ok(goi.binhLuan.every((x) => x.thu));
  assert.equal(ghiSo.length, 0);
  assert.equal(phien.tom.binhLuan, 0);
  assert.equal(phien.tom.duKien.length, goi.binhLuan.length);
});

test('kho chế độ kho đã dùng hết gần đây → không bình luận, ghi lý do', async () => {
  fs.rmSync(path.join(process.env.XKFB_DATA, 'keu-goi-cheo'), { recursive: true, force: true });
  const so = KHO.map((c) => ({ ts: new Date().toISOString(), trang: 'fb-b', loai: 'binh_luan', nguon: 'keu-goi-cheo', noiDung: c, khoa: 'x' + c.length }));
  const { phien, goi, nhatKy } = taoPhien({ so });
  await chay(phien);
  assert.equal(goi.binhLuan.length, 0);
  assert.ok(nhatKy.some((s) => /hết câu/.test(s)));
});

test('rà soát: không mở được ô bình luận (đọc lỗi tạm) → bỏ lượt, không ghi chờ 3 ngày', async () => {
  fs.rmSync(path.join(process.env.XKFB_DATA, 'keu-goi-cheo'), { recursive: true, force: true });
  const { phien, goi } = taoPhien();
  phien.cc.docNhanOSoan = async () => '';
  await chay(phien);
  assert.equal(goi.binhLuan.length, 0);
  assert.deepEqual(docChoVao(), {});
});

test('rà soát: bảng tin rỗng (tải chậm) → không ghi chờ 3 ngày', async () => {
  fs.rmSync(path.join(process.env.XKFB_DATA, 'keu-goi-cheo'), { recursive: true, force: true });
  const { phien } = taoPhien({ dsBai: [] });
  await chay(phien);
  assert.deepEqual(docChoVao(), {});
});

test('rà soát: AI lặp id → không bình luận hai lần một bài', async () => {
  fs.rmSync(path.join(process.env.XKFB_DATA, 'keu-goi-cheo'), { recursive: true, force: true });
  const { phien, goi } = taoPhien({ ai: () => JSON.stringify({ bai: [{ id: 'p1', chon: true, diem: 9 }, { id: 'p1', chon: true, diem: 8 }], cau_moi: [] }) });
  await chay(phien);
  assert.deepEqual(goi.binhLuan.map((x) => x.id), ['p1']);
});


test('tham gia nhóm: vào được ngay → không chờ 3 ngày, lượt này chưa bình luận ở nhóm đó', async () => {
  fs.rmSync(path.join(process.env.XKFB_DATA, 'keu-goi-cheo'), { recursive: true, force: true });
  const { phien, goi, ghiSo, nhatKy } = taoPhien({ nhom: { '111': { ten: 'Nhóm Một', vao: false, thamGia: 'da-vao' } } });
  await chay(phien);
  assert.deepEqual(goi.thamGia, ['111']);
  assert.equal(goi.binhLuan.length, 0);
  assert.deepEqual(docChoVao(), {});
  assert.equal(ghiSo.filter((d) => d.loai === 'loi').length, 0);
  assert.ok(nhatKy.some((x) => /đã tham gia nhóm/.test(x)));
});

test('tham gia nhóm: nhóm hỏi câu hỏi → không trả lời, ghi lỗi để người dùng tự vào, chờ 3 ngày', async () => {
  fs.rmSync(path.join(process.env.XKFB_DATA, 'keu-goi-cheo'), { recursive: true, force: true });
  const { phien, ghiSo } = taoPhien({ nhom: { '111': { ten: 'Nhóm Một', vao: false, thamGia: 'can-tra-loi' } } });
  await chay(phien);
  assert.ok(docChoVao()['fb-a|111']);
  assert.ok(ghiSo.some((d) => d.loai === 'loi' && /câu hỏi/.test(d.ghiChu)));
});

test('tham gia nhóm: chạy thử không bấm Tham gia', async () => {
  fs.rmSync(path.join(process.env.XKFB_DATA, 'keu-goi-cheo'), { recursive: true, force: true });
  const { phien, goi } = taoPhien({ thu: true, nhom: { '111': { ten: 'Nhóm Một', vao: false } } });
  await chay(phien);
  assert.deepEqual(goi.thamGia, []);
  assert.deepEqual(docChoVao(), {});
});

test('điểm nhỏ: AI trả chuỗi hỏng → không sập lượt, thử nhóm kế', async () => {
  fs.rmSync(path.join(process.env.XKFB_DATA, 'keu-goi-cheo'), { recursive: true, force: true });
  const { phien, goi, nhatKy } = taoPhien({ ai: () => 'xin lỗi, tôi không làm được' });
  await chay(phien);
  assert.equal(goi.mo.length, 2);
  assert.ok(nhatKy.some((x) => /AI trả kết quả hỏng/.test(x)));
});

test('điểm nhỏ: chỉ ghi bỏ qua bài AI nói rõ là không chọn', async () => {
  fs.rmSync(path.join(process.env.XKFB_DATA, 'keu-goi-cheo'), { recursive: true, force: true });
  const { phien, ghiSo } = taoPhien({ ai: () => JSON.stringify({ bai: [{ id: 'p1', chon: true, diem: 9 }, { id: 'p2', chon: false, diem: 1 }], cau_moi: [] }) });
  await chay(phien);
  assert.deepEqual(ghiSo.filter((d) => d.loai === 'bo_qua').map((d) => d.tacGia), ['Tác giả p2']);
});

test('điểm nhỏ: nhóm còn 1 câu trong hạn moiNhomNgay → chỉ bình luận 1 câu', async () => {
  fs.rmSync(path.join(process.env.XKFB_DATA, 'keu-goi-cheo'), { recursive: true, force: true });
  const now = new Date().toISOString();
  const so = [1, 2, 3, 4].map((i) => ({ ts: now, trang: 'fb-a', loai: 'binh_luan', nguon: 'keu-goi-cheo', nhom: '111', khoa: `k${i}`, noiDung: `câu ${i}` }));
  const { phien, goi } = taoPhien({ nhom: { '111': { ten: 'Nhóm Một', vao: true } }, so, han: 3, kc: { moiNhomNgay: 5 } });
  await chay(phien);
  assert.equal(goi.binhLuan.length, 1);
});

test('điểm nhỏ: câu AI viết trùng câu Trang khác vừa dùng thì bỏ', async () => {
  fs.rmSync(path.join(process.env.XKFB_DATA, 'keu-goi-cheo'), { recursive: true, force: true });
  const cu = 'Cả nhà kết nối với mình nha, bấm theo dõi mình ghé lại liền';
  const moi = 'Mình mới tham gia, ai theo dõi mình theo dõi lại ngay nhé';
  const so = [{ ts: new Date().toISOString(), trang: 'fb-b', loai: 'binh_luan', nguon: 'keu-goi-cheo', khoa: 'x', noiDung: cu }];
  let prompt = '';
  const { phien, goi } = taoPhien({ so, kc: { noiDung: 'ai' }, ai: (p) => { prompt = p; return JSON.stringify({ bai: [{ id: 'p1', chon: true, diem: 9 }, { id: 'p2', chon: true, diem: 7 }], cau_moi: [cu, moi] }); } });
  await chay(phien);
  assert.deepEqual(goi.binhLuan.map((x) => x.cau), [moi]);
  assert.ok(prompt.includes(cu)); // câu Trang khác vừa dùng nằm trong danh sách "đừng lặp"
});

test('rà soát 2: nhóm đang chờ duyệt (nút "Hủy yêu cầu") → chờ tiếp 3 ngày, không bấm gì, không lướt', async () => {
  fs.rmSync(path.join(process.env.XKFB_DATA, 'keu-goi-cheo'), { recursive: true, force: true });
  const { phien, goi, nhatKy } = taoPhien({ nhom: { '111': { ten: 'Nhóm Một', vao: false, choDuyet: true } } });
  await chay(phien);
  assert.deepEqual(goi.thamGia, []);
  assert.ok(nhatKy.some((x) => /chờ quản trị viên duyệt/.test(x)));
  assert.equal(goi.binhLuan.length, 0);
  assert.ok(docChoVao()['fb-a|111']);
});

test('rà soát 2: AI lỗi được tính là lỗi của lượt', async () => {
  fs.rmSync(path.join(process.env.XKFB_DATA, 'keu-goi-cheo'), { recursive: true, force: true });
  const { phien } = taoPhien({ ai: () => { throw new Error('quota'); } });
  await chay(phien);
  assert.ok(phien.tom.loi >= 1);
});
