// Dọn rác: cắt nhật ký / sổ ghi theo ngày, xoá tệp tạm cũ, cắt log dịch vụ; không đụng cấu hình / hồ sơ.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-donrac-'));
process.env.XKFB_DATA = DATA;
const { locNhatKy, locSoGhi, catDuoi, catTep, donRac, donRacMoiNgay, GIU } = await import('../src/lib/don-rac.mjs');

// HOME và thư mục tạm giả: các test dọn trong thư mục dữ liệu chung không được đụng ~/Library/Caches hay $TMPDIR thật.
const GIA = { home: fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-donrac-home-')), tmp: fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-donrac-tmpgia-')) };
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

  const kq = donRac({ now: NOW, ...GIA });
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
  assert.ok(donRacMoiNgay({ now: NOW, ...GIA }));
  assert.equal(donRacMoiNgay({ now: new Date(+NOW + 3600_000), ...GIA }), null);
  assert.ok(donRacMoiNgay({ now: new Date(+NOW + 25 * 3600_000), ...GIA }));
  assert.match(fs.readFileSync(path.join(DATA, 'chay.log'), 'utf8'), /\[don-rac\]/);
});

test('donRac: log dịch vụ cắt tại chỗ — tiến trình đang giữ tệp (launchd) ghi tiếp vẫn vào đúng tệp', () => {
  const f = tao('lich-out.log', 'x'.repeat(50) + '\n' + 'cũ\n'.repeat(600_000));
  const fd = fs.openSync(f, 'a');
  donRac({ now: NOW, ...GIA });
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
  donRac({ now: NOW, ...GIA });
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

test('O_DIA: ổ hẹp dưới 10 GB, ổ thấp dưới 5 GB, báo dưới 2 GB, dọn tối đa mỗi giờ một lần', () => {
  assert.deepEqual(O_DIA, { hepByte: 10 * GB, thapByte: 5 * GB, baoByte: 2 * GB, moiGio: 1 });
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

/** Cấu hình 6 Trang: bình thường 50 MB mỗi kho, ổ hẹp 25 MB mỗi kho. */
const sauTrang = (m) => fs.writeFileSync(path.join(m.data, 'config.json'), JSON.stringify({ trang: ['fb-a', 'b', 'c', 'd', 'e', 'f'].map((ma) => ({ ma })) }));

test('donKhiOThap: ổ hẹp (5–10 GB) → tỉa cache theo ngân sách một nửa, mỗi giờ một lần; tụt tiếp dưới 5 GB thì vẫn xoá sạch ngay', () => {
  const m = mayApLuc();
  sauTrang(m);
  fs.writeFileSync(path.join(m.ngoai, 'f_moi'), 'x'); // tệp nhỏ mới dùng
  const cu = new Date(Date.now() - 3600_000);
  fs.utimesSync(path.join(m.ngoai, 'f_1'), cu, cu);
  const luc = new Date();
  const sau = (phut) => new Date(+luc + phut * 60_000);
  const goi = (now, gb) => donKhiOThap({ now, data: m.data, home: m.home, oTrong: () => gb * GB });
  assert.equal(goi(luc, 12), null);
  assert.equal(fs.existsSync(path.join(m.ngoai, 'f_1')), true);
  const kq = goi(luc, 8);
  assert.deepEqual([kq.byte, kq.canBao], [50 * 2 ** 20, false]);
  assert.deepEqual(fs.readdirSync(m.ngoai), ['f_moi']);
  m.nap();
  assert.equal(goi(sau(30), 8), null);
  assert.equal(fs.existsSync(path.join(m.ngoai, 'f_1')), true);
  assert.ok(goi(sau(31), 4).byte >= 50 * 2 ** 20);
  assert.equal(fs.existsSync(m.ngoai), false);
});

test('nganSachHienTai: theo số Trang và ổ trống; không đọc được cấu hình → đếm hồ sơ; không đo được ổ → coi như đủ', async () => {
  const { nganSachHienTai } = await import('../src/lib/don-rac.mjs');
  const m = mayApLuc();
  sauTrang(m);
  const mb = (o) => nganSachHienTai({ data: m.data, ...o }) / 2 ** 20;
  assert.equal(mb({ oTrong: () => 20 * GB }), 100);
  assert.equal(mb({ oTrong: () => 8 * GB }), 50);
  assert.equal(mb({ oTrong: () => { throw new Error('hỏng'); } }), 100);
  fs.rmSync(path.join(m.data, 'config.json'));
  assert.equal(mb({ oTrong: () => 20 * GB }), 150);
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

// ---- donRac gom mọi loại rác, báo cáo theo loại ----
test('donRac: dọn cả cache Chrome, tệp ghi dở, thư mục tạm hệ thống; báo cáo theo loại; báo hồ sơ của Trang đã gỡ', () => {
  const m = mayApLuc();
  fs.truncateSync(path.join(m.ngoai, 'f_1'), 400 * 2 ** 20); // vượt trần của Trang
  taoCu(m.data, 'ho-so/fb-cu/Default/Cookies', 2, 'c'.repeat(2 ** 20));
  const tamDo = taoCu(m.data, 'config.json.tmp', 2);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-donrac-tmp2-'));
  taoCu(tmp, 'xkfb-cu/a.bin', 25, 'x'.repeat(2 ** 20));
  fs.utimesSync(path.join(tmp, 'xkfb-cu'), gioTruoc(25), gioTruoc(25));

  const kq = donRac({ now: NOW, data: m.data, home: m.home, tmp });

  assert.equal(fs.existsSync(path.join(m.ngoai, 'f_1')), false, 'cache vượt ngân sách bị xoá');
  assert.equal(fs.existsSync(tamDo), false, 'tệp ghi dở bị xoá');
  assert.equal(fs.existsSync(path.join(tmp, 'xkfb-cu')), false, 'thư mục tạm cũ bị xoá');
  assert.equal(fs.readFileSync(path.join(m.data, 'ho-so', 'fb-a', 'Default', 'Cookies'), 'utf8'), 'cookie');
  assert.equal(fs.existsSync(path.join(m.data, 'ho-so', 'fb-cu', 'Default', 'Cookies')), true, 'hồ sơ của Trang đã gỡ chỉ báo, không xoá');
  assert.equal(kq.tomTat.length, 3);
  assert.match(kq.tomTat[0], /^Nhật ký và tệp tạm: \d+[.,]\d MB → \d+[.,]\d MB$/);
  assert.match(kq.tomTat[1], /^Cache Chrome: 400[.,]0 MB → 0[.,]0 MB$/);
  assert.match(kq.tomTat[2], /^Thư mục tạm hệ thống: 1[.,]0 MB → 0[.,]0 MB$/);
  assert.deepEqual(kq.canhBao, ['Hồ sơ của Trang đã gỡ: fb-cu (1 MB) — xoá tay nếu không dùng nữa']);
  assert.ok(kq.truoc - kq.sau >= 401 * 2 ** 20);
  assert.match(kq.chiTiet.join('\n'), /cache Chrome fb-a: xoá 400 MB/);
});

test('donRac: Trang đang mở Chrome → cache của nó còn nguyên', () => {
  const m = mayApLuc();
  fs.truncateSync(path.join(m.ngoai, 'f_1'), 400 * 2 ** 20);
  const kq = donRac({ now: NOW, data: m.data, home: m.home, tmp: path.join(m.home, 'tmp-khong-co'), dangMo: () => true });
  assert.equal(fs.existsSync(path.join(m.ngoai, 'f_1')), true);
  assert.match(kq.tomTat[1], /^Cache Chrome: 400[.,]0 MB → 400[.,]0 MB$/);
  assert.deepEqual(kq.canhBao, []);
});

test('ghiKetQua: dòng nhật ký có cả cảnh báo', async () => {
  const { ghiKetQua } = await import('../src/lib/don-rac.mjs');
  ghiKetQua({ truoc: 3 * 2 ** 20, sau: 2 ** 20, chiTiet: ['a'], tomTat: [], canhBao: ['Hồ sơ của Trang đã gỡ: fb-zz (5 MB) — xoá tay nếu không dùng nữa'] }, 'dọn thử');
  const dong = fs.readFileSync(path.join(DATA, 'chay.log'), 'utf8').trim().split('\n').at(-1);
  assert.match(dong, /\[don-rac\] dọn thử: 3\.0 MB → 1\.0 MB \(a\) \| Hồ sơ của Trang đã gỡ: fb-zz/);
  ghiKetQua({ truoc: 3 * 2 ** 20, sau: 2 ** 20, chiTiet: ['a'], tomTat: ['Cache Chrome: 2.0 MB → 0.0 MB', 'Thư mục tạm hệ thống: 1.0 MB → 1.0 MB'], canhBao: [] }, 'dọn thử');
  const dong2 = fs.readFileSync(path.join(DATA, 'chay.log'), 'utf8').trim().split('\n').at(-1);
  assert.match(dong2, /\[don-rac\] dọn thử: 3\.0 MB → 1\.0 MB — Cache Chrome: 2\.0 MB → 0\.0 MB; Thư mục tạm hệ thống: 1\.0 MB → 1\.0 MB \(a\)$/);
});

test('donKhiOThap: ổ thấp nhưng không còn cache để xoá → không ghi dòng nhật ký (tránh lặp mỗi giờ)', () => {
  const m = mayApLuc();
  fs.rmSync(m.ngoai, { recursive: true });
  const dem = () => (fs.readFileSync(path.join(DATA, 'chay.log'), 'utf8').match(/ổ thấp/g) || []).length;
  const truoc = dem();
  const kq = donKhiOThap({ now: NOW, data: m.data, home: m.home, oTrong: () => 3 * GB });
  assert.deepEqual([kq.byte, kq.canBao], [0, false]);
  assert.equal(dem(), truoc);
  m.nap();
  donKhiOThap({ now: new Date(+NOW + 2 * 3600_000), data: m.data, home: m.home, oTrong: () => 3 * GB });
  assert.equal(dem(), truoc + 1);
});

// ---- donDep: việc dọn của một vòng lịch ----
const { donDep } = await import('../src/lib/don-rac.mjs');

test('donDep: dọn hằng ngày + ổ thấp (báo Zalo khi vẫn dưới 2 GB) + Chrome mồ côi mỗi 10 phút', async () => {
  const goi = [], zalo = [];
  const nho = {};
  const cfg = { ten: 'cfg' };
  const phan = {
    docCfg: () => cfg,
    moiNgay: (o) => goi.push(['moiNgay', +o.now]),
    oThap: (o) => (goi.push(['oThap', +o.now]), { truoc: GB, sau: 1.26 * GB, byte: 5, canBao: true }),
    chrome: async () => (goi.push(['chrome']), [{ pid: 77, ma: 'fb-a' }]),
    bao: async (...a) => zalo.push(a),
    nho,
  };
  await donDep({ now: NOW, ...phan });
  assert.deepEqual(goi, [['moiNgay', +NOW], ['oThap', +NOW], ['chrome']]);
  assert.deepEqual(zalo, [[cfg, 'Ổ đĩa chỉ còn 1.3 GB sau khi đã dọn cache của Xây Kênh Facebook — cần dọn máy.', { muc: 'warn', khoa: 'xkfb-o-day' }]]);
  assert.match(fs.readFileSync(path.join(DATA, 'chay.log'), 'utf8'), /\[don-rac\] dừng Chrome mồ côi fb-a \(pid 77\)/);

  await donDep({ now: new Date(+NOW + 9 * 60_000), ...phan, oThap: () => null });
  assert.equal(goi.filter((x) => x[0] === 'chrome').length, 1, 'chưa đủ 10 phút thì chưa kiểm lại Chrome');
  assert.equal(zalo.length, 1, 'ổ đủ chỗ thì không báo');
  await donDep({ now: new Date(+NOW + 10 * 60_000), ...phan, oThap: () => ({ canBao: false, sau: 3 * GB }) });
  assert.equal(goi.filter((x) => x[0] === 'chrome').length, 2);
  assert.equal(zalo.length, 1);
});

test('donDep: một phần lỗi không ném ra vòng lịch và không chặn phần còn lại; cấu hình hỏng vẫn báo', async () => {
  const hong = () => {
    throw new Error('hỏng');
  };
  const goi = [];
  await donDep({ now: NOW, moiNgay: hong, oThap: hong, chrome: async () => (goi.push('chrome'), []), bao: hong, docCfg: hong, nho: {} });
  assert.deepEqual(goi, ['chrome']);
  const zalo = [];
  await donDep({ now: NOW, moiNgay: () => goi.push('moiNgay'), oThap: () => ({ canBao: true, sau: GB }), chrome: hong, bao: async (...a) => zalo.push(a), docCfg: hong, nho: {} });
  assert.deepEqual(goi, ['chrome', 'moiNgay']);
  assert.equal(zalo[0][0], undefined);
  assert.match(zalo[0][1], /^Ổ đĩa chỉ còn 1\.0 GB/);
});

// ---- Sửa sau rà soát: tệp mốc không ghi được (ổ đầy) ----
test('donKhiOThap: không ghi được tệp mốc → vẫn trả kết quả để báo, vẫn giãn một giờ', () => {
  const m = mayApLuc();
  fs.mkdirSync(path.join(m.data, '.don-rac.json')); // thư mục chắn chỗ → mọi lần ghi tệp mốc đều lỗi
  const o = { data: m.data, home: m.home, oTrong: () => GB };
  assert.equal(donKhiOThap({ now: NOW, ...o }).canBao, true);
  m.nap();
  assert.equal(donKhiOThap({ now: new Date(+NOW + 30 * 60_000), ...o }), null);
  assert.equal(fs.existsSync(path.join(m.ngoai, 'f_1')), true, 'chưa đủ một giờ thì chưa xoá lại');
  assert.ok(donKhiOThap({ now: new Date(+NOW + 61 * 60_000), ...o }));
  assert.deepEqual(fs.readdirSync(m.data).filter((t) => t.endsWith('.tmp')), [], 'không để lại tệp ghi dở');
});

test('donRacMoiNgay: không ghi được tệp mốc → vẫn dọn, không lặp lại mỗi vòng; ghi lại được thì thôi nhớ tạm', () => {
  const f = path.join(DATA, '.don-rac.json');
  fs.rmSync(f, { recursive: true, force: true });
  fs.mkdirSync(f);
  const t = new Date(+NOW + 100 * 86_400_000);
  try {
    assert.ok(donRacMoiNgay({ now: t, ...GIA }));
    assert.equal(donRacMoiNgay({ now: new Date(+t + 60_000), ...GIA }), null);
  } finally {
    fs.rmSync(f, { recursive: true, force: true });
  }
  assert.ok(donRacMoiNgay({ now: new Date(+t + 25 * 3600_000), ...GIA }));
  assert.equal(JSON.parse(fs.readFileSync(f, 'utf8')).luc, new Date(+t + 25 * 3600_000).toISOString());
});
