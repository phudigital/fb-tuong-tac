// Chạy ngay một lượt cho một hoặc mọi Trang đang bật.
//   npm run thu  -- fb-sooi            chạy thử: lướt + AI chấm + gõ thử rồi xoá, không đăng gì
//   npm run chay -- fb-sooi            chạy thật một lượt (trong giờ hoạt động, trong hạn mức)
//   thêm --giao-dien để thấy cửa sổ Chrome; --bo-qua-gio để chạy ngoài giờ hoạt động
import { docCauHinh, layTrang } from './lib/chung.mjs';
import { chayLuot } from './luot.mjs';

const a = process.argv.slice(2);
const thu = a.includes('--thu');
const coGiaoDien = a.includes('--giao-dien');
const boQuaGio = a.includes('--bo-qua-gio');
const ma = a.find((x) => !x.startsWith('--'));
const cfg = docCauHinh();
const ds = ma ? [layTrang(cfg, ma)] : cfg.trang.filter((t) => t.bat);
for (const t of ds) await chayLuot(cfg, t, { thu, coGiaoDien, boQuaGio });
