// Rác của Chrome: cache web và Chrome bị bỏ lại.
// Hồ sơ Trang nằm trong ~/Library/Application Support/… nên Chrome để cache web (Cache, Code Cache) sang
// ~/Library/Caches/<cùng tên>/ho-so/<ma>/Default/ — ngoài thư mục dữ liệu. Tệp này biết cả hai chỗ.
// Không bao giờ đụng cookie / đăng nhập: chỉ làm việc với đúng các thư mục cache có tên dưới đây.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { DATA, ngu } from './chung.mjs';
import { dangChay as dangChayMacDinh } from './khoa-chay.mjs';

const MB = 2 ** 20;
// Một ngân sách chung chia cho mọi Trang: thêm Trang thì mỗi Trang giữ ít đi, tổng không phình theo số Trang.
export const CACHE = {
  tongByte: 600 * MB, // tổng cache web của mọi Trang
  toiDaTrang: 150 * MB, // ít Trang thì cũng không cần hơn mức này
  toiThieuTrang: 50 * MB, // nhỏ hơn nữa thì lượt nào cũng phải tải lại từ đầu
  khongDungNgay: 3, // tệp cache lâu hơn mức này không ai dùng → bỏ (Facebook đổi mã trang liên tục; Trang tạm nghỉ)
};

/** Byte cache web cho phép mỗi Trang. `hep` (ổ sắp chật) → tổng còn một nửa. */
export function nganSachTrang(soTrang, { hep = false } = {}) {
  const chia = (hep ? CACHE.tongByte / 2 : CACHE.tongByte) / Math.max(1, soTrang);
  return Math.round(Math.min(CACHE.toiDaTrang, Math.max(CACHE.toiThieuTrang, chia)));
}

/** Trần của một kho (`Cache` hoặc `Code Cache`). Chrome áp --disk-cache-size RIÊNG cho từng kho, nên phải chia đôi phần của Trang. */
export const tranKho = (nganSach) => Math.floor(nganSach / CACHE_WEB.length);

const CACHE_WEB = [path.join('Default', 'Cache'), path.join('Default', 'Code Cache')];

/** Byte của một tệp hoặc cả thư mục (không đi theo symlink). Không có → 0. */
export function dungLuong(p) {
  let st;
  try {
    st = fs.lstatSync(p);
  } catch {
    return 0;
  }
  if (!st.isDirectory()) return st.size;
  let tong = 0;
  let ds = [];
  try {
    ds = fs.readdirSync(p);
  } catch {}
  for (const x of ds) tong += dungLuong(path.join(p, x));
  return tong;
}

function conSongMacDinh(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
}

/**
 * Chrome có đang mở hồ sơ này không. Chrome để lại `SingletonLock` (symlink tới "<máy>-<pid>");
 * Chrome chết đột ngột thì khoá còn sót, nên phải xem pid còn sống không.
 * Không đọc ra pid → coi như đang mở (thà bỏ sót một lần dọn còn hơn xoá cache của Chrome đang chạy).
 */
export function chromeDangMo(dirHoSo, { conSong = conSongMacDinh } = {}) {
  let dich;
  try {
    dich = fs.readlinkSync(path.join(dirHoSo, 'SingletonLock'));
  } catch (e) {
    return e.code !== 'ENOENT'; // có khoá nhưng không phải symlink → không rõ, coi như đang mở
  }
  const m = /-(\d+)$/.exec(dich);
  if (!m) return true;
  return conSong(Number(m[1]));
}

/** Đường dẫn thật; phần chưa tồn tại thì giữ nguyên tên (thư mục tạm của macOS là symlink /var → /private/var). */
function duongThat(p) {
  try {
    return fs.realpathSync(p);
  } catch {
    const cha = path.dirname(p);
    return cha === p ? p : path.join(duongThat(cha), path.basename(p));
  }
}

/**
 * Gốc cache mà Chrome dùng ngoài hồ sơ: <home>/Library/Caches/<phần sau Application Support>.
 * Dữ liệu không nằm trong Application Support (vd. ./data khi chạy thử) → null: Chrome để cache ngay trong hồ sơ.
 */
export function gocCacheNgoai({ data = DATA, home = os.homedir() } = {}) {
  const nha = duongThat(home);
  const goc = path.join(nha, 'Library', 'Application Support') + path.sep;
  const that = duongThat(data);
  if (!that.startsWith(goc)) return null;
  const duoi = that.slice(goc.length);
  if (!duoi || duoi.split(path.sep).includes('..')) return null;
  const ngoai = path.join(nha, 'Library', 'Caches', duoi);
  // Chỗ cache ngoài mà trỏ (symlink) vào chính thư mục dữ liệu, hoặc lồng nhau với nó → xoá "cache" có thể thành xoá hồ sơ: coi như không có.
  const ngoaiThat = duongThat(ngoai);
  const long = (cha, con) => con === cha || con.startsWith(cha + path.sep);
  if (long(that, ngoaiThat) || long(ngoaiThat, that)) return null;
  return ngoai;
}

/** Mọi thư mục cache web của một Trang: trong hồ sơ, và phần Chrome để dưới ~/Library/Caches. */
export function noiCache(ma, { data = DATA, home = os.homedir() } = {}) {
  const ds = CACHE_WEB.map((r) => path.join(data, 'ho-so', ma, r));
  const ngoai = gocCacheNgoai({ data, home });
  if (ngoai) ds.push(...CACHE_WEB.map((r) => path.join(ngoai, 'ho-so', ma, r)));
  return ds;
}

const dsThuMuc = (dir) => {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  } catch {
    return [];
  }
};
const mb = (n) => `${Math.round(n / 1048576)} MB`;

/** Xoá một thư mục, trả số byte thật sự bớt được (xoá dở vì lỗi quyền thì chỉ tính phần đã mất). */
function xoa(p) {
  const truoc = dungLuong(p);
  try {
    fs.rmSync(p, { recursive: true, force: true });
  } catch {}
  return truoc - dungLuong(p);
}

/** Mọi tệp cache trong một kho kèm kích thước và lần dùng cuối. Bỏ qua tệp chỉ mục (`index`, `index-dir/`): Chrome tự dựng lại theo tệp còn. */
function dsTepCache(dir) {
  const kq = [];
  let ds = [];
  try {
    ds = fs.readdirSync(dir, { withFileTypes: true });
  } catch {}
  for (const e of ds) {
    if (e.name === 'index' || e.name === 'index-dir') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) kq.push(...dsTepCache(p));
    else if (e.isFile()) {
      try {
        const st = fs.statSync(p);
        kq.push({ p, byte: st.size, luc: Math.max(st.mtimeMs, st.atimeMs) });
      } catch {}
    }
  }
  return kq;
}

/** Tỉa một kho cache: bỏ tệp lần dùng cuối trước `moc`; còn vượt `tran` thì bỏ cũ nhất trước tới khi ≤ 90% trần. Trả byte bớt. */
function tia(dir, { tran, moc }) {
  const ds = dsTepCache(dir).sort((a, b) => a.luc - b.luc);
  let con = ds.reduce((s, x) => s + x.byte, 0);
  const dich = con > tran ? tran * 0.9 : Infinity;
  let bot = 0;
  for (const x of ds) {
    if (x.luc >= moc && con <= dich) break;
    try {
      fs.rmSync(x.p, { force: true });
    } catch {
      continue;
    }
    con -= x.byte;
    bot += x.byte;
  }
  return bot;
}

/**
 * Dọn cache web của mọi Trang. Trả { byte, chiTiet, boQua } (boQua = số hồ sơ đang mở Chrome nên không đụng).
 *  - Hồ sơ đang mở Chrome: không đụng gì.
 *  - Trang không còn trong cấu hình (`dsMa` có ít nhất một mã và không chứa nó): xoá cả phần cache ngoài hồ sơ;
 *    hồ sơ (đăng nhập) thì giữ. `dsMa` null / rỗng = không biết → không coi Trang nào là đã gỡ.
 *  - Còn lại: tỉa — bỏ tệp quá CACHE.khongDungNgay ngày không dùng, kho nào vượt trần thì bỏ cũ nhất trước;
 *    `sach` thì xoá hết (dùng khi ổ thấp). `nganSach`: byte mỗi Trang, mặc định chia theo số Trang.
 */
export function donCacheWeb({ data = DATA, home = os.homedir(), dsMa = null, sach = false, nganSach, now = Date.now(), dangMo = chromeDangMo } = {}) {
  const ngoai = gocCacheNgoai({ data, home });
  const ds = [...new Set([...dsThuMuc(path.join(data, 'ho-so')), ...(ngoai ? dsThuMuc(path.join(ngoai, 'ho-so')) : [])])].sort();
  const biet = Array.isArray(dsMa) && dsMa.length > 0;
  const tran = tranKho(nganSach ?? nganSachTrang(biet ? dsMa.length : ds.length));
  const moc = now - CACHE.khongDungNgay * 86400_000;
  const kq = { byte: 0, chiTiet: [], boQua: 0 };
  for (const ma of ds) {
    if (dangMo(path.join(data, 'ho-so', ma))) {
      kq.boQua++;
      continue;
    }
    if (biet && !dsMa.includes(ma)) {
      const n = ngoai ? xoa(path.join(ngoai, 'ho-so', ma)) : 0;
      if (n) (kq.byte += n), kq.chiTiet.push(`cache của Trang đã gỡ ${ma}: xoá ${mb(n)}`);
      continue;
    }
    let n = 0;
    for (const p of noiCache(ma, { data, home })) {
      n += sach ? xoa(p) : tia(p, { tran, moc });
    }
    if (n) (kq.byte += n), kq.chiTiet.push(`cache Chrome ${ma}: xoá ${mb(n)}`);
  }
  return kq;
}

/** Tổng byte cache web: mọi thứ Chrome để dưới ~/Library/Caches cho các Trang, cộng cache web còn trong hồ sơ. */
export function kichThuocCacheWeb({ data = DATA, home = os.homedir() } = {}) {
  const ngoai = gocCacheNgoai({ data, home });
  let tong = ngoai ? dungLuong(path.join(ngoai, 'ho-so')) : 0;
  for (const ma of dsThuMuc(path.join(data, 'ho-so'))) for (const r of CACHE_WEB) tong += dungLuong(path.join(data, 'ho-so', ma, r));
  return tong;
}

/** Hồ sơ của Trang không còn trong cấu hình: chỉ liệt kê (có đăng nhập bên trong — người dùng tự quyết xoá). */
export function hoSoMoCoi({ data = DATA, dsMa = null } = {}) {
  if (!Array.isArray(dsMa) || !dsMa.length) return [];
  return dsThuMuc(path.join(data, 'ho-so'))
    .filter((ma) => !dsMa.includes(ma))
    .sort()
    .map((ma) => ({ ma, byte: dungLuong(path.join(data, 'ho-so', ma)) }));
}

// ---- Chrome mất cha ----
// Lượt chạy chết đột ngột (bị kill, máy ngủ giữa chừng…) có thể bỏ lại Chrome: tiến trình cha thành launchd (ppid 1),
// vẫn ăn RAM và giữ khoá hồ sơ. Chỉ nhận đúng Chrome chính (không phải tiến trình con --type=…) mở hồ sơ của ta.

const psMacDinh = () => execFileSync('/bin/ps', ['-axww', '-o', 'pid=,ppid=,command='], { encoding: 'utf8', maxBuffer: 32 * 1048576, timeout: 15_000 });

/** Đọc kết quả `ps -axww -o pid=,ppid=,command=`, trả [{ pid, ma }] các Chrome mồ côi của ta. */
export function timChromeMoCoi(psText, { data = DATA } = {}) {
  const dau = [...new Set([data, duongThat(data)])].map((d) => `--user-data-dir=${d}${path.sep}ho-so${path.sep}`);
  const kq = [];
  for (const d of String(psText).split('\n')) {
    const m = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(d);
    if (!m || Number(m[2]) !== 1) continue;
    const lenh = m[3];
    if (lenh.includes(' --type=') || !/chrom(e|ium)/i.test(lenh.split(' --')[0])) continue;
    for (const t of dau) {
      const i = lenh.indexOf(t);
      if (i < 0) continue;
      const ma = lenh.slice(i + t.length).split(/\s/)[0];
      if (/^\w[\w.-]*$/.test(ma) && !ma.includes('..')) kq.push({ pid: Number(m[1]), ma });
      break;
    }
  }
  return kq;
}

/**
 * Dừng Chrome mồ côi theo đúng pid: SIGTERM, chờ `cho` ms, cái nào `ps` vẫn thấy là mồ côi thì SIGKILL.
 * Bỏ qua Trang đang có lượt chạy còn sống. Không bao giờ ném lỗi. Trả danh sách đã gửi tín hiệu dừng.
 */
export async function donChromeMoCoi({ data = DATA, ps = psMacDinh, giet = process.kill.bind(process), dangChay = dangChayMacDinh, cho = 5000 } = {}) {
  const tim = () => {
    try {
      return timChromeMoCoi(ps(), { data }).filter((x) => !dangChay(x.ma));
    } catch {
      return [];
    }
  };
  const thu = (pid, tinHieu) => {
    try {
      giet(pid, tinHieu);
    } catch {}
  };
  const ds = tim();
  if (!ds.length) return ds;
  for (const x of ds) thu(x.pid, 'SIGTERM');
  await ngu(cho);
  const conLai = new Set(tim().map((x) => x.pid));
  for (const x of ds) if (conLai.has(x.pid)) thu(x.pid, 'SIGKILL');
  return ds;
}
