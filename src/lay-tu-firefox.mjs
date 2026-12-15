// Lấy đăng nhập Facebook từ Firefox thật trên máy vào hồ sơ Chrome của Trang (không cần gõ mật khẩu).
//   npm run lay-tu-firefox -- fb-sooi          (một Trang)
//   npm run lay-tu-firefox -- --tat-ca         (mọi Trang trong cấu hình)
// Firefox phải đang đăng nhập Facebook (ngăn chứa đặt ở cấu hình firefox.ngan, mặc định ngăn thường).
// Trang đang chạy lượt khác thì chờ tối đa 15 phút. In mỗi Trang một dòng; có Trang hỏng thì thoát mã 1.
import { docCauHinh, layTrang, ngu } from './lib/chung.mjs';
import { layDangNhapFirefox } from './lib/firefox.mjs';

const thamSo = process.argv.slice(2);
const cfg = docCauHinh();
const dsMa = thamSo.includes('--tat-ca') ? cfg.trang.map((t) => t.ma) : thamSo.filter((x) => !x.startsWith('--'));
if (!dsMa.length) {
  console.error('Cần mã Trang hoặc --tat-ca: npm run lay-tu-firefox -- fb-sooi');
  process.exit(1);
}

const CHO_TOI_DA = 15 * 60_000;
let hong = 0;
for (const ma of dsMa) {
  const trang = layTrang(cfg, ma);
  const batDau = Date.now();
  for (;;) {
    try {
      const { url } = await layDangNhapFirefox(cfg, trang);
      console.log(`✓ ${trang.ten}: đã lấy đăng nhập → ${url.split('?')[0]}`);
      break;
    } catch (e) {
      if (/lượt khác chạy/.test(e.message) && Date.now() - batDau < CHO_TOI_DA) {
        await ngu(20_000);
        continue;
      }
      hong++;
      console.log(`✗ ${trang.ten}: ${e.message}`);
      break;
    }
  }
}
process.exit(hong ? 1 : 0);
