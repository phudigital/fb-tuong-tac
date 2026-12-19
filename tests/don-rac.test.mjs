// Dọn rác: cắt nhật ký / sổ ghi theo ngày, xoá tệp tạm cũ, cắt log dịch vụ; không đụng cấu hình / hồ sơ.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-donrac-'));
process.env.XKFB_DATA = DATA;
const { locNhatKy, locSoGhi, catDuoi, catTep, donRac, donRacMoiNgay, GIU } = await import('../src/lib/don-rac.mjs');

const NOW = new Date('2026-12-18T10:00:00Z');
const truoc = (ngay) => new Date(NOW - ngay * 86400_000);
const iso = (ngay) => truoc(ngay).toISOString();

test('GIU: số ngày / byte giữ đúng thiết kế', () => {
  assert.deepEqual(GIU, { nhatKyNgay: 30, soGhiNgay: 60, tamNgay: 14, loiNgay: 7, logByte: 1_048_576, tamDoGio: 1, tamHeThongGio: 24 });
});

test('locNhatKy: bỏ dòng cũ hơn mốc, dòng tiếp nối (không có thời gian) theo dòng trước nó', () => {
  const t = [`tiếp nối ở đầu tệp`, `[${iso(31)}] cũ`, `  dòng tiếp của cũ`, `[${iso(29)}] mới`, `  dòng tiếp của mới`, ''].join('\n');
  assert.equal(locNhatKy(t, iso(30)), [`tiếp nối ở đầu tệp`, `[${iso(29)}] mới`, `  dòng tiếp của mới`, ''].join('\n'));
});

test('locSoGhi: bỏ dòng ts cũ, giữ dòng hỏng / không có ts', () => {
  const t = [JSON.stringify({ ts: iso(61), loai: 'a' }), '{hỏng', JSON.stringify({ ts: iso(59), loai: 'b' }), JSON.stringify({ loai: 'c' }), ''].join('\n');
  assert.equal(locSoGhi(t, iso(60)), ['{hỏng', JSON.stringify({ ts: iso(59), loai: 'b' }), JSON.stringify({ loai: 'c' }), ''].join('\n'));
});

test('catDuoi: giữ phần cuối ≤ số byte, không cắt giữa dòng', () => {
  const t = 'dòng một\ndòng hai\ndòng ba\n';
  const r = catDuoi(t, 15);
  assert.ok(Buffer.byteLength(r) <= 15);
  assert.equal(r, 'dòng ba\n');
  assert.equal(catDuoi(t, 1000), t);
});

test('catTep: tệp bị ghi thêm trong lúc lọc → đọc lại, dòng mới không mất', () => {
  const f = path.join(DATA, 'thu-cat.log');
  fs.writeFileSync(f, 'cũ\ngiữ\n');
  let lan = 0;
  catTep(f, (txt) => {
    if (lan++ === 0) fs.appendFileSync(f, 'mới thêm\n');
    return txt.split('\n').filter((d) => d !== 'cũ').join('\n');
  });
  assert.equal(fs.readFileSync(f, 'utf8'), 'giữ\nmới thêm\n');
  assert.equal(catTep(path.join(DATA, 'khong-co.log'), (x) => x), 0);
});

function tao(rel, noiDung, ngayCu = 0) {
  const p = path.join(DATA, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, noiDung);
  if (ngayCu) fs.utimesSync(p, truoc(ngayCu), truoc(ngayCu));
  return p;
}

test('donRac: áp hạn giữ, không đụng cấu hình / hồ sơ / tạm dừng', () => {
  tao('config.json', '{"trang":[]}', 400);
  tao('tam-dung.json', '{}', 400);
  tao('ho-so/fb-a/Default/Cookies', 'c', 400);
  tao('dang-nhap.json', '{}', 400);
  tao('chay.log', `[${iso(40)}] cũ\n[${iso(1)}] mới\n`);
  tao('so-ghi.jsonl', `${JSON.stringify({ ts: iso(90) })}\n${JSON.stringify({ ts: iso(2) })}\n`);
  tao('thu/cu.json', 'x', 15);
  tao('thu/moi.json', 'x', 13);
  tao('viec/cu.json', 'x', 20);
  tao('loi/cu.jpg', 'x', 8);
  tao('loi/moi.jpg', 'x', 6);
  tao('nhip/2026-11-01.json', 'x');
  tao('nhip/2026-11-01-binh-luan.json', 'x');
  tao('nhip/2026-12-17.json', 'x');
  tao('nhip/nhip-out.log', 'a'.repeat(100) + '\n' + 'b\n'.repeat(1_100_000));
  tao('lich-out.log', 'ngắn\n');

  const kq = donRac({ now: NOW });
  const co = (rel) => fs.existsSync(path.join(DATA, rel));
  for (const rel of ['config.json', 'tam-dung.json', 'ho-so/fb-a/Default/Cookies', 'dang-nhap.json', 'thu/moi.json', 'loi/moi.jpg', 'nhip/2026-12-17.json', 'lich-out.log']) assert.ok(co(rel), `giữ ${rel}`);
  for (const rel of ['thu/cu.json', 'viec/cu.json', 'loi/cu.jpg', 'nhip/2026-11-01.json', 'nhip/2026-11-01-binh-luan.json']) assert.ok(!co(rel), `xoá ${rel}`);
  assert.equal(fs.readFileSync(path.join(DATA, 'chay.log'), 'utf8'), `[${iso(1)}] mới\n`);
  assert.equal(fs.readFileSync(path.join(DATA, 'so-ghi.jsonl'), 'utf8'), `${JSON.stringify({ ts: iso(2) })}\n`);
  assert.ok(fs.statSync(path.join(DATA, 'nhip/nhip-out.log')).size <= 1_048_576);
  assert.ok(kq.truoc > kq.sau, 'dung lượng giảm');
  assert.ok(kq.chiTiet.length > 0);
});

test('donRacMoiNgay: chạy một lần mỗi 24 giờ, ghi dòng [don-rac] vào nhật ký', () => {
  fs.rmSync(path.join(DATA, '.don-rac.json'), { force: true });
  assert.ok(donRacMoiNgay({ now: NOW }));
  assert.equal(donRacMoiNgay({ now: new Date(+NOW + 3600_000) }), null);
  assert.ok(donRacMoiNgay({ now: new Date(+NOW + 25 * 3600_000) }));
  assert.match(fs.readFileSync(path.join(DATA, 'chay.log'), 'utf8'), /\[don-rac\]/);
});

test('donRac: log dịch vụ cắt tại chỗ — tiến trình đang giữ tệp (launchd) ghi tiếp vẫn vào đúng tệp', () => {
  const f = tao('lich-out.log', 'x'.repeat(50) + '\n' + 'cũ\n'.repeat(600_000));
  const fd = fs.openSync(f, 'a');
  donRac({ now: NOW });
  fs.writeSync(fd, 'dòng sau khi dọn\n');
  fs.closeSync(fd);
  const txt = fs.readFileSync(f, 'utf8');
  assert.ok(txt.endsWith('dòng sau khi dọn\n'), 'dòng mới phải nằm trong tệp đang thấy');
  assert.ok(Buffer.byteLength(txt) <= GIU.logByte + 100);
});

test('donRac: sổ ghi giữ đủ cho "không ghé lại" dài nhất trong cấu hình (vd. 90 ngày)', () => {
  tao('config.json', JSON.stringify({ trang: [{ ma: 'fb-a', khongGheLaiTrongNgay: 90 }, { ma: 'fb-b' }] }));
  const giu = JSON.stringify({ ts: iso(80) }), bo = JSON.stringify({ ts: iso(95) });
  tao('so-ghi.jsonl', `${bo}\n${giu}\n`);
  donRac({ now: NOW });
  assert.equal(fs.readFileSync(path.join(DATA, 'so-ghi.jsonl'), 'utf8'), `${giu}\n`);
  tao('config.json', '{"trang":[]}');
});

// ---- Ổ thấp: dọn sạch cache web Chrome ----
const { donKhiOThap, dsMaCauHinh, oTrong, O_DIA } = await import('../src/lib/don-rac.mjs');
const GB = 2 ** 30;
let sttMay = 0;

/** Một "máy" giả có một Trang với 50 MB cache web ngoài hồ sơ (tệp thưa, không tốn ổ). */
function mayApLuc() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), `xkfb-donrac-nha${++sttMay}-`));
  const data = path.join(home, 'Library', 'Application Support', 'XK');
  const ngoai = path.join(fs.realpathSync(home), 'Library', 'Caches', 'XK', 'ho-so', 'fb-a', 'Default', 'Cache');
  fs.mkdirSync(path.join(data, 'ho-so', 'fb-a', 'Default'), { recursive: true });
  fs.writeFileSync(path.join(data, 'ho-so', 'fb-a', 'Default', 'Cookies'), 'cookie');
  fs.writeFileSync(path.join(data, 'config.json'), JSON.stringify({ trang: [{ ma: 'fb-a' }] }));
  const nap = () => {
    fs.mkdirSync(ngoai, { recursive: true });
    fs.writeFileSync(path.join(ngoai, 'f_1'), '');
    fs.truncateSync(path.join(ngoai, 'f_1'), 50 * 2 ** 20);
  };
  nap();
  return { home, data, ngoai, nap };
}

test('O_DIA: ổ thấp dưới 5 GB, báo dưới 2 GB, dọn tối đa mỗi giờ một lần', () => {
  assert.deepEqual(O_DIA, { thapByte: 5 * GB, baoByte: 2 * GB, moiGio: 1 });
});

test('oTrong: trả số byte trống của ổ chứa thư mục', () => {
  assert.ok(oTrong(DATA) > 0);
});

test('dsMaCauHinh: mã các Trang; cấu hình thiếu / hỏng → null', () => {
  const m = mayApLuc();
  assert.deepEqual(dsMaCauHinh(m.data), ['fb-a']);
  fs.writeFileSync(path.join(m.data, 'config.json'), '{hỏng');
  assert.equal(dsMaCauHinh(m.data), null);
  fs.rmSync(path.join(m.data, 'config.json'));
  assert.equal(dsMaCauHinh(m.data), null);
});

test('donKhiOThap: ổ còn từ 5 GB trở lên → không làm gì', () => {
  const m = mayApLuc();
  assert.equal(donKhiOThap({ now: NOW, data: m.data, home: m.home, oTrong: () => 6 * GB }), null);
  assert.equal(fs.existsSync(path.join(m.ngoai, 'f_1')), true);
});

test('donKhiOThap: ổ dưới 5 GB → xoá sạch cache web, giữ cookie, tối đa mỗi giờ một lần', () => {
  const m = mayApLuc();
  fs.writeFileSync(path.join(m.data, '.don-rac.json'), JSON.stringify({ luc: 'mốc-dọn-ngày' }));
  const kq = donKhiOThap({ now: NOW, data: m.data, home: m.home, oTrong: () => 3 * GB });
  assert.deepEqual(kq, { truoc: 3 * GB, sau: 3 * GB, byte: 50 * 2 ** 20, canBao: false });
  assert.equal(fs.existsSync(m.ngoai), false);
  assert.equal(fs.readFileSync(path.join(m.data, 'ho-so', 'fb-a', 'Default', 'Cookies'), 'utf8'), 'cookie');
  assert.equal(JSON.parse(fs.readFileSync(path.join(m.data, '.don-rac.json'), 'utf8')).luc, 'mốc-dọn-ngày');

  m.nap();
  const sau = (phut) => new Date(NOW.getTime() + phut * 60_000);
  assert.equal(donKhiOThap({ now: sau(30), data: m.data, home: m.home, oTrong: () => 3 * GB }), null);
  assert.equal(fs.existsSync(path.join(m.ngoai, 'f_1')), true);
  assert.equal(donKhiOThap({ now: sau(61), data: m.data, home: m.home, oTrong: () => 3 * GB }).byte, 50 * 2 ** 20);
});

test('donKhiOThap: dọn xong ổ vẫn dưới 2 GB → canBao', () => {
  const m = mayApLuc();
  assert.equal(donKhiOThap({ now: NOW, data: m.data, home: m.home, oTrong: () => 1 * GB }).canBao, true);
});

test('donKhiOThap: không đo được ổ → null, không xoá gì', () => {
  const m = mayApLuc();
  const hong = () => {
    throw new Error('statfs hỏng');
  };
  assert.equal(donKhiOThap({ now: NOW, data: m.data, home: m.home, oTrong: hong }), null);
  assert.equal(fs.existsSync(path.join(m.ngoai, 'f_1')), true);
});

test('donKhiOThap: mọi Trang đang mở Chrome → chưa dọn được, không tính là một lần dọn', () => {
  const m = mayApLuc();
  assert.equal(donKhiOThap({ now: NOW, data: m.data, home: m.home, oTrong: () => 3 * GB, dangMo: () => true }), null);
  assert.equal(fs.existsSync(path.join(m.ngoai, 'f_1')), true);
  assert.equal(donKhiOThap({ now: new Date(NOW.getTime() + 60_000), data: m.data, home: m.home, oTrong: () => 3 * GB }).byte, 50 * 2 ** 20);
});

// ---- Đồ mồ côi: tệp tạm dở dang, thư mục tạm xkfb-* ----
const { donTamDo, donTamHeThong } = await import('../src/lib/don-rac.mjs');
const gioTruoc = (gio) => new Date(NOW - gio * 3600_000);

function taoCu(goc, rel, gio, noiDung = 'x') {
  const p = path.join(goc, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, noiDung);
  fs.utimesSync(p, gioTruoc(gio), gioTruoc(gio));
  return p;
}

test('donTamDo: xoá *.tmp / *.tam cũ hơn 1 giờ ở gốc dữ liệu và thư mục con, không vào ho-so', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-donrac-tamdo-'));
  const cu1 = taoCu(d, 'config.json.tmp', 2);
  const cu2 = taoCu(d, 'nhip/x.tam', 2);
  const moi = taoCu(d, 'lich-nhip.json.tam', 10 / 60);
  const hoSo = taoCu(d, 'ho-so/fb-a/x.tmp', 2);
  const khac = taoCu(d, 'config.json', 2);
  assert.equal(donTamDo({ data: d, now: NOW }), 2);
  assert.deepEqual([cu1, cu2, moi, hoSo, khac].map((p) => fs.existsSync(p)), [false, false, true, true, true]);
  assert.equal(donTamDo({ data: path.join(d, 'khong-co'), now: NOW }), 0);
});

test('donTamHeThong: xoá mục xkfb-* cũ hơn 24 giờ trong thư mục tạm, không đụng mục khác', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-donrac-tmp-'));
  taoCu(tmp, 'xkfb-cu/a.bin', 25, 'x'.repeat(1000));
  fs.utimesSync(path.join(tmp, 'xkfb-cu'), gioTruoc(25), gioTruoc(25));
  taoCu(tmp, 'xkfb-cu.zip', 25, 'x'.repeat(500));
  taoCu(tmp, 'xkfb-moi/a.bin', 1);
  fs.utimesSync(path.join(tmp, 'xkfb-moi'), gioTruoc(1), gioTruoc(1));
  taoCu(tmp, 'khac-cu/a.bin', 25);
  fs.utimesSync(path.join(tmp, 'khac-cu'), gioTruoc(25), gioTruoc(25));
  assert.deepEqual(donTamHeThong({ tmp, now: NOW }), { n: 2, byte: 1500 });
  assert.deepEqual(fs.readdirSync(tmp).sort(), ['khac-cu', 'xkfb-moi']);
  assert.deepEqual(donTamHeThong({ tmp: path.join(tmp, 'khong-co'), now: NOW }), { n: 0, byte: 0 });
});
