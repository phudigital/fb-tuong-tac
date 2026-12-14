// Tính các mốc đến hạn cho tiến trình lịch: mỗi nguồn đang bật của mỗi Trang đang bật có lịch riêng.
// Hàm thuần (trừ việc ghi vào daChay / lech), tách khỏi lich.mjs để kiểm thử được.
import { ngauNhien, phutVN, doiPhut, ngayVN } from './chung.mjs';
import { dsNguon } from './nguon.mjs';

const TRE_TOI_DA = 45; // phút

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
