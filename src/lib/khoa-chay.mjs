// Khoá "đang chạy" cho từng Trang: mỗi hồ sơ Chrome chỉ mở được một lần, nên lịch chạy nền,
// nút "Chạy ngay" trong app và lệnh tay không được chạy chồng lên nhau.
import fs from 'node:fs';
import path from 'node:path';
import { DATA } from './chung.mjs';

const tep = (ma) => path.join(DATA, `dang-chay-${ma}.json`);
const conSong = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
};

/** Thông tin lượt đang chạy của Trang (null nếu không có hoặc tiến trình đã chết). */
export function dangChay(ma) {
  try {
    const x = JSON.parse(fs.readFileSync(tep(ma), 'utf-8'));
    return conSong(x.pid) ? x : null;
  } catch {
    return null;
  }
}

/** Giữ khoá; trả false nếu Trang đang có lượt khác chạy. */
export function giuKhoa(ma, viec) {
  if (dangChay(ma)) return false;
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(tep(ma), JSON.stringify({ pid: process.pid, viec, tu: new Date().toISOString() }));
  return true;
}

export function nhaKhoa(ma) {
  try {
    const x = JSON.parse(fs.readFileSync(tep(ma), 'utf-8'));
    if (x.pid === process.pid) fs.unlinkSync(tep(ma));
  } catch {}
}
