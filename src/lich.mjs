// Tiến trình chạy nền: mỗi Trang chạy theo các mốc giờ trong cfg.trang[].lich (giờ VN), lệch ngẫu nhiên 0–12 phút.
// Các Trang chạy lần lượt (mỗi hồ sơ Chrome chỉ mở được một lần). Đọc lại config mỗi vòng.
import { docCauHinh, ghi, ngu, ngauNhien, phutVN, doiPhut, ngayVN, baoZalo } from './lib/chung.mjs';
import { chayLuot } from './luot.mjs';

const daChay = new Set(); // "<ngày>|<mã>|<HH:MM>"
const lech = new Map(); // lệch phút ngẫu nhiên cố định cho từng mốc trong ngày

ghi('[lich] bắt đầu');
while (true) {
  let cfg;
  try {
    cfg = docCauHinh();
  } catch (e) {
    ghi(`[lich] lỗi đọc cấu hình: ${e.message}`);
    await ngu(10 * 60_000);
    continue;
  }
  const hom = ngayVN();
  const bay = phutVN();
  for (const t of cfg.trang.filter((x) => x.bat)) {
    for (const moc of t.lich || []) {
      const k = `${hom}|${t.ma}|${moc}`;
      if (daChay.has(k)) continue;
      if (!lech.has(k)) lech.set(k, ngauNhien(0, 12));
      const den = doiPhut(moc) + lech.get(k);
      if (bay < den) continue;
      daChay.add(k);
      if (bay - den > 45) { ghi(`[lich] bỏ mốc ${t.ma} ${moc} (trễ ${bay - den} phút)`); continue; }
      try {
        await chayLuot(cfg, t);
      } catch (e) {
        ghi(`[lich] ${t.ma} lỗi: ${e.message}`);
        await baoZalo(cfg, `${t.ten}: lượt ${moc} lỗi: ${e.message}`, { muc: 'error', khoa: `xkfb-${t.ma}-loi` });
      }
    }
  }
  for (const k of daChay) if (!k.startsWith(hom)) daChay.delete(k);
  for (const k of lech.keys()) if (!k.startsWith(hom)) lech.delete(k);
  await ngu(60_000);
}
