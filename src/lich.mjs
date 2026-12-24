// Tiến trình chạy nền. Mặc định chạy theo nhịp (lich-nhip.mjs): 06:00–18:00 nguồn nào chậm hơn kỳ vọng thì chạy,
// tối chỉ bù phần thiếu. Tắt nhịp (lichNhip.bat=false) → mỗi nguồn chạy theo mốc giờ riêng, lệch ngẫu nhiên 0–12 phút.
// Chạy lần lượt (mỗi hồ sơ Chrome chỉ mở được một lần). Đọc lại config mỗi vòng.
import { docCauHinh, ghi, ngu, ngayVN, baoZalo } from './lib/chung.mjs';
import { mocDenHan, docDaChay, ghiDaChay } from './lib/lich-moc.mjs';
import { cauHinhNhip, chonViec, sauLuot, docNhip, ghiNhip } from './lib/lich-nhip.mjs';
import { docSo } from './lib/so-ghi.mjs';
import { chayNguon } from './lib/phien.mjs';
import { donDep } from './lib/don-rac.mjs';
import { ghiDoiMood } from './lib/mood-doi.mjs';
import { tangTruongDinhKy } from './lib/tang-truong.mjs';

const daChay = docDaChay(); // "<ngày>|<mã>|<nguồn>|<HH:MM>" — giữ qua lần khởi động lại
const lech = new Map(); // lệch phút ngẫu nhiên cố định cho từng mốc trong ngày
// Trạng thái nhịp giữ trong bộ nhớ (chỉ dịch vụ này ghi tệp): ghi tệp lỗi (ổ đầy…) vẫn không làm mất khoảng nghỉ → không chạy lại liên tục.
// Khai báo trước vòng lặp chính (vòng lặp chạy ngay khi nạp mô-đun).
let stNhip = null;

ghi('[lich] bắt đầu');
while (true) {
  try {
    await donDep(); // dọn hằng ngày (24 giờ một lần), dọn cache khi ổ thấp, dừng Chrome mồ côi (10 phút một lần)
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
  try {
    ghiDoiMood(cfg); // một dòng nhật ký khi Trang đổi mood (từ app, lệnh hay sửa tay)
  } catch (e) {
    ghi(`[lich] mood: ${e.message}`);
  }
  await tangTruongDinhKy(cfg); // số người theo dõi mỗi Trang, 6 giờ một lần (chỉ đọc API, không ném lỗi)
  if (cauHinhNhip(cfg).bat !== false) {
    await luotNhip(cfg);
    await ngu(60_000);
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

/** Một vòng theo nhịp: chọn nguồn chậm nhất (nếu có), chạy, ghi kết quả để tính lượt kế / bù. */
async function luotNhip(cfg) {
  let st, viec;
  try {
    st = stNhip ??= docNhip();
    viec = chonViec(cfg, new Date(), st, docSo());
  } catch (e) {
    ghi(`[lich] lỗi tính nhịp: ${e.message}`);
    return;
  }
  if (!viec) return;
  const { trang, nguon, lyDo } = viec;
  ghi(`[lich] ${trang.ma} ${nguon.id}: ${lyDo}`);
  let tom;
  try {
    tom = await chayNguon(cfg, trang, nguon);
  } catch (e) {
    ghi(`[lich] ${trang.ma} ${nguon.id} lỗi: ${e.message}`);
    await baoZalo(cfg, `${trang.ten} (${nguon.ten || nguon.id}): lượt lỗi: ${e.message}`, { muc: 'error', khoa: `xkfb-${trang.ma}-loi` });
    tom = { camXuc: 0, binhLuan: 0, ghe: 0, loi: 1 };
  }
  try {
    const { dungHomNay } = sauLuot(st, cfg, trang, nguon, tom, new Date(), { so: docSo() });
    try {
      ghiNhip(st);
    } catch (e) {
      ghi(`[lich] không ghi được tệp nhịp (vẫn giữ trong bộ nhớ): ${e.message}`);
    }
    if (dungHomNay) {
      const n = cauHinhNhip(cfg).rongToiDa;
      ghi(`[lich] ${trang.ma} ${nguon.id}: ${n} lượt liền không tương tác được — dừng nguồn này hết hôm nay`);
      await baoZalo(cfg, `${trang.ten} (${nguon.ten || nguon.id}): ${n} lượt liền không tương tác được — đã dừng nguồn này tới hết hôm nay. Xem Nhật ký và thư mục lỗi.`, {
        muc: 'warn', khoa: `xkfb-${trang.ma}-${nguon.id}-rong`,
      });
    }
  } catch (e) {
    ghi(`[lich] lỗi cập nhật nhịp: ${e.message}`);
    st.chungSom = new Date(Date.now() + 10 * 60_000).toISOString(); // tránh chạy lại ngay ở vòng sau
  }
}
