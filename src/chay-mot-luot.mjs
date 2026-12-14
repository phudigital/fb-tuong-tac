// Chạy ngay một lượt cho một hoặc mọi Trang đang bật.
//   npm run thu  -- fb-sooi                       chạy thử mọi nguồn đang bật: đọc + AI chấm + gõ thử rồi xoá, không đăng gì
//   npm run chay -- fb-sooi                       chạy thật một lượt (trong giờ hoạt động, trong hạn mức)
//   npm run thu  -- --nguon nhom-123 fb-sooi      chỉ chạy một nguồn
//   thêm --giao-dien để thấy cửa sổ Chrome; --bo-qua-gio để chạy ngoài giờ hoạt động
import { docCauHinh, layTrang } from './lib/chung.mjs';
import { layNguon } from './lib/nguon.mjs';
import { chayNguon } from './lib/phien.mjs';
import { chayLuot } from './luot.mjs';

const a = process.argv.slice(2);
const giaTri = (co) => {
  const i = a.indexOf(co);
  return i >= 0 ? a[i + 1] : undefined;
};
const thu = a.includes('--thu');
const coGiaoDien = a.includes('--giao-dien');
const boQuaGio = a.includes('--bo-qua-gio');
const nguonId = giaTri('--nguon');
const ma = a.find((x, i) => !x.startsWith('--') && a[i - 1] !== '--nguon');
const cfg = docCauHinh();
const ds = ma ? [layTrang(cfg, ma)] : cfg.trang.filter((t) => t.bat);
const tuyChon = { thu, coGiaoDien, boQuaGio, nhan: 'tay' };
for (const t of ds) {
  if (nguonId) await chayNguon(cfg, t, layNguon(t, nguonId), tuyChon);
  else await chayLuot(cfg, t, tuyChon);
}
