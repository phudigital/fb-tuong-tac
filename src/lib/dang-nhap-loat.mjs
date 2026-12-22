// Lấy đăng nhập từ Firefox cho nhiều Trang: chọn Trang, lần lượt từng Trang (mỗi lúc một Chrome), Trang đang có
// lượt chạy thì dồn xuống cuối rồi thử lại, dừng được giữa chừng. Dùng cho lệnh lay-tu-firefox và app.
import { layTrang, ngu as nguThat } from './chung.mjs';

const CHO_TOI_DA = 15 * 60_000; // tổng thời gian chờ các Trang đang bận
const NHIP_THU = 20_000;
const laBan = (loi) => /lượt khác chạy/.test(loi);

/** Các Trang theo tham số dòng lệnh: --tat-ca | --can-lay (hỏng hoặc chưa đăng nhập) | danh sách mã. */
export function chonTrang(cfg, thamSo, { tinhTrang } = {}) {
  if (thamSo.includes('--tat-ca')) return [...cfg.trang];
  if (thamSo.includes('--can-lay')) return cfg.trang.filter((t) => ['loi', 'chua'].includes(tinhTrang(t)));
  return [...new Set(thamSo.filter((x) => !x.startsWith('--')))].map((ma) => layTrang(cfg, ma));
}

/**
 * Lấy đăng nhập lần lượt cho các Trang. Trả [{ ma, ten, ok, url? | loi? | huy?, tamDung? }] theo thứ tự đã chọn.
 *  bao({ su: 'dang-lay' | 'ban' | 'xong', ma, … }): tiến độ từng Trang.
 *  dung(): true thì không bắt đầu Trang nào nữa. Trang đang lấy vẫn làm cho xong: ngắt giữa lúc thay cookie
 *  là mất cả phiên cũ lẫn phiên mới.
 */
export async function layHangLoat(cfg, dsTrang, { lay, bao = () => {}, dung = () => false, tamDung = () => null, ngu = nguThat, now = Date.now } = {}) {
  const kq = new Map();
  const xong = (t, x) => {
    const r = { ma: t.ma, ten: t.ten, ...x };
    kq.set(t.ma, r);
    bao({ su: 'xong', ...r });
  };
  let cho = [...dsTrang];
  let batDauCho = null;
  while (cho.length && !dung()) {
    const ban = [];
    for (const t of cho) {
      if (dung()) {
        ban.push(t);
        continue;
      }
      bao({ su: 'dang-lay', ma: t.ma, ten: t.ten });
      try {
        const { url } = await lay(cfg, t);
        const den = tamDung(t.ma)?.den;
        xong(t, { ok: true, url: url.split('?')[0], ...(den ? { tamDung: den } : {}) });
      } catch (e) {
        if (laBan(e.message) && (batDauCho === null || now() - batDauCho < CHO_TOI_DA)) {
          ban.push(t);
          bao({ su: 'ban', ma: t.ma, ten: t.ten, loi: e.message });
        } else xong(t, { ok: false, loi: e.message });
      }
    }
    cho = ban;
    if (!cho.length) break;
    batDauCho ??= now();
    for (let ms = 0; ms < NHIP_THU && !dung(); ms += 1000) await ngu(1000);
  }
  for (const t of cho) xong(t, { ok: false, huy: true, loi: 'đã dừng — chưa lấy' });
  return dsTrang.map((t) => kq.get(t.ma));
}
