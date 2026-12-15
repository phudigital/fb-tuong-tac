// Lấy đăng nhập Facebook từ Firefox: tìm hồ sơ, đọc cookie (đúng ngăn chứa), đổi sang dạng Playwright,
// so địa chỉ /me với link Trang, quyết định tự lấy lại khi lượt chạy hết phiên.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-ff-'));
process.env.XKFB_DATA = path.join(TMP, 'data');
after(() => fs.rmSync(TMP, { recursive: true, force: true }));
const ff = await import('../src/lib/firefox.mjs');

// ---- Firefox giả ----
const GOC = path.join(TMP, 'Firefox');
const HO_SO = path.join(GOC, 'Profiles', 'abc.default-release');
fs.mkdirSync(HO_SO, { recursive: true });
fs.mkdirSync(path.join(GOC, 'Profiles', 'xyz.test'), { recursive: true });
fs.writeFileSync(
  path.join(GOC, 'profiles.ini'),
  `[Profile1]\nName=test\nIsRelative=1\nPath=Profiles/xyz.test\n\n[Profile0]\nName=default-release\nIsRelative=1\nPath=Profiles/abc.default-release\nDefault=1\n\n[Install123]\nDefault=Profiles/abc.default-release\nLocked=1\n`,
);
fs.writeFileSync(
  path.join(HO_SO, 'containers.json'),
  JSON.stringify({ identities: [{ userContextId: 1, public: true, l10nId: 'user-context-personal' }, { userContextId: 7, public: true, name: 'Công việc' }] }),
);
const NAM = Date.now() + 365 * 864e5;
const db = new DatabaseSync(path.join(HO_SO, 'cookies.sqlite'));
db.exec('create table moz_cookies (id integer primary key, originAttributes text, name text, value text, host text, path text, expiry integer, isSecure integer, isHttpOnly integer, sameSite integer)');
const them = db.prepare('insert into moz_cookies (originAttributes,name,value,host,path,expiry,isSecure,isHttpOnly,sameSite) values (?,?,?,?,?,?,?,?,?)');
for (const [oa, name, value, host, expiry, ss] of [
  ['', 'c_user', '111', '.facebook.com', NAM, 0],
  ['', 'xs', 'XS-MAC-DINH', '.facebook.com', NAM, 0],
  ['', 'i_user', '999', '.facebook.com', NAM, 0],
  ['', 'wd', '1280x860', '.facebook.com', NAM, 1],
  ['', 'locale', 'vi_VN', '.facebook.com', NAM, 256],
  ['', 'cu', 'het-han', '.facebook.com', Date.now() - 1000, 0],
  ['', 'sid', 'google', '.google.com', NAM, 0],
  ['^partitionKey=%28https%2Ccanva.com%29', 'fr', 'phan-vung', '.facebook.com', NAM, 256],
  ['^userContextId=7', 'c_user', '222', '.facebook.com', NAM, 0],
  ['^userContextId=7', 'xs', 'XS-CONG-VIEC', '.facebook.com', NAM, 0],
]) them.run(oa, name, value, host, '/', expiry, 1, name === 'xs' ? 1 : 0, ss);
db.close();

test('timHoSoFirefox: lấy hồ sơ mặc định theo [Install…] trong profiles.ini', () => {
  assert.equal(ff.timHoSoFirefox(GOC), HO_SO);
});

test('timHoSoFirefox: không có Firefox thì trả null', () => {
  assert.equal(ff.timHoSoFirefox(path.join(TMP, 'khong-co')), null);
});

test('maNgan: rỗng / "mặc định" là ngăn mặc định; tên ngăn tra trong containers.json', () => {
  assert.equal(ff.maNgan(HO_SO, ''), '');
  assert.equal(ff.maNgan(HO_SO, 'mặc định'), '');
  assert.equal(ff.maNgan(HO_SO, 'Công việc'), '^userContextId=7');
  assert.equal(ff.maNgan(HO_SO, 'cong viec'), '^userContextId=7'); // không phân biệt hoa thường / dấu
  assert.throws(() => ff.maNgan(HO_SO, 'Không có'), /không thấy ngăn/i);
});

test('docCookieFirefox: chỉ cookie facebook.com của đúng ngăn, bỏ cookie phân vùng', () => {
  const md = ff.docCookieFirefox(HO_SO);
  assert.deepEqual(md.map((c) => c.name).sort(), ['c_user', 'cu', 'i_user', 'locale', 'wd', 'xs']);
  const cv = ff.docCookieFirefox(HO_SO, { ngan: '^userContextId=7' });
  assert.equal(cv.find((c) => c.name === 'xs').value, 'XS-CONG-VIEC');
  assert.equal(cv.length, 2);
});

test('docCookieFirefox: không để lại bản chép tạm', () => {
  const truoc = fs.readdirSync(os.tmpdir()).filter((f) => f.startsWith('xkfb-ffck-')).length;
  ff.docCookieFirefox(HO_SO);
  assert.equal(fs.readdirSync(os.tmpdir()).filter((f) => f.startsWith('xkfb-ffck-')).length, truoc);
});

test('sangPlaywright: bỏ i_user và cookie hết hạn, đổi hạn ms → giây, sameSite đúng', () => {
  const ck = ff.sangPlaywright(ff.docCookieFirefox(HO_SO));
  assert.deepEqual(ck.map((c) => c.name).sort(), ['c_user', 'locale', 'wd', 'xs']);
  const xs = ck.find((c) => c.name === 'xs');
  assert.equal(xs.domain, '.facebook.com');
  assert.equal(xs.httpOnly, true);
  assert.equal(xs.secure, true);
  assert.equal(xs.sameSite, 'None');
  assert.ok(xs.expires > Date.now() / 1000 && xs.expires < Date.now() / 1000 + 400 * 86400);
  assert.equal(ck.find((c) => c.name === 'wd').sameSite, 'Lax');
  assert.equal(ck.find((c) => c.name === 'locale').sameSite, 'Lax');
});

test('coDangNhap: cần cả c_user và xs', () => {
  assert.equal(ff.coDangNhap(ff.docCookieFirefox(HO_SO)), true);
  assert.equal(ff.coDangNhap([{ name: 'c_user', value: '1' }]), false);
});

test('khopTrang: so đường dẫn /me với link Trang (bỏ hoa thường, dấu /, tham số)', () => {
  assert.equal(ff.khopTrang('https://www.facebook.com/gioiviecbep/', 'https://www.facebook.com/GioiViecBep'), true);
  assert.equal(ff.khopTrang('https://www.facebook.com/sooi.digital?ref=x', 'https://facebook.com/sooi.digital/'), true);
  assert.equal(ff.khopTrang('https://www.facebook.com/khac', 'https://www.facebook.com/sooi.digital'), false);
  assert.equal(ff.khopTrang('https://www.facebook.com/profile.php?id=123', 'https://www.facebook.com/profile.php?id=123'), true);
  assert.equal(ff.khopTrang('https://www.facebook.com/profile.php?id=123', 'https://www.facebook.com/profile.php?id=456'), false);
  assert.equal(ff.khopTrang('https://www.facebook.com/login/', 'https://www.facebook.com/login'), false);
});

test('laHetPhien: bị đẩy ra trang đăng nhập là hết phiên; checkpoint / chặn thì không', () => {
  assert.equal(ff.laHetPhien('BI_CHAN URL https://www.facebook.com/login/'), true);
  assert.equal(ff.laHetPhien('BI_CHAN URL https://www.facebook.com/login.php'), true);
  assert.equal(ff.laHetPhien('BI_CHAN URL https://www.facebook.com/checkpoint/123456/'), false);
  assert.equal(ff.laHetPhien('BI_CHAN trang báo: tạm thời bị chặn'), false);
  assert.equal(ff.laHetPhien('SAI_DANH_TINH ô bình luận ghi "X"'), false);
});

test('duocTuLay: tự lấy lại tối đa mỗi 6 giờ một lần cho mỗi Trang, tắt được trong cấu hình', () => {
  const now = Date.parse('2026-12-15T10:00:00Z');
  assert.equal(ff.duocTuLay({}, 'fb-a', {}, now), true);
  assert.equal(ff.duocTuLay({ 'fb-a': now - 5 * 3600e3 }, 'fb-a', {}, now), false);
  assert.equal(ff.duocTuLay({ 'fb-a': now - 7 * 3600e3 }, 'fb-a', {}, now), true);
  assert.equal(ff.duocTuLay({}, 'fb-a', { firefox: { tuLay: false } }, now), false);
});

test('timMaTrangTrongHtml: lấy mã Trang từ HTML trang', () => {
  // Đo trên trang thật: profile_owner.id = mã Trang (i_user); delegate_page_id là mã khác, không dùng.
  assert.equal(ff.timMaTrangTrongHtml('{"delegate_page_id":"555","profile_owner":{"id":"100064","__typename":"User"}}'), '100064');
  assert.equal(ff.timMaTrangTrongHtml('{"additional_profile_id":"100077"}'), '100077');
  assert.equal(ff.timMaTrangTrongHtml('<html>không có</html>'), null);
});

test('tuLayLai: gọi lấy đăng nhập, ghi mốc; lần hai trong 6 giờ thì không thử nữa', async () => {
  const goi = [];
  const lay = async (cfg, t) => { goi.push(t.ma); return { url: 'https://www.facebook.com/x/' }; };
  const now = Date.parse('2026-12-15T10:00:00Z');
  assert.deepEqual(await ff.tuLayLai({}, { ma: 'fb-t1' }, { lay, now }), { daThu: true, ok: true });
  assert.deepEqual(await ff.tuLayLai({}, { ma: 'fb-t1' }, { lay, now: now + 3600e3 }), { daThu: false, ok: false });
  assert.deepEqual(goi, ['fb-t1']);
});

test('tuLayLai: Firefox cũng hết đăng nhập thì trả lý do, không ném lỗi', async () => {
  const lay = async () => { throw new Error('Firefox (ngăn mặc định) chưa đăng nhập Facebook'); };
  const kq = await ff.tuLayLai({}, { ma: 'fb-t2' }, { lay });
  assert.equal(kq.daThu, true);
  assert.equal(kq.ok, false);
  assert.match(kq.loi, /chưa đăng nhập/);
});

test('xuLyHetPhien: lấy lại được thì không tạm dừng Trang', async () => {
  const { dangTamDung } = await import('../src/lib/so-ghi.mjs');
  const kq = await ff.xuLyHetPhien({ zalo: false }, { ma: 'fb-t3', ten: 'T3' }, 'BI_CHAN URL https://www.facebook.com/login/', {
    tuLay: async () => ({ daThu: true, ok: true }),
  });
  assert.equal(kq.ok, true);
  assert.equal(dangTamDung('fb-t3'), null);
});

test('xuLyHetPhien: Firefox cũng hết đăng nhập thì tạm dừng 24 giờ và báo cách xử lý', async () => {
  const { dangTamDung } = await import('../src/lib/so-ghi.mjs');
  const kq = await ff.xuLyHetPhien({ zalo: false }, { ma: 'fb-t4', ten: 'T4' }, 'BI_CHAN URL https://www.facebook.com/login/', {
    tuLay: async () => ({ daThu: true, ok: false, loi: 'Firefox (ngăn mặc định) chưa đăng nhập Facebook' }),
  });
  assert.equal(kq.ok, false);
  assert.match(kq.noiDung, /chưa đăng nhập Facebook/);
  assert.match(kq.noiDung, /Lấy đăng nhập từ Firefox/);
  const d = dangTamDung('fb-t4');
  assert.ok(d && new Date(d.den) - Date.now() > 23 * 3600e3);
});
