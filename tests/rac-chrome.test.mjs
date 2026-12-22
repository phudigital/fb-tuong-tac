// rac-chrome: biết Chrome để cache ở đâu (trong hồ sơ và dưới ~/Library/Caches), biết hồ sơ nào đang mở.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'xkfb-rac-'));
process.env.XKFB_DATA = path.join(TMP, 'mac-dinh');
after(() => fs.rmSync(TMP, { recursive: true, force: true }));
const { CACHE, nganSachTrang, dungLuong, chromeDangMo, gocCacheNgoai, noiCache } = await import('../src/lib/rac-chrome.mjs');

let stt = 0;
/** Một "máy" giả: HOME riêng, dữ liệu nằm trong Application Support như bản cài thật. */
function may() {
  const home = path.join(TMP, `nha-${++stt}`);
  const data = path.join(home, 'Library', 'Application Support', 'XK');
  fs.mkdirSync(data, { recursive: true });
  return { home, data, ngoai: path.join(fs.realpathSync(home), 'Library', 'Caches', 'XK') };
}

test('nganSachTrang: chia 600 MB cho mọi Trang, mỗi Trang 50–150 MB; ổ hẹp thì còn một nửa', () => {
  const MB = 2 ** 20;
  assert.equal(CACHE.tongByte, 600 * MB);
  assert.deepEqual([1, 4, 6, 10, 40].map((n) => nganSachTrang(n) / MB), [150, 150, 100, 60, 50]);
  assert.deepEqual([1, 3, 6].map((n) => nganSachTrang(n, { hep: true }) / MB), [150, 100, 50]);
  assert.equal(nganSachTrang(0) / MB, 150);
});

test('dungLuong: cộng byte mọi tệp trong thư mục; không có thì 0', () => {
  const d = path.join(TMP, 'dl');
  fs.mkdirSync(path.join(d, 'con'), { recursive: true });
  fs.writeFileSync(path.join(d, 'a'), Buffer.alloc(4096));
  fs.writeFileSync(path.join(d, 'con', 'b'), Buffer.alloc(8192));
  assert.equal(dungLuong(d), 12288);
  assert.equal(dungLuong(path.join(TMP, 'khong-co')), 0);
});

test('gocCacheNgoai: dữ liệu trong Application Support → thư mục cùng tên dưới Library/Caches', () => {
  const m = may();
  assert.equal(gocCacheNgoai({ data: m.data, home: m.home }), m.ngoai);
});

test('gocCacheNgoai: dữ liệu ở chỗ khác → null', () => {
  const m = may();
  const khac = path.join(TMP, 'du-lieu-khac');
  fs.mkdirSync(khac, { recursive: true });
  assert.equal(gocCacheNgoai({ data: khac, home: m.home }), null);
});

test('gocCacheNgoai: dữ liệu là symlink trỏ vào Application Support → vẫn ra đúng chỗ', () => {
  const m = may();
  const lk = path.join(TMP, `lk-${stt}`);
  fs.symlinkSync(m.data, lk);
  assert.equal(gocCacheNgoai({ data: lk, home: m.home }), m.ngoai);
});

test('noiCache: 2 thư mục trong hồ sơ + 2 thư mục dưới Library/Caches', () => {
  const m = may();
  assert.deepEqual(noiCache('fb-a', { data: m.data, home: m.home }), [
    path.join(m.data, 'ho-so', 'fb-a', 'Default', 'Cache'),
    path.join(m.data, 'ho-so', 'fb-a', 'Default', 'Code Cache'),
    path.join(m.ngoai, 'ho-so', 'fb-a', 'Default', 'Cache'),
    path.join(m.ngoai, 'ho-so', 'fb-a', 'Default', 'Code Cache'),
  ]);
});

test('noiCache: dữ liệu ngoài Application Support → chỉ 2 thư mục trong hồ sơ', () => {
  const m = may();
  const khac = path.join(TMP, 'du-lieu-khac-2');
  fs.mkdirSync(khac, { recursive: true });
  assert.equal(noiCache('fb-a', { data: khac, home: m.home }).length, 2);
});

function hoSoCoKhoa(dich) {
  const d = path.join(TMP, `hs-${++stt}`);
  fs.mkdirSync(d, { recursive: true });
  if (dich) fs.symlinkSync(dich, path.join(d, 'SingletonLock'));
  return d;
}

test('chromeDangMo: không có SingletonLock → false', () => {
  assert.equal(chromeDangMo(hoSoCoKhoa(null)), false);
});

test('chromeDangMo: khoá trỏ tới tiến trình còn sống → true', () => {
  assert.equal(chromeDangMo(hoSoCoKhoa(`may-${process.pid}`)), true);
});

test('chromeDangMo: khoá sót của tiến trình đã chết → false', () => {
  assert.equal(chromeDangMo(hoSoCoKhoa('may-2147483646')), false);
});

test('chromeDangMo: khoá không đọc ra pid → coi như đang mở', () => {
  assert.equal(chromeDangMo(hoSoCoKhoa('khong-co-so')), true);
});

test('chromeDangMo: tên máy có gạch nối vẫn đọc đúng pid ở cuối', () => {
  assert.equal(chromeDangMo(hoSoCoKhoa(`MacBook-Pro-cua-Phu.local-${process.pid}`)), true);
  assert.equal(chromeDangMo(hoSoCoKhoa('MacBook-Pro-cua-Phu.local-2147483646')), false);
});

// ---- Dọn cache web ----
const { donCacheWeb, kichThuocCacheWeb, hoSoMoCoi } = await import('../src/lib/rac-chrome.mjs');
const MB = 2 ** 20;

/** Tệp thưa: báo kích thước lớn nhưng không tốn ổ thật. */
function thua(p, mb) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, '');
  fs.truncateSync(p, mb * MB);
  return p;
}

/** Một Trang có hồ sơ (cookie + cache nhỏ trong hồ sơ) và cache web ngoài hồ sơ. */
function trang(m, ma, { cacheMB = 400, codeMB = 100 } = {}) {
  const hs = path.join(m.data, 'ho-so', ma);
  thua(path.join(hs, 'Default', 'Cookies'), 1);
  thua(path.join(hs, 'Default', 'Cache', 'trong'), 1);
  const ng = path.join(m.ngoai, 'ho-so', ma);
  thua(path.join(ng, 'Default', 'Cache', 'Cache_Data', 'f_1'), cacheMB);
  thua(path.join(ng, 'Default', 'Code Cache', 'js', 'a'), codeMB);
  return { hs, ng };
}
const co = (...p) => fs.existsSync(path.join(...p));

/** Tệp cache dùng lần cuối cách đây `ngay` ngày. */
function cu(p, mb, ngay) {
  thua(p, mb);
  const t = new Date(Date.now() - ngay * 86400_000);
  fs.utimesSync(p, t, t);
  return p;
}

test('donCacheWeb: kho vượt trần → bỏ tệp cũ nhất trước, giữ tệp mới và tệp chỉ mục; kho trong trần thì giữ', () => {
  const m = may();
  const t = trang(m, 'fb-a', { cacheMB: 1, codeMB: 40 });
  const d = path.join(t.ng, 'Default', 'Cache', 'Cache_Data');
  fs.rmSync(path.join(d, 'f_1'));
  cu(path.join(d, 'index'), 1, 2.5);
  cu(path.join(d, 'index-dir', 'the-real-index'), 1, 2.5);
  cu(path.join(d, 'cu-nhat'), 30, 2);
  cu(path.join(d, 'cu-vua'), 20, 1);
  cu(path.join(d, 'moi'), 20, 0);
  // Trần 100 MB mỗi Trang = 50 MB mỗi kho; kho Cache đang 72 MB → bỏ tới khi ≤ 45 MB.
  const kq = donCacheWeb({ data: m.data, home: m.home, dsMa: ['fb-a'], nganSach: 100 * MB });
  assert.deepEqual(fs.readdirSync(d).sort(), ['cu-vua', 'index', 'index-dir', 'moi']);
  assert.equal(co(d, 'index-dir', 'the-real-index'), true);
  assert.equal(co(t.ng, 'Default', 'Code Cache', 'js', 'a'), true);
  assert.equal(co(t.hs, 'Default', 'Cookies'), true);
  assert.equal(kq.byte, 30 * MB);
  assert.match(kq.chiTiet.join('\n'), /fb-a.*30 MB/);
});

test('donCacheWeb: tệp cache quá 3 ngày không dùng bị xoá dù còn trong trần (Trang tạm nghỉ không giữ rác)', () => {
  const m = may();
  const t = trang(m, 'fb-a', { cacheMB: 5, codeMB: 5 });
  const cuRoi = cu(path.join(t.ng, 'Default', 'Cache', 'Cache_Data', 'f_cu'), 7, 3.5);
  const conDung = path.join(t.ng, 'Default', 'Cache', 'Cache_Data', 'f_doc');
  cu(conDung, 2, 3.5);
  fs.utimesSync(conDung, new Date(), new Date(Date.now() - 3.5 * 86400_000)); // ghi lâu rồi nhưng vừa được đọc
  const kq = donCacheWeb({ data: m.data, home: m.home, dsMa: ['fb-a'] });
  assert.equal(co(cuRoi), false);
  assert.equal(co(conDung), true);
  assert.equal(co(t.ng, 'Default', 'Cache', 'Cache_Data', 'f_1'), true);
  assert.equal(kq.byte, 7 * MB);
});

test('donCacheWeb: không đưa ngân sách → tự chia theo số Trang trong cấu hình', () => {
  const m = may();
  const t = trang(m, 'fb-a', { cacheMB: 60, codeMB: 10 });
  const ds = ['fb-a', 'b', 'c', 'd', 'e', 'f']; // 6 Trang → 100 MB mỗi Trang, 50 MB mỗi kho
  donCacheWeb({ data: m.data, home: m.home, dsMa: ['fb-a'] });
  assert.equal(co(t.ng, 'Default', 'Cache', 'Cache_Data', 'f_1'), true);
  donCacheWeb({ data: m.data, home: m.home, dsMa: ds });
  assert.equal(co(t.ng, 'Default', 'Cache', 'Cache_Data', 'f_1'), false);
});

test('donCacheWeb: sach → xoá mọi cache web, giữ cookie', () => {
  const m = may();
  const t = trang(m, 'fb-a');
  const kq = donCacheWeb({ data: m.data, home: m.home, dsMa: ['fb-a'], sach: true });
  assert.equal(co(t.ng, 'Default', 'Cache'), false);
  assert.equal(co(t.ng, 'Default', 'Code Cache'), false);
  assert.equal(co(t.hs, 'Default', 'Cache'), false);
  assert.equal(co(t.hs, 'Default', 'Cookies'), true);
  assert.equal(kq.byte, 501 * MB);
});

test('donCacheWeb: Trang đang mở Chrome thì không đụng, kể cả khi sach', () => {
  const m = may();
  const t = trang(m, 'fb-a');
  const kq = donCacheWeb({ data: m.data, home: m.home, dsMa: ['fb-a'], sach: true, dangMo: () => true });
  assert.equal(co(t.ng, 'Default', 'Cache', 'Cache_Data', 'f_1'), true);
  assert.equal(co(t.hs, 'Default', 'Cache', 'trong'), true);
  assert.deepEqual({ byte: kq.byte, boQua: kq.boQua }, { byte: 0, boQua: 1 });
});

test('donCacheWeb: cache của Trang đã gỡ khỏi cấu hình bị xoá, hồ sơ (đăng nhập) của nó thì giữ', () => {
  const m = may();
  trang(m, 'fb-a', { cacheMB: 10, codeMB: 10 });
  const cu = trang(m, 'fb-cu', { cacheMB: 10, codeMB: 10 });
  const kq = donCacheWeb({ data: m.data, home: m.home, dsMa: ['fb-a'] });
  assert.equal(co(cu.ng), false);
  assert.equal(co(cu.hs, 'Default', 'Cookies'), true);
  assert.equal(co(cu.hs, 'Default', 'Cache', 'trong'), true);
  assert.equal(kq.byte, 20 * MB);
  assert.match(kq.chiTiet.join('\n'), /đã gỡ.*fb-cu/);
});

test('donCacheWeb: không biết danh sách Trang (cấu hình hỏng / trống) → không coi Trang nào là đã gỡ', () => {
  for (const dsMa of [null, []]) {
    const m = may();
    const cu = trang(m, 'fb-cu', { cacheMB: 10, codeMB: 10 });
    const kq = donCacheWeb({ data: m.data, home: m.home, dsMa });
    assert.equal(co(cu.ng, 'Default', 'Cache', 'Cache_Data', 'f_1'), true);
    assert.equal(kq.byte, 0);
  }
});

test('donCacheWeb: Trang đã gỡ nhưng Chrome đang mở hồ sơ đó → không đụng', () => {
  const m = may();
  const cu = trang(m, 'fb-cu', { cacheMB: 10, codeMB: 10 });
  donCacheWeb({ data: m.data, home: m.home, dsMa: ['fb-a'], dangMo: () => true });
  assert.equal(co(cu.ng, 'Default', 'Cache', 'Cache_Data', 'f_1'), true);
});

test('donCacheWeb: chưa có hồ sơ / cache nào → không lỗi', () => {
  const m = may();
  assert.deepEqual(donCacheWeb({ data: m.data, home: m.home, dsMa: ['fb-a'] }), { byte: 0, chiTiet: [], boQua: 0 });
});

test('kichThuocCacheWeb: cộng cache trong hồ sơ và ngoài hồ sơ, không tính cookie', () => {
  const m = may();
  trang(m, 'fb-a', { cacheMB: 30, codeMB: 20 });
  assert.equal(kichThuocCacheWeb({ data: m.data, home: m.home }), 51 * MB);
});

test('hoSoMoCoi: hồ sơ không còn trong cấu hình → báo kèm dung lượng; không biết cấu hình → rỗng', () => {
  const m = may();
  trang(m, 'fb-a');
  trang(m, 'fb-cu');
  assert.deepEqual(hoSoMoCoi({ data: m.data, dsMa: ['fb-a'] }), [{ ma: 'fb-cu', byte: 2 * MB }]);
  assert.deepEqual(hoSoMoCoi({ data: m.data, dsMa: null }), []);
  assert.deepEqual(hoSoMoCoi({ data: m.data, dsMa: [] }), []);
});

// ---- Chrome mất cha ----
const { timChromeMoCoi, donChromeMoCoi } = await import('../src/lib/rac-chrome.mjs');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const HELPER = '/Applications/Google Chrome.app/Contents/Frameworks/Google Chrome Framework.framework/Helpers/Google Chrome Helper (Renderer).app/Contents/MacOS/Google Chrome Helper (Renderer)';
const DL = '/Users/x/Library/Application Support/Xay Kenh Facebook';
const dong = (pid, ppid, lenh) => `${String(pid).padStart(5)} ${String(ppid).padStart(5)} ${lenh}`;

test('timChromeMoCoi: chỉ nhận Chrome chính, dùng hồ sơ của ta, đã mất tiến trình cha', () => {
  const ps = [
    dong(101, 1, `${CHROME} --disable-breakpad --user-data-dir=${DL}/ho-so/fb-a --remote-debugging-pipe about:blank`),
    dong(102, 4321, `${CHROME} --user-data-dir=${DL}/ho-so/fb-b --remote-debugging-pipe about:blank`),
    dong(103, 1, `${HELPER} --type=renderer --user-data-dir=${DL}/ho-so/fb-a --lang=vi`),
    dong(104, 1, `${CHROME} --user-data-dir=/Users/x/Library/Application Support/Google/Chrome`),
    dong(105, 1, `${CHROME} --user-data-dir=${DL}-khac/ho-so/fb-a`),
    dong(106, 1, `${CHROME} --user-data-dir=${DL}/ho-so/fb-c`),
    dong(107, 1, `/usr/bin/grep --user-data-dir=${DL}/ho-so/../../x`),
    'dòng rác không có số',
    '',
  ].join('\n');
  assert.deepEqual(timChromeMoCoi(ps, { data: DL }), [
    { pid: 101, ma: 'fb-a' },
    { pid: 106, ma: 'fb-c' },
  ]);
});

test('timChromeMoCoi: dữ liệu là symlink → nhận cả đường dẫn thật', () => {
  const m = may();
  const lk = path.join(TMP, `lk-chrome-${stt}`);
  fs.symlinkSync(m.data, lk);
  const that = fs.realpathSync(m.data);
  const ps = dong(201, 1, `${CHROME} --user-data-dir=${that}/ho-so/fb-a --remote-debugging-pipe`);
  assert.deepEqual(timChromeMoCoi(ps, { data: lk }), [{ pid: 201, ma: 'fb-a' }]);
});

const HAI_MO_COI = [
  dong(301, 1, `${CHROME} --user-data-dir=${DL}/ho-so/fb-a --remote-debugging-pipe`),
  dong(302, 1, `${CHROME} --user-data-dir=${DL}/ho-so/fb-b --remote-debugging-pipe`),
].join('\n');

test('donChromeMoCoi: dừng đúng pid mồ côi; Trang đang có lượt chạy thì bỏ qua; còn lì thì SIGKILL', async () => {
  const goi = [];
  const kq = await donChromeMoCoi({
    data: DL,
    ps: () => HAI_MO_COI,
    giet: (pid, tinHieu) => goi.push([pid, tinHieu]),
    dangChay: (ma) => (ma === 'fb-b' ? { pid: 1 } : null),
    cho: 1,
  });
  assert.deepEqual(kq, [{ pid: 301, ma: 'fb-a' }]);
  assert.deepEqual(goi, [[301, 'SIGTERM'], [301, 'SIGKILL']]);
});

test('donChromeMoCoi: SIGTERM xong Chrome đã thoát → không SIGKILL', async () => {
  const goi = [];
  let lan = 0;
  await donChromeMoCoi({ data: DL, ps: () => (lan++ ? '' : HAI_MO_COI), giet: (pid, t) => goi.push([pid, t]), dangChay: () => null, cho: 1 });
  assert.deepEqual(goi, [[301, 'SIGTERM'], [302, 'SIGTERM']]);
});

test('donChromeMoCoi: không có Chrome mồ côi → không chờ, không dừng gì', async () => {
  const goi = [];
  const kq = await donChromeMoCoi({ data: DL, ps: () => dong(1, 0, '/sbin/launchd'), giet: (...a) => goi.push(a), dangChay: () => null, cho: 60_000 });
  assert.deepEqual([kq, goi], [[], []]);
});

test('donChromeMoCoi: ps lỗi hoặc dừng tiến trình lỗi → không ném lỗi', async () => {
  const hong = () => {
    throw new Error('hỏng');
  };
  assert.deepEqual(await donChromeMoCoi({ data: DL, ps: hong, giet: hong, dangChay: () => null, cho: 1 }), []);
  assert.equal((await donChromeMoCoi({ data: DL, ps: () => HAI_MO_COI, giet: hong, dangChay: () => null, cho: 1 })).length, 2);
});

// ---- Sửa sau rà soát ----
test('Library/Caches/<app> trỏ ngược vào thư mục dữ liệu → không coi là chỗ cache ngoài, hồ sơ của Trang đã gỡ còn nguyên', async () => {
  const { donCacheWeb } = await import('../src/lib/rac-chrome.mjs');
  const m = may();
  fs.mkdirSync(path.join(m.data, 'ho-so', 'fb-cu', 'Default'), { recursive: true });
  fs.writeFileSync(path.join(m.data, 'ho-so', 'fb-cu', 'Default', 'Cookies'), 'cookie');
  fs.mkdirSync(path.join(m.data, 'ho-so', 'fb-a', 'Default'), { recursive: true });
  fs.mkdirSync(path.dirname(m.ngoai), { recursive: true });
  fs.symlinkSync(m.data, m.ngoai);
  assert.equal(gocCacheNgoai({ data: m.data, home: m.home }), null);
  donCacheWeb({ data: m.data, home: m.home, dsMa: ['fb-a'], sach: true, dangMo: () => false });
  assert.equal(fs.readFileSync(path.join(m.data, 'ho-so', 'fb-cu', 'Default', 'Cookies'), 'utf8'), 'cookie');
});
