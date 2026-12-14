// Việc nền của MCP (chay_luot): một lượt có thể 10–30 phút, nên chạy chay-mot-luot.mjs tách riêng và ghi
// trạng thái vào DATA/viec/<maViec>.json; ket_qua_viec đọc lại tệp này.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { DATA, GOC } from './chung.mjs';

const THU_MUC = path.join(DATA, 'viec');
const HOP_LE = /^[a-z0-9-]{1,64}$/;
const tep = (maViec) => path.join(THU_MUC, `${maViec}.json`);
const conSong = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
};

export function ghiViec(maViec, noiDung) {
  if (!HOP_LE.test(maViec)) throw new Error(`mã việc không hợp lệ: ${maViec}`);
  fs.mkdirSync(THU_MUC, { recursive: true });
  fs.writeFileSync(tep(maViec) + '.tmp', JSON.stringify(noiDung, null, 2));
  fs.renameSync(tep(maViec) + '.tmp', tep(maViec));
}

/** Trạng thái việc (null nếu không có). Việc còn "dang-chay" mà tiến trình đã chết → "hong". */
export function docViec(maViec) {
  if (!HOP_LE.test(String(maViec || ''))) return null;
  let v;
  try {
    v = JSON.parse(fs.readFileSync(tep(maViec), 'utf-8'));
  } catch {
    return null;
  }
  if (v.trangThai === 'dang-chay' && v.pid && !conSong(v.pid)) return { ...v, trangThai: 'hong', loi: 'tiến trình dừng mà chưa ghi kết quả' };
  return v;
}

/** chay-mot-luot.mjs gọi khi xong (tom = kết quả chayNguon / tổng các nguồn). */
export function ghiKetQuaViec(maViec, tom, loi = null) {
  const cu = docViec(maViec) || {};
  ghiViec(maViec, { ...cu, trangThai: loi ? 'hong' : 'xong', xong: new Date().toISOString(), tom, ...(loi ? { loi } : {}) });
}

/** Chạy một lượt nền (detached). Trả mã việc. */
export function taoViec(ma, nguonId, { thu = true } = {}) {
  const maViec = `${ma}-${Date.now().toString(36)}`.toLowerCase().replace(/[^a-z0-9-]/g, '-');
  const thamSo = [path.join(GOC, 'src', 'chay-mot-luot.mjs'), ...(thu ? ['--thu'] : [])];
  if (nguonId) thamSo.push('--nguon', nguonId);
  thamSo.push('--ma-viec', maViec, ma);
  ghiViec(maViec, { trang: ma, nguon: nguonId || null, thu, trangThai: 'dang-chay', tu: new Date().toISOString() });
  const con = spawn(process.execPath, thamSo, { cwd: GOC, env: process.env, detached: true, stdio: 'ignore' });
  con.unref();
  ghiViec(maViec, { ...docViec(maViec), pid: con.pid });
  return maViec;
}
