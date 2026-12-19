// Rác của Chrome: cache web và Chrome bị bỏ lại.
// Hồ sơ Trang nằm trong ~/Library/Application Support/… nên Chrome để cache web (Cache, Code Cache) sang
// ~/Library/Caches/<cùng tên>/ho-so/<ma>/Default/ — ngoài thư mục dữ liệu. Tệp này biết cả hai chỗ.
// Không bao giờ đụng cookie / đăng nhập: chỉ làm việc với đúng các thư mục cache có tên dưới đây.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DATA } from './chung.mjs';

export const CACHE = {
  tranByte: 157_286_400, // trần Chrome tự giữ cho mỗi Trang (--disk-cache-size), 150 MB
  nganSachByte: 314_572_800, // một thư mục cache web vượt mức này (300 MB) thì xoá cả thư mục
};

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
  return path.join(nha, 'Library', 'Caches', duoi);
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

/**
 * Dọn cache web của mọi Trang. Trả { byte, chiTiet, boQua } (boQua = số hồ sơ đang mở Chrome nên không đụng).
 *  - Hồ sơ đang mở Chrome: không đụng gì.
 *  - Trang không còn trong cấu hình (`dsMa` có ít nhất một mã và không chứa nó): xoá cả phần cache ngoài hồ sơ;
 *    hồ sơ (đăng nhập) thì giữ. `dsMa` null / rỗng = không biết → không coi Trang nào là đã gỡ.
 *  - Còn lại: xoá thư mục cache nào vượt ngân sách; `sach` thì xoá hết (dùng khi ổ thấp).
 */
export function donCacheWeb({ data = DATA, home = os.homedir(), dsMa = null, sach = false, dangMo = chromeDangMo } = {}) {
  const ngoai = gocCacheNgoai({ data, home });
  const ds = [...new Set([...dsThuMuc(path.join(data, 'ho-so')), ...(ngoai ? dsThuMuc(path.join(ngoai, 'ho-so')) : [])])].sort();
  const biet = Array.isArray(dsMa) && dsMa.length > 0;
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
      if (sach || dungLuong(p) > CACHE.nganSachByte) n += xoa(p);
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
