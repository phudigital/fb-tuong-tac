// Tính các mốc đến hạn cho tiến trình lịch: mỗi nguồn đang bật của mỗi Trang đang bật có lịch riêng.
// Hàm thuần (trừ việc ghi vào daChay / lech), tách khỏi lich.mjs để kiểm thử được.
import fs from 'node:fs';
import path from 'node:path';
import { ngauNhien, phutVN, doiPhut, ngayVN, DATA } from './chung.mjs';
import { dsNguon } from './nguon.mjs';

const TRE_TOI_DA = 45; // phút
const TEP_DA_CHAY = () => path.join(DATA, 'lich-da-chay.json');

/** Các mốc đã chạy hôm nay, đọc từ tệp — để khởi động lại (cài lại app…) không chạy lại mốc vừa chạy. */
export function docDaChay(now = new Date()) {
  const hom = ngayVN(now);
  try {
    const ds = JSON.parse(fs.readFileSync(TEP_DA_CHAY(), 'utf8'));
    return new Set((Array.isArray(ds) ? ds : []).filter((k) => typeof k === 'string' && k.startsWith(`${hom}|`)));
  } catch {
    return new Set();
  }
}

/** Ghi tập mốc đã chạy (ghi tệp tạm rồi đổi tên). */
export function ghiDaChay(daChay) {
  const tep = TEP_DA_CHAY();
  fs.mkdirSync(path.dirname(tep), { recursive: true });
  fs.writeFileSync(`${tep}.tam`, JSON.stringify([...daChay]));
  fs.renameSync(`${tep}.tam`, tep);
}

/**
 * @param daChay Set khoá "<ngày>|<ma>|<nguon>|<HH:MM>" đã xử lý hôm nay (được thêm vào)
 * @param lech   Map khoá → phút lệch ngẫu nhiên 0–12 (được thêm vào)
 * @returns Array<{trang, nguon, moc, khoa, tre, boQua}> — boQua: trễ quá 45 phút, chỉ ghi nhật ký
 */
export function mocDenHan(cfg, now, daChay, lech) {
  const hom = ngayVN(now);
  const bay = phutVN(now);
  const ra = [];
  for (const trang of (cfg.trang || []).filter((t) => t.bat)) {
    for (const nguon of dsNguon(trang).filter((n) => n.bat !== false)) {
      for (const moc of nguon.lich || []) {
        const khoa = `${hom}|${trang.ma}|${nguon.id}|${moc}`;
        if (daChay.has(khoa)) continue;
        if (!lech.has(khoa)) lech.set(khoa, ngauNhien(0, 12));
        const den = doiPhut(moc) + lech.get(khoa);
        if (bay < den) continue;
        daChay.add(khoa);
        ra.push({ trang, nguon, moc, khoa, tre: bay - den, boQua: bay - den > TRE_TOI_DA });
      }
    }
  }
  return ra;
}
