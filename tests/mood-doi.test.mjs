// Đổi mood của Trang: con số thật, đổi trên cấu hình thô, nhật ký, lệnh `mood`, tình trạng, MCP.
// dieu-khien / chung đọc DATA lúc nạp mô-đun → đặt XKFB_DATA tạm trước khi nạp.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tam = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-mood-doi-'));
process.env.XKFB_DATA = tam;
after(() => fs.rmSync(tam, { recursive: true, force: true }));

const { apMood } = await import('../src/lib/mood.mjs');
const { soMood, nhanO, doiMood, ghiDoiMood } = await import('../src/lib/mood-doi.mjs');
const { lenhMood, trangThai } = await import('../src/dieu-khien.mjs');
const { docCauHinh } = await import('../src/lib/chung.mjs');
const { cauHinhChe } = await import('../src/lib/mcp-cong-cu.mjs');

// Bản chép cfg() của tests/mood.test.mjs, thêm Trang thứ hai đang ở mood Nghỉ.
const cfg = (them = {}) => ({
  trang: [{
    ma: 'fb-a', ten: 'A', mood: 'deu-dan', ...them,
    tranNgay: { binhLuan: 40, camXuc: 50, ghe: 15 },
    nguon: [
      { id: 'bang-tin', loai: 'bang-tin', moiLuot: { cuon: 10, binhLuan: 3, camXuc: 6 }, moiNgay: { binhLuan: 8, camXuc: 15 } },
      { id: 'nhom-1', loai: 'nhom', url: 'https://www.facebook.com/groups/1', moiNgay: { binhLuan: 25, camXuc: 30, ghe: 10 } },
      { id: 'nhom-2', loai: 'nhom', url: 'https://www.facebook.com/groups/2' },
      { id: 'bai-minh', loai: 'bai-minh', moiLuot: { ghe: 4 }, moiNgay: { ghe: 15 } },
    ],
  }],
});
const tho = () => {
  const c = cfg();
  c.trang.push({ ma: 'fb-b', ten: 'B', bat: true, mood: 'nghi', tranNgay: { binhLuan: 15, camXuc: 40, ghe: 10 }, nguon: [{ id: 'bang-tin', loai: 'bang-tin' }] });
  return c;
};

test('soMood: đủ ô, điền mặc định', () => {
  const s = soMood(apMood(tho()).trang[0]);
  assert.equal(s['tranNgay.binhLuan'], 20);
  assert.equal(s['nguon.nhom-2.moiNgay.binhLuan'], 8);
  assert.equal(Object.keys(s).length, 3 + 5 + 9 + 9 + 2);
});

test('soMood: Trang kiểu cũ dùng nguon.bang-tin, bỏ nguồn ảo kêu gọi chéo', () => {
  const t = { ma: 'fb-cu', moiNgay: { binhLuan: 8, camXuc: 20 } };
  t[Symbol.for('xkfb.keuGoiCheo')] = { nhom: ['https://www.facebook.com/groups/9'] };
  const s = soMood(t);
  assert.equal(s['nguon.bang-tin.moiNgay.camXuc'], 20);
  assert.equal(s['nguon.bang-tin.moiLuot.cuon'], 10);
  assert.equal(Object.keys(s).length, 3 + 5);
});

test('nhanO: nhãn ô', () => {
  const t = tho().trang[0];
  assert.equal(nhanO('tranNgay.binhLuan', t), 'Trần ngày · bình luận');
  assert.equal(nhanO('nguon.nhom-1.moiNgay.ghe', t), 'Nhóm nhom-1 · mỗi ngày · ghé');
  assert.equal(nhanO('nguon.bang-tin.moiLuot.cuon', t), 'Bảng tin · mỗi lượt · cuộn');
  assert.equal(nhanO('nguon.bai-minh.moiNgay.ghe', t), 'Người bình luận bài Trang · mỗi ngày · ghé');
  assert.equal(nhanO('nguon.nhom-2.diemToiThieu', t), 'Nhóm nhom-2 · điểm chọn bài');
  assert.equal(nhanO('nguon.nhom-2.diemBinhLuan', { ...t, nguon: [{ id: 'nhom-2', loai: 'nhom', ten: 'Hội X' }] }), 'Nhóm Hội X · điểm bình luận');
  assert.equal(nhanO('nguon.feed.moiNgay.camXuc', { nguon: [{ id: 'feed', loai: 'nhom-feed' }] }), 'Feed nhóm · mỗi ngày · cảm xúc');
});

test('doiMood: đổi sang Tăng tốc, ghi số thật vào Trang', () => {
  const c = tho();
  const kq = doiMood(c, 'fb-a', 'tang-toc');
  assert.equal(kq.truoc, 'Đều đặn'); assert.equal(kq.sau, 'Tăng tốc');
  assert.deepEqual(kq.thayDoi.find((x) => x.o === 'tranNgay.binhLuan'), { o: 'tranNgay.binhLuan', nhan: 'Trần ngày · bình luận', truoc: 20, sau: 40 });
  assert.equal(c.trang[0].mood, 'tang-toc');
  assert.deepEqual(c.trang[0].tranNgay, { binhLuan: 40, camXuc: 60, ghe: 15 });
  assert.deepEqual(c.trang[0].nguon.find((n) => n.id === 'nhom-2').moiNgay, { binhLuan: 25, camXuc: 30, ghe: 8 });
});

test('doiMood: giữ ô chỉnh riêng', () => {
  const c = tho(); c.trang[0].chinhRieng = ['tranNgay.binhLuan']; c.trang[0].tranNgay.binhLuan = 33;
  const kq = doiMood(c, 'fb-a', 'tang-toc');
  assert.equal(c.trang[0].tranNgay.binhLuan, 33);
  assert.deepEqual(kq.giu, [{ o: 'tranNgay.binhLuan', nhan: 'Trần ngày · bình luận' }]);
  assert.equal(kq.thayDoi.some((x) => x.o === 'tranNgay.binhLuan'), false);
});

test('doiMood khong: bỏ mood, giữ con số đang chạy, xoá chinhRieng', () => {
  const c = tho(); c.trang[1].chinhRieng = ['tranNgay.camXuc'];
  const kq = doiMood(c, 'fb-b', 'khong');
  assert.equal('mood' in c.trang[1], false);
  assert.equal('chinhRieng' in c.trang[1], false);
  assert.equal(c.trang[1].tranNgay.binhLuan, 0);
  assert.deepEqual(kq.thayDoi, []); assert.equal(kq.sau, null);
});

test('doiMood: Trang kiểu cũ ghi số vào moiLuot / moiNgay trên Trang', () => {
  const c = { trang: [{ ma: 'fb-cu', ten: 'Cũ', moiNgay: { binhLuan: 8, camXuc: 20 } }] };
  const kq = doiMood(c, 'fb-cu', 'nghi');
  assert.equal(kq.truoc, null);
  assert.deepEqual(c.trang[0].moiNgay, { binhLuan: 0, camXuc: 10 });
  assert.equal(c.trang[0].moiLuot.cuon, 8);
  assert.equal('nguon' in c.trang[0], false);
});

test('doiMood: mood hoặc Trang lạ thì báo lỗi, không sửa gì', () => {
  const c = tho(); const truoc = structuredClone(c);
  assert.throws(() => doiMood(c, 'fb-a', 'khong-co'), /Không có mood/);
  assert.throws(() => doiMood(c, 'fb-x', 'nghi'));
  assert.deepEqual(c, truoc);
});

test('ghiDoiMood: lần đầu im lặng, đổi thì ghi đúng một dòng', () => {
  const dong = []; const tuy = { tep: path.join(tam, 'mood-hien.json'), ghi: (s) => dong.push(s) };
  assert.equal(ghiDoiMood(apMood(tho()), tuy), 0);
  const c = tho(); doiMood(c, 'fb-a', 'tang-toc'); doiMood(c, 'fb-b', 'khong');
  assert.equal(ghiDoiMood(apMood(c), tuy), 2);
  assert.deepEqual(dong, ['[fb-a] mood: Đều đặn → Tăng tốc', '[fb-b] mood: Nghỉ → không']);
  assert.equal(ghiDoiMood(apMood(c), tuy), 0);
  fs.rmSync(tuy.tep);
});

test('ghiDoiMood: tệp trạng thái hỏng thì coi như lần đầu, không ném lỗi', () => {
  const dong = []; const tuy = { tep: path.join(tam, 'mood-hong.json'), ghi: (s) => dong.push(s) };
  fs.writeFileSync(tuy.tep, '{hỏng');
  assert.equal(ghiDoiMood(apMood(tho()), tuy), 0);
  assert.deepEqual(dong, []);
  assert.equal(JSON.parse(fs.readFileSync(tuy.tep, 'utf8'))['fb-b'].ten, 'Nghỉ');
  fs.rmSync(tuy.tep);
});

// ---- Lệnh mood, tình trạng, MCP trên config.json tạm ----
const TEP = path.join(tam, 'config.json');
const LOG = path.join(tam, 'chay.log');
fs.writeFileSync(TEP, JSON.stringify(tho(), null, 2));

// ghi() in nhật ký ra stdout: tắt tạm để kết quả test gọn.
const imLang = (f) => {
  const goc = console.log;
  console.log = () => {};
  try { return f(); } finally { console.log = goc; }
};

test('lenhMood []: danh sách mood và Trang đang dùng', () => {
  const kq = lenhMood([]);
  assert.equal(kq.mood.length, 4);
  assert.deepEqual(kq.trang, [{ ma: 'fb-a', ten: 'A', mood: 'deu-dan', chinhRieng: 0 }, { ma: 'fb-b', ten: 'B', mood: 'nghi', chinhRieng: 0 }]);
  assert.equal(kq.mood.some((m) => 'goc' in m), false);
});

test('lenhMood []: mood có sẵn đã sửa kèm số gốc', () => {
  const goc = fs.readFileSync(TEP, 'utf8');
  fs.writeFileSync(TEP, JSON.stringify({ ...tho(), mood: [{ ma: 'nghi', ten: 'Nghỉ hẳn', tranNgay: { camXuc: 0 } }] }));
  const m = lenhMood([]).mood.find((x) => x.ma === 'nghi');
  assert.equal(m.ten, 'Nghỉ hẳn');
  assert.equal(m.daSua, true);
  assert.equal(m.goc.ten, 'Nghỉ');
  assert.equal(m.goc.tranNgay.camXuc, 10);
  fs.writeFileSync(TEP, goc);
});

test('lenhMood: cấu hình không có mảng trang', () => {
  const goc = fs.readFileSync(TEP, 'utf8');
  fs.writeFileSync(TEP, JSON.stringify({ mood: [{ ma: 'cua-toi', ten: 'Của tôi', tranNgay: {} }] }));
  try {
    const kq = lenhMood([]);
    assert.deepEqual(kq.mood.map((m) => m.ma), ['khoi-dong', 'deu-dan', 'tang-toc', 'nghi', 'cua-toi']);
    assert.deepEqual(kq.trang, []);
    const truoc = fs.readFileSync(TEP);
    assert.deepEqual(lenhMood(['--tat-ca', 'nghi', '--xem']), []);
    assert.deepEqual(imLang(() => lenhMood(['--tat-ca', 'nghi'])), []);
    assert.throws(() => lenhMood(['fb-a', 'nghi', '--xem']), /Không có Trang "fb-a"/);
    assert.deepEqual(fs.readFileSync(TEP), truoc);
    assert.equal(fs.existsSync(path.join(tam, 'mood-hien.json')), false);
  } finally {
    fs.writeFileSync(TEP, goc);
  }
});

test('lenhMood --xem: trả kết quả, không ghi gì', () => {
  const truoc = fs.readFileSync(TEP);
  const kq = lenhMood(['fb-a', 'nghi', '--xem']);
  assert.equal(kq.length, 1);
  assert.equal(kq[0].sau, 'Nghỉ');
  assert.deepEqual(fs.readFileSync(TEP), truoc);
  assert.equal(fs.existsSync(LOG), false);
  assert.equal(fs.existsSync(path.join(tam, 'mood-hien.json')), false);
});

test('trangThai: mood và trần thật của Trang', () => {
  const b = trangThai().trang.find((t) => t.ma === 'fb-b');
  assert.deepEqual(b.mood, { ma: 'nghi', ten: 'Nghỉ', mat: false, chinhRieng: 0 });
  assert.equal(b.binhLuanToiDa, 0);
  assert.equal(b.camXucToiDa, 10);
});

test('cauHinhChe: chép mood đang dùng ra moodDangDung', () => {
  const che = cauHinhChe(docCauHinh());
  assert.deepEqual(che.trang[1].moodDangDung, { ma: 'nghi', ten: 'Nghỉ', mat: false, chinhRieng: 0 });
});

test('lenhMood --tat-ca: mood lạ thì không đổi Trang nào', () => {
  const truoc = fs.readFileSync(TEP);
  assert.throws(() => lenhMood(['--tat-ca', 'khong-co']), /Không có mood/);
  assert.deepEqual(fs.readFileSync(TEP), truoc);
});

test('lenhMood --tat-ca: đổi mọi Trang, ghi nhật ký', () => {
  const kq = imLang(() => lenhMood(['--tat-ca', 'tang-toc']));
  assert.equal(kq.length, 2);
  const c = JSON.parse(fs.readFileSync(TEP, 'utf8'));
  assert.deepEqual(c.trang.map((t) => t.mood), ['tang-toc', 'tang-toc']);
  const log = fs.readFileSync(LOG, 'utf8');
  assert.ok(log.includes('[fb-a] mood: Đều đặn → Tăng tốc'), log);
  assert.ok(log.includes('[fb-b] mood: Nghỉ → Tăng tốc'), log);
});
