// Chạy ngay một lượt cho một hoặc mọi Trang đang bật.
//   npm run thu  -- fb-sooi                       chạy thử mọi nguồn đang bật: đọc + AI chấm + gõ thử rồi xoá, không đăng gì
//   npm run chay -- fb-sooi                       chạy thật một lượt (trong giờ hoạt động, trong hạn mức)
//   npm run thu  -- --nguon nhom-123 fb-sooi      chỉ chạy một nguồn
//   thêm --giao-dien để thấy cửa sổ Chrome; --bo-qua-gio để chạy ngoài giờ hoạt động
import { docCauHinh, layTrang } from './lib/chung.mjs';
import { layNguon } from './lib/nguon.mjs';
import { chayNguon } from './lib/phien.mjs';
import { chayLuot } from './luot.mjs';
import { ghiKetQuaViec } from './lib/viec.mjs';

const a = process.argv.slice(2);
const giaTri = (co) => {
  const i = a.indexOf(co);
  return i >= 0 ? a[i + 1] : undefined;
};
const thu = a.includes('--thu');
const coGiaoDien = a.includes('--giao-dien');
const boQuaGio = a.includes('--bo-qua-gio');
const nguonId = giaTri('--nguon');
const maViec = giaTri('--ma-viec'); // do MCP (chay_luot) truyền: ghi kết quả vào DATA/viec/<maViec>.json
const ma = a.find((x, i) => !x.startsWith('--') && a[i - 1] !== '--nguon' && a[i - 1] !== '--ma-viec');
const cfg = docCauHinh();
const ds = ma ? [layTrang(cfg, ma)] : cfg.trang.filter((t) => t.bat);
const tuyChon = { thu, coGiaoDien, boQuaGio, nhan: maViec ? 'mcp' : 'tay' };
const tong = { camXuc: 0, binhLuan: 0, ghe: 0, loi: 0, duKien: [], boQua: [] };
try {
  for (const t of ds) {
    const k = nguonId ? await chayNguon(cfg, t, layNguon(t, nguonId), tuyChon) : await chayLuot(cfg, t, tuyChon);
    for (const x of ['camXuc', 'binhLuan', 'ghe', 'loi']) tong[x] += k[x];
    tong.duKien.push(...k.duKien);
    if (k.boQua) tong.boQua.push(k.boQua);
  }
  if (maViec) ghiKetQuaViec(maViec, tong);
} catch (e) {
  if (maViec) ghiKetQuaViec(maViec, tong, e.message);
  throw e;
}
