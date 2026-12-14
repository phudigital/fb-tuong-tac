// Một lượt cho một Trang = chạy lần lượt mọi nguồn đang bật (dùng cho lệnh tay không chỉ nguồn).
// Từng nguồn chạy qua chayNguon (src/lib/phien.mjs).
import { dsNguon } from './lib/nguon.mjs';
import { chayNguon } from './lib/phien.mjs';

export async function chayLuot(cfg, trang, tuyChon = {}) {
  const tong = { camXuc: 0, binhLuan: 0, ghe: 0, loi: 0, duKien: [] };
  for (const nguon of dsNguon(trang).filter((n) => n.bat !== false)) {
    const t = await chayNguon(cfg, trang, nguon, tuyChon);
    for (const k of ['camXuc', 'binhLuan', 'ghe', 'loi']) tong[k] += t[k];
    tong.duKien.push(...t.duKien);
  }
  return tong;
}
