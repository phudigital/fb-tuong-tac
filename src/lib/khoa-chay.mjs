// Khoá "đang chạy": mỗi hồ sơ Chrome chỉ mở được một lần, nên lịch chạy nền, nút "Chạy ngay" trong app,
// bộ chạy nhịp / bình luận, MCP và lệnh tay không được chạy chồng lên nhau.
// Thêm khoá theo tài khoản: các Trang chung một tài khoản Facebook (trường `taiKhoan` của Trang, mặc định
// "chung") chỉ một Trang hoạt động mỗi lúc — một tài khoản thao tác ở hai nơi cùng lúc trông không giống người.
import fs from 'node:fs';
import path from 'node:path';
import { DATA, docCauHinh } from './chung.mjs';

const tep = (ma) => path.join(DATA, `dang-chay-${ma}.json`);
const tepTK = (tk) => path.join(DATA, `khoa-tai-khoan-${tk}.json`);
const docKhoa = (p) => {
  try {
    return JSON.parse(fs.readFileSync(p, 'utf-8'));
  } catch {
    return null;
  }
};
const conSong = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
};

const docTrang = () => {
  try {
    return docCauHinh().trang || [];
  } catch {
    return [];
  }
};
const tkTheo = (ds, ma) => String(ds.find((x) => x.ma === ma)?.taiKhoan || 'chung').replace(/[^\w-]/g, '_');

/** Tài khoản Facebook quản lý Trang (trường `taiKhoan`, mặc định "chung"). */
export function taiKhoanCua(ma) {
  return tkTheo(docTrang(), ma);
}

/** Lượt đang chạy của chính Trang (null nếu không có hoặc tiến trình đã chết). */
export function dangChay(ma) {
  const x = docKhoa(tep(ma));
  return x && conSong(x.pid) ? x : null;
}

/** Lượt đang chạy của Trang hoặc của Trang khác cùng tài khoản ({ ma, viec, tu… }), null nếu rảnh. */
export function dangBan(ma) {
  const rieng = dangChay(ma);
  if (rieng) return { ...rieng, ma };
  const ds = docTrang();
  const tk = tkTheo(ds, ma);
  const x = docKhoa(tepTK(tk));
  if (x && conSong(x.pid)) return x;
  // Khoá Trang không kèm khoá tài khoản (bản cũ đang chạy, hoặc đăng nhập) của Trang khác cùng tài khoản.
  let tepDs = [];
  try {
    tepDs = fs.readdirSync(DATA);
  } catch {}
  for (const f of tepDs) {
    const m = f.match(/^dang-chay-(.+)\.json$/);
    if (!m || m[1] === ma || tkTheo(ds, m[1]) !== tk) continue;
    const d = dangChay(m[1]);
    if (d) return { ...d, ma: m[1] };
  }
  return null;
}

/** Giữ khoá; trả false nếu Trang (hoặc Trang khác cùng tài khoản) đang có lượt chạy.
 *  chiTrang: chỉ xét khoá của chính Trang (đăng nhập — người dùng tự làm, không chờ cả tài khoản). */
export function giuKhoa(ma, viec, { chiTrang = false } = {}) {
  if (chiTrang ? dangChay(ma) : dangBan(ma)) return false;
  fs.mkdirSync(DATA, { recursive: true });
  const tk = taiKhoanCua(ma);
  const info = { pid: process.pid, ma, viec, tu: new Date().toISOString() };
  if (!chiTrang) {
    // Tạo độc quyền (wx) để hai tiến trình kiểm cùng lúc không cùng giữ được tài khoản.
    const p = tepTK(tk);
    for (let lan = 0; ; lan++) {
      try {
        fs.writeFileSync(p, JSON.stringify(info), { flag: 'wx' });
        break;
      } catch (e) {
        if (e.code !== 'EEXIST' || lan) return false;
        const x = docKhoa(p);
        if (x && conSong(x.pid)) return false;
        try {
          fs.unlinkSync(p); // khoá của tiến trình đã chết
        } catch {}
      }
    }
  }
  fs.writeFileSync(tep(ma), JSON.stringify({ ...info, tk: chiTrang ? undefined : tk }));
  return true;
}

export function nhaKhoa(ma) {
  const x = docKhoa(tep(ma));
  if (x?.pid === process.pid) {
    try {
      fs.unlinkSync(tep(ma));
    } catch {}
  }
  const p = tepTK(x?.tk || taiKhoanCua(ma));
  const y = docKhoa(p);
  if (y?.pid === process.pid && y.ma === ma) {
    try {
      fs.unlinkSync(p);
    } catch {}
  }
}
