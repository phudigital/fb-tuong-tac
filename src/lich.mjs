// Tiến trình chạy nền: mỗi nguồn của mỗi Trang chạy theo lịch riêng (giờ VN), lệch ngẫu nhiên 0–12 phút.
// Chạy lần lượt (mỗi hồ sơ Chrome chỉ mở được một lần). Đọc lại config mỗi vòng.
import { docCauHinh, ghi, ngu, ngayVN, baoZalo } from './lib/chung.mjs';
import { mocDenHan, docDaChay, ghiDaChay } from './lib/lich-moc.mjs';
import { chayNguon } from './lib/phien.mjs';
import { donRacMoiNgay } from './lib/don-rac.mjs';

const daChay = docDaChay(); // "<ngày>|<mã>|<nguồn>|<HH:MM>" — giữ qua lần khởi động lại
const lech = new Map(); // lệch phút ngẫu nhiên cố định cho từng mốc trong ngày

ghi('[lich] bắt đầu');
while (true) {
  try {
    donRacMoiNgay(); // tối đa mỗi 24 giờ một lần
  } catch (e) {
    ghi(`[don-rac] lỗi: ${e.message}`);
  }
  let cfg;
  try {
    cfg = docCauHinh();
  } catch (e) {
    ghi(`[lich] lỗi đọc cấu hình: ${e.message}`);
    await ngu(10 * 60_000);
    continue;
  }
  const denHan = mocDenHan(cfg, new Date(), daChay, lech);
  if (denHan.length) {
    try {
      ghiDaChay(daChay);
    } catch (e) {
      ghi(`[lich] không ghi được tệp mốc đã chạy: ${e.message}`);
    }
  }
  for (const { trang, nguon, moc, tre, boQua } of denHan) {
    if (boQua) {
      ghi(`[lich] bỏ mốc ${trang.ma} ${nguon.id} ${moc} (trễ ${tre} phút)`);
      continue;
    }
    try {
      await chayNguon(cfg, trang, nguon);
    } catch (e) {
      ghi(`[lich] ${trang.ma} ${nguon.id} lỗi: ${e.message}`);
      await baoZalo(cfg, `${trang.ten} (${nguon.ten || nguon.id}): lượt ${moc} lỗi: ${e.message}`, { muc: 'error', khoa: `xkfb-${trang.ma}-loi` });
    }
  }
  const hom = ngayVN();
  for (const k of daChay) if (!k.startsWith(`${hom}|`)) daChay.delete(k);
  for (const k of lech.keys()) if (!k.startsWith(hom)) lech.delete(k);
  await ngu(60_000);
}
