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
